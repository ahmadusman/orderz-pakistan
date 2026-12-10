/**
 * Stale card-pending sweep — closes the abandoned-checkout hole.
 *
 * THE GAP: Square is charge-after-create. If the customer's browser dies
 * between order creation and the charge returning, the order sits at
 * payment_status 'pending' with payment_method 'square' — indistinguishable
 * from an unpaid cash order, so the kitchen cooks it. Only an EVALUATED
 * decline gets 'failed'; an abandoned in-flight charge does not.
 *
 * THE RULES (per design):
 *   - Only orders card-pending for longer than 15 minutes are touched.
 *   - For each one Square is ASKED whether a payment exists for that order
 *     (ListPayments over the whole [charge-time, now] window, cursor-paged,
 *     matched by the reference/note the charge request wrote) BEFORE anything
 *     is decided:
 *       Square says paid      → mark paid, let it flow to the kitchen normally
 *       Square says declined  → mark failed
 *       Square has nothing    → mark failed, reason "checkout abandoned"
 *       Square unreachable    → leave the order alone, try again next run
 *   - THE SAFETY RULE: the browser dying does not mean the charge failed.
 *     Square may well have taken the money. A blind timeout-cancel would
 *     cancel orders customers have PAID for. A failed lookup NEVER decides.
 *
 * Auth: admin-only — invoked by the "Card Pending Sweep" scheduled workflow
 * (the platform runs it as an app admin); direct non-admin invocation is
 * refused. No dashboard load is involved: the trigger is a schedule.
 */
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { getAccessToken, squareApi } from '../../shared/squareClient.ts';
import { promoteOrderPaid } from '../../shared/gatewayCapture.ts';
import {
  STALE_CARD_PENDING_MS, isStaleCardPending, squarePaymentForOrder, sweepDecision,
} from '../../shared/cardPending.ts';

// How far back to scan: long enough to catch a weekend outage, short enough
// to keep the query bounded. Older card-pending orders (if any ever survive)
// are handled by staff in Order Management.
const SCAN_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
// The charge may have started slightly before the order row was read back;
// widen the Square payment window by this buffer.
const PAYMENT_TIME_BUFFER_MS = 5 * 60 * 1000;
const SWEEP_BATCH = 100;

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    // Admin-only: the scheduled workflow runs as an app admin; nobody else.
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const svc = base44.asServiceRole;
    const now = Date.now();
    const candidates = await svc.entities.Order.filter(
      {
        payment_method: 'square',
        payment_status: 'pending',
        status: { $ne: 'cancelled' },
        created_date: {
          $gte: new Date(now - SCAN_WINDOW_MS).toISOString(),
          $lt: new Date(now - STALE_CARD_PENDING_MS).toISOString(),
        },
      },
      '-created_date',
      SWEEP_BATCH
    );
    const stale = candidates.filter((o: any) => isStaleCardPending(o, now));

    const results: any[] = [];
    if (stale.length === 0) {
      return Response.json({ ok: true, scanned: candidates.length, resolved: [] });
    }

    // Group by vendor so each vendor's Square connection is resolved once.
    const byVendor = new Map<string, any[]>();
    for (const o of stale) {
      const list = byVendor.get(o.vendor_id) || [];
      list.push(o);
      byVendor.set(o.vendor_id, list);
    }

    for (const [vendorId, orders] of byVendor) {
      const integration = (await svc.entities.ThirdPartyIntegration.filter({
        vendor_id: vendorId, integration_type: 'square_pos',
      }))[0] || null;

      let token: string | null = null;
      try {
        token = await getAccessToken(svc, integration);
      } catch (e) {
        // Connection unusable — Square cannot be reached for this vendor.
        // THE SAFETY RULE: decide nothing, leave every order alone.
        console.error(`sweepCardPending: Square unreachable for vendor ${vendorId}:`, (e as Error).message);
        for (const o of orders) results.push({ order_id: o.id, order_number: o.order_number, action: 'skip', reason: 'square_unreachable' });
        continue;
      }

      for (const o of orders) {
        try {
          // ASK SQUARE whether a payment exists for this order — never guess.
          //
          // The window: [order created - 5min buffer, now]. begin_time is the
          // only bound (no end_time), so a payment that completed LATE is
          // still inside it; the charge can only happen after creation, so
          // the buffer already covers clock skew.
          //
          // No location_id filter: the charge was written to the location the
          // vendor had selected AT CHARGE TIME. If they switched locations
          // since, filtering by today's location would hide the real payment
          // and falsely conclude "none" on a PAID order. reference/note
          // matching already scopes the list to this order, and the OAuth
          // token scopes it to the vendor's account.
          const params = new URLSearchParams({
            begin_time: new Date(Date.parse(o.created_date) - PAYMENT_TIME_BUFFER_MS).toISOString(),
            sort_order: 'ASC',
            limit: '100',
          });
          // Page-walk the cursor. ASC puts this order's payment among the
          // earliest results, but a very busy account could push it past
          // page one — trusting a single page is how "none" becomes a lie.
          const MAX_PAGES = 5; // 500 payments — far beyond one order's slice
          let match: any = null;
          let cursor: string | null = null;
          for (let page = 0; page < MAX_PAGES; page++) {
            const q = cursor
              ? `${params.toString()}&cursor=${encodeURIComponent(cursor)}`
              : params.toString();
            const list = await squareApi(token as string, `/v2/payments?${q}`);
            match = (list.payments || []).find((p: any) => squarePaymentForOrder(p, o));
            if (match) break;
            cursor = list.cursor || null;
            if (!cursor) break; // list exhausted — a genuine "none"
          }

          let lookup: string;
          if (match) {
            if (match.status === 'COMPLETED') lookup = 'completed';
            else if (match.status === 'FAILED') lookup = 'declined';
            else lookup = 'in_flight'; // PENDING / APPROVED — may still complete
          } else if (cursor) {
            // Pages ran out with more remaining — the search is UNRESOLVED,
            // so "none" is unprovable: fail to skip.
            lookup = 'in_flight';
          } else {
            lookup = 'none';
          }

          const decision = sweepDecision(lookup as any);
          if (decision.action === 'promote') {
            await promoteOrderPaid(base44, o, {
              payment_reference: match.id,
              arrived_late: true,
              late_note: 'confirmed by Square after checkout — arrived late',
            });
          } else if (decision.action === 'mark_failed') {
            await svc.entities.Order.update(o.id, {
              payment_status: 'failed',
              payment_failure_reason: decision.reason,
            });
          }
          results.push({
            order_id: o.id, order_number: o.order_number,
            action: decision.action, reason: decision.reason || null,
          });
        } catch (e) {
          // A failed lookup NEVER cancels: leave the order alone; the next
          // run tries again.
          console.error(`sweepCardPending: lookup failed for order ${o.id}:`, (e as Error).message);
          results.push({ order_id: o.id, order_number: o.order_number, action: 'skip', reason: 'square_unreachable' });
        }
      }
    }

    return Response.json({ ok: true, scanned: candidates.length, resolved: results });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}