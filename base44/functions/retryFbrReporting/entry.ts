import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { reportOrderToFbr } from '../../shared/fbrReporting.ts';
import { reportOrderToPra } from '../../shared/praReporting.ts';
import { reportOrderToSrb } from '../../shared/srbReporting.ts';
import { reportOrderToKpra } from '../../shared/kpraReporting.ts';
import { reportOrderToBra } from '../../shared/braReporting.ts';

// FISCAL INVOICE RETRY — picks up sales whose reporting did not finish
// ("queued" while the authority was unreachable, "failed" when it rejected the
// sale) and reports them again, for BOTH authorities:
//   • FBR  — federal Digital Invoicing (fbr_* fields)
//   • PRA  — Punjab e-IMS (generic tax_* fields)
// On success the shared core writes the real fiscal number and clears the
// provisional reference, so the next print carries the authority's number.
//
// Workflow-only job: the endpoint URL is public, so it requires an admin.
// Idempotency lives in the shared cores: an order that already carries a fiscal
// invoice number (or whose stored response says "reported") is never sent again.

const MAX_PER_RUN = 10;        // keeps one run well inside the 5-minute limit
const MIN_AGE_MINUTES = 10;    // never fight a report that may still be in flight
const MAX_ATTEMPTS = 5;        // stop hammering an authority that keeps rejecting

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const cutoff = Date.now() - MIN_AGE_MINUTES * 60 * 1000;

    // A sale is worth retrying only once it is a completed sale.
    const isSale = (o: any) => o && o.status !== 'cancelled' && (o.payment_status === 'paid' || o.status === 'delivered');

    // ── FBR ──────────────────────────────────────────────────────────────────
    // Oldest-touched first, so an order that keeps failing moves to the back of
    // the queue instead of starving the others.
    const page = await base44.asServiceRole.entities.Order.filter(
      { fbr_status: { $in: ['queued', 'failed'] } },
      { sort: 'updated_date', limit: 50 }
    );
    const candidates = page?.items || [];

    const due = candidates.filter((o: any) => {
      if (!o || o.fbr_invoice_number) return false;                 // already invoiced
      if (!isSale(o)) return false;
      const touched = new Date(o.updated_date || o.created_date || 0).getTime();
      if (!touched || touched > cutoff) return false;                // too fresh — leave it be
      const attempts = Number(o.fbr_response?.retry_attempts) || 0;
      return attempts < MAX_ATTEMPTS;
    }).slice(0, MAX_PER_RUN);

    const summary = { picked: candidates.length, due: due.length, reported: 0, failed: 0, queued: 0, skipped: 0, results: [] as any[] };

    for (const order of due) {
      const attempts = Number(order.fbr_response?.retry_attempts) || 0;
      let result: any;
      try {
        result = await reportOrderToFbr(base44, order);
      } catch (err: any) {
        console.error(`[FBR retry] order ${order.id} crashed:`, err?.message || err);
        result = { status: 'failed', reason: String(err?.message || err) };
      }

      if (result.status === 'reported') summary.reported += 1;
      else if (result.status === 'queued') summary.queued += 1;
      else if (result.status === 'failed') summary.failed += 1;
      else summary.skipped += 1;

      summary.results.push({ order_id: order.id, order_number: order.order_number, status: result.status, invoice_number: result.invoice_number || '' });

      // Count the attempt so a sale FBR will never accept stops being retried.
      if (result.status !== 'reported' && !result.skipped) {
        const fresh = await base44.asServiceRole.entities.Order.get(order.id).catch(() => null);
        if (fresh) {
          await base44.asServiceRole.entities.Order.update(order.id, {
            fbr_response: { ...(fresh.fbr_response || {}), retry_attempts: attempts + 1 },
          });
        }
      }
    }

    // ── PRA / SRB (provincial authorities) ───────────────────────────────────
    // Both keep their record in the generic tax_* fields, so each sweep is keyed
    // on those (an FBR order never carries tax_authority_used = 'pra' | 'srb').
    // Adding a provincial authority means adding its driver to this map.
    const PROVINCIAL: Record<string, (b: any, o: any) => Promise<any>> = {
      pra: reportOrderToPra,
      srb: reportOrderToSrb,
      kpra: reportOrderToKpra,
      bra: reportOrderToBra,
    };
    const provincial: Record<string, any> = {};

    for (const [authority, driver] of Object.entries(PROVINCIAL)) {
      const page2 = await base44.asServiceRole.entities.Order.filter(
        { tax_authority_used: authority, tax_status: { $in: ['queued', 'failed'] } },
        { sort: 'updated_date', limit: 50 }
      );
      const picked = page2?.items || [];

      const dueList = picked.filter((o: any) => {
        if (!o || o.tax_invoice_number) return false;                // already invoiced
        if (o.tax_response?.no_retry) return false;                  // accepted by KPRA, never resend
        if (!isSale(o)) return false;
        const touched = new Date(o.updated_date || o.created_date || 0).getTime();
        if (!touched || touched > cutoff) return false;
        const attempts = Number(o.tax_response?.retry_attempts) || 0;
        return attempts < MAX_ATTEMPTS;
      }).slice(0, MAX_PER_RUN);

      const tally = { picked: picked.length, due: dueList.length, reported: 0, failed: 0, queued: 0, skipped: 0, results: [] as any[] };

      for (const order of dueList) {
        const attempts = Number(order.tax_response?.retry_attempts) || 0;
        let result: any;
        try {
          result = await driver(base44, order);
        } catch (err: any) {
          console.error(`[${authority.toUpperCase()} retry] order ${order.id} crashed:`, err?.message || err);
          result = { status: 'failed', reason: String(err?.message || err) };
        }

        if (result.status === 'reported') tally.reported += 1;
        else if (result.status === 'queued') tally.queued += 1;
        else if (result.status === 'failed') tally.failed += 1;
        else tally.skipped += 1;

        tally.results.push({ order_id: order.id, order_number: order.order_number, status: result.status, invoice_number: result.invoice_number || '' });

        // Same attempt cap as FBR, kept on the driver's own record.
        if (result.status !== 'reported' && !result.skipped) {
          const fresh = await base44.asServiceRole.entities.Order.get(order.id).catch(() => null);
          if (fresh) {
            await base44.asServiceRole.entities.Order.update(order.id, {
              tax_response: { ...(fresh.tax_response || {}), retry_attempts: attempts + 1 },
            });
          }
        }
      }

      provincial[authority] = tally;
    }

    console.log('[Fiscal retry]', JSON.stringify({ fbr: summary, ...provincial }));
    return Response.json({ ...summary, ...provincial });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}