// CUSTOMER-FACING DISPLAY AT THE TILL
//
// The cashier shows a QR on the order screen; the customer scans it and watches
// the live transaction on their own phone — items, quantities, running total and
// the points it will earn — and can attach their rewards card themselves.
//
// The session is bound to ONE terminal and ONE transaction (the till's cart id),
// so a link can never show a different transaction's data: starting a DIFFERENT
// transaction ends the old session, and the customer page only ever reads
// through the session token. Opening the display again for the SAME transaction
// reuses that session instead of retiring it — a remounted dialog, a retried
// call or a second tap must never kill the link already on the customer's phone.
//
// Termination is server-side and immediate: paying, suspending, replacing the
// transaction or closing the display all flip status to 'ended', and the
// customer page then shows a closed state and stops showing live data.
//
// Nothing here credits points. The pending figure is display-only; the order
// path awards points once the sale is paid in full.

import {
  posProgramFor,
  posMemberView,
  registerPosCustomer,
} from '../../shared/posLoyalty.ts';
import { scopeIdForVendor } from '../../shared/restaurantGroup.ts';
import { loyaltyEntitled, LOYALTY_PLAN_ERROR } from '../../shared/loyaltyPlan.ts';
import { attachPendingAuthorization } from '../../shared/udhaarAuth.ts';

export const CUSTOMER_DISPLAY_ACTIONS = new Set([
  'open_customer_display',
  'sync_customer_display',
  'end_customer_display',
  'get_customer_display',
  'customer_display_attach',
]);

// A display link is a view of a sale being rung, not a permanent page.
const LIVE_TTL_MS = 4 * 60 * 60 * 1000;

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function round2(n: any): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function newToken(): string {
  return (
    crypto.randomUUID().replace(/-/g, '') +
    crypto.randomUUID().replace(/-/g, '').slice(0, 10)
  );
}

/** The SAME formula the till and creditOrderPoints use for pending points. */
function pendingFor(member: any, subtotal: any): number {
  if (!member) return 0;
  const rate = Number(member.effective_rate) || 0;
  const minimum = Number(member.minimum_order_amount) || 0;
  const base = Number(subtotal) || 0;
  if (rate <= 0 || base <= 0 || base < minimum) return 0;
  return Math.floor(rate * base);
}

function cleanMember(raw: any) {
  if (!raw || !String(raw.phone || '').trim()) return null;
  return {
    phone: String(raw.phone || ''),
    name: String(raw.name || ''),
    member_code: String(raw.member_code || ''),
    tier: String(raw.tier || ''),
    available_points: Number(raw.available_points) || 0,
    effective_rate: Number(raw.effective_rate) || 0,
    minimum_order_amount: Number(raw.minimum_order_amount) || 0,
  };
}

function cleanItems(raw: any) {
  return (Array.isArray(raw) ? raw : []).map((l: any) => ({
    name: String(l?.name || ''),
    quantity: Number(l?.quantity) || 1,
    price: round2(l?.price),
    subtotal: round2(l?.subtotal),
    variation: String(l?.variation || ''),
  }));
}

/** What the customer's phone is allowed to see. */
function displayView(session: any) {
  return {
    store_name: session.store_name || '',
    terminal_name: session.terminal_name || '',
    items: session.items || [],
    subtotal: Number(session.subtotal) || 0,
    discount_amount: Number(session.discount_amount) || 0,
    tax_amount: Number(session.tax_amount) || 0,
    total: Number(session.total) || 0,
    currency: session.currency || '',
    pending_points: Number(session.pending_points) || 0,
    attached_by: session.attached_by || '',
    member: session.loyalty_customer || null,
    // The udhaar approval on this screen (null when none is pending). The
    // customer's phone renders the PIN pad from this and nothing else — the
    // cashier terminal never receives it.
    udhaar: session.udhaar_auth || null,
    // The loyalty-redemption approval on this screen (null when none). Same
    // customer-only PIN pad, approving a points redemption (Stage C).
    loyalty: session.loyalty_auth || null,
    // The gift-card redemption approval on this screen (null when none). Same
    // customer-only PIN pad, approving a gift-card spend.
    giftcard: session.giftcard_auth || null,
  };
}

async function endSession(ent: any, id: string, reason: string) {
  const now = new Date().toISOString();
  await ent.updateMany(
    { id, status: 'live' },
    { $set: { status: 'ended', end_reason: reason, ended_at: now } }
  );
}

function isExpired(session: any): boolean {
  const at = session?.expires_at ? new Date(session.expires_at).getTime() : 0;
  return !!at && at < Date.now();
}

/**
 * Resolve the session a caller holds.
 *
 * A caller that already knows the id sends it back, so the steady state of a
 * polling screen is ONE get-by-id (get is budgeted at 150/60s) instead of a
 * filtered list (entity_list, 70/60s) — the budget the customer display and the
 * udhaar approval wait used to exhaust. The token is still the proof: an id is
 * only honoured when that record carries the caller's token.
 */
async function sessionFor(ent: any, token: string, sessionId: string) {
  const clean = String(token || '').trim();
  const id = String(sessionId || '').trim();
  if (id) {
    const rec = await ent.get(id).catch(() => null);
    if (rec && String(rec.session_token || '') === clean) return rec;
  }
  const rows = rowsOf(await ent.filter({ session_token: clean }));
  return rows[0] || null;
}

export async function handleCustomerDisplayAction({
  base44,
  action,
  body,
  findTerminal,
  assertPOSEntitled,
}: {
  base44: any;
  action: string;
  body: any;
  findTerminal: (token: string) => Promise<any>;
  assertPOSEntitled: (terminal: any) => Promise<any>;
}) {
  const ent = base44.asServiceRole.entities.CustomerDisplaySession;

  // ── Terminal-authenticated actions (the till drives the display) ──
  if (
    action === 'open_customer_display' ||
    action === 'sync_customer_display' ||
    action === 'end_customer_display'
  ) {
    const terminal = await findTerminal(body.terminal_token);
    if (!terminal || !terminal.is_activated || !terminal.is_active)
      return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

    const entitled = await assertPOSEntitled(terminal);
    if (!entitled.ok) return entitled.response;
    const vendor = entitled.vendor;

    // ── OPEN: a fresh QR for the transaction being rung ──
    if (action === 'open_customer_display') {
      const transactionId = String(body.transaction_id || '').trim();
      if (!transactionId)
        return Response.json({ error: 'No transaction to display' }, { status: 400 });

      const items = cleanItems(body.items);
      const subtotal = round2(body.subtotal);
      const member = cleanMember(body.loyalty_customer);
      const now = new Date().toISOString();

      const snapshot = {
        items,
        subtotal,
        discount_amount: round2(body.discount_amount),
        tax_amount: round2(body.tax_amount),
        total: round2(body.total),
        currency: body.currency || vendor?.vendor_currency || 'USD',
        loyalty_customer: member,
        attached_by: member ? 'cashier' : '',
        pending_points: pendingFor(member, subtotal),
        last_push_at: now,
      };

      // ONE display per transaction, not per dialog: a remounted dialog, a
      // retried call or a second tap must REUSE the link already on the
      // customer's phone. Retiring it here would leave the QR they just
      // scanned pointing at a dead session — which is exactly how a display
      // "ends" seconds after it opens.
      const live = rowsOf(await ent.filter({ terminal_id: terminal.id, status: 'live' }));
      const sameTxn = live.find((s: any) => String(s.transaction_id || '') === transactionId);
      if (sameTxn) {
        // A member the CUSTOMER attached themselves is never overwritten by a
        // till that has nobody attached yet.
        const keepCustomerMember =
          !member && sameTxn.attached_by === 'customer' ? sameTxn.loyalty_customer : null;
        const patch: any = keepCustomerMember
          ? {
              ...snapshot,
              loyalty_customer: keepCustomerMember,
              attached_by: 'customer',
              pending_points: pendingFor(keepCustomerMember, subtotal),
            }
          : snapshot;
        await ent.updateMany({ id: sameTxn.id, status: 'live' }, { $set: patch });
        // An approval the till asked for BEFORE this link existed shows up now.
        const pending = await attachPendingAuthorization(base44, {
          terminal_id: terminal.id,
          session_id: sameTxn.id,
        }).catch(() => null);
        return Response.json({
          success: true,
          session_token: sameTxn.session_token,
          session_id: sameTxn.id,
          url_path: `/CustomerDisplay?token=${sameTxn.session_token}`,
          expires_at: sameTxn.expires_at,
          display: displayView({
            ...sameTxn,
            ...patch,
            // Never clear an approval already showing on this link: a reused
            // session belongs to the same sale, so its pad stays as it was.
            udhaar_auth: pending || sameTxn.udhaar_auth || null,
          }),
        });
      }

      // A DIFFERENT transaction retires the previous link — and only that one,
      // so this new session can never be caught by the retire write.
      await ent.updateMany(
        { terminal_id: terminal.id, status: 'live', transaction_id: { $ne: transactionId } },
        { $set: { status: 'ended', end_reason: 'replaced', ended_at: now } }
      );

      const session = await ent.create({
        vendor_id: terminal.vendor_id,
        terminal_id: terminal.id,
        terminal_name: terminal.terminal_name || '',
        store_name: vendor?.vendor_store_name || '',
        session_token: newToken(),
        transaction_id: transactionId,
        status: 'live',
        ...snapshot,
        expires_at: new Date(Date.now() + LIVE_TTL_MS).toISOString(),
      });

      const pending = await attachPendingAuthorization(base44, {
        terminal_id: terminal.id,
        session_id: session.id,
      }).catch(() => null);

      return Response.json({
        success: true,
        session_token: session.session_token,
        session_id: session.id,
        url_path: `/CustomerDisplay?token=${session.session_token}`,
        expires_at: session.expires_at,
        display: displayView({ ...session, udhaar_auth: pending }),
      });
    }

    // ── SYNC: push the cart, learn whether the customer attached themselves ──
    if (action === 'sync_customer_display') {
      const token = String(body.session_token || '').trim();
      const session = await sessionFor(ent, token, body.session_id);
      // The id path must still prove this session belongs to THIS till.
      if (!session || String(session.terminal_id || '') !== String(terminal.id || ''))
        return Response.json({ error: 'Display session not found' }, { status: 404 });

      if (session.status !== 'live') {
        return Response.json({
          success: true,
          ended: true,
          end_reason: session.end_reason || 'ended',
        });
      }
      // A DIFFERENT cart is a different transaction — this link is over. An
      // EMPTY id is not a different cart: it only means the till lost its cart
      // id, and that must never kill the view the customer is already holding.
      const incomingTxn = String(body.transaction_id || '').trim();
      if (incomingTxn && incomingTxn !== String(session.transaction_id || '')) {
        await endSession(ent, session.id, 'replaced');
        return Response.json({ success: true, ended: true, end_reason: 'replaced' });
      }

      const subtotal = round2(body.subtotal);
      // The member the display should show. A member the CUSTOMER attached is
      // never overwritten by an empty till: the till adopts it from the
      // response and only then can it clear it.
      const incoming = cleanMember(body.loyalty_customer);
      let member = incoming || null;
      let attachedBy = incoming ? 'cashier' : '';
      if (!member && session.attached_by === 'customer' && session.loyalty_customer) {
        member = session.loyalty_customer;
        attachedBy = 'customer';
      }

      const patch: any = {
        items: cleanItems(body.items),
        subtotal,
        discount_amount: round2(body.discount_amount),
        tax_amount: round2(body.tax_amount),
        total: round2(body.total),
        currency: body.currency || session.currency,
        loyalty_customer: member,
        attached_by: attachedBy,
        pending_points: pendingFor(member, subtotal),
        last_push_at: new Date().toISOString(),
      };
      await ent.updateMany({ id: session.id, status: 'live' }, { $set: patch });

      return Response.json({
        success: true,
        ended: false,
        display: displayView({ ...session, ...patch }),
        // Present only when the CUSTOMER attached — the till adopts it.
        customer_attached: attachedBy === 'customer' ? member : null,
      });
    }

    // ── END: paid, suspended or closed — the link goes dark immediately ──
    if (action === 'end_customer_display') {
      const reason = ['paid', 'suspended', 'replaced', 'closed', 'expired'].includes(body.reason)
        ? body.reason
        : 'closed';
      const token = String(body.session_token || '').trim();
      const session = await sessionFor(ent, token, body.session_id);
      if (!session || String(session.terminal_id || '') !== String(terminal.id || ''))
        return Response.json({ success: true, ended: true });
      await endSession(ent, session.id, reason);
      return Response.json({ success: true, ended: true, end_reason: reason });
    }
  }

  // ── Public actions (session-token only, no login) ──
  if (action === 'get_customer_display') {
    const token = String(body.session_token || '').trim();
    if (!token) return Response.json({ error: 'Missing session' }, { status: 400 });

    const session = await sessionFor(ent, token, body.session_id);
    if (!session) return Response.json({ success: false, ended: true, end_reason: 'unknown' });

    if (session.status !== 'live') {
      return Response.json({
        success: true,
        ended: true,
        end_reason: session.end_reason || 'ended',
        total: Number(session.total) || 0,
        currency: session.currency || '',
      });
    }
    if (isExpired(session)) {
      await endSession(ent, session.id, 'expired');
      return Response.json({
        success: true,
        ended: true,
        end_reason: 'expired',
        total: Number(session.total) || 0,
        currency: session.currency || '',
      });
    }

    return Response.json({
      success: true,
      ended: false,
      // The caller pins this and polls by id from now on.
      session_id: session.id,
      display: displayView(session),
    });
  }

  // ── ATTACH: the customer enrolls / claims themselves from their phone ──
  if (action === 'customer_display_attach') {
    const token = String(body.session_token || '').trim();
    if (!token) return Response.json({ error: 'Missing session' }, { status: 400 });

    const rows = rowsOf(await ent.filter({ session_token: token }));
    const session = rows[0];
    if (!session || session.status !== 'live' || isExpired(session))
      return Response.json(
        { error: 'This transaction has ended — ask the cashier for a new code.' },
        { status: 409 }
      );

    // The loyalty module is Standard and above, same gate as the till.
    const plan = await loyaltyEntitled(base44, session.vendor_id);
    if (!plan.ok) return Response.json({ error: LOYALTY_PLAN_ERROR }, { status: 403 });

    const scope_id = await scopeIdForVendor(base44, session.vendor_id);
    const program = await posProgramFor(base44, scope_id);
    if (!program)
      return Response.json({ error: 'Rewards are not available at this store.' }, { status: 404 });

    // Same enrollment path the cashier's phone entry uses — phone only, no OTP,
    // one wallet per person across the store (or restaurant group).
    const registered = await registerPosCustomer(base44, {
      scope_id,
      phone: body.phone,
      name: body.name,
      program,
    });
    if (!registered.ok)
      return Response.json({ error: registered.error }, { status: registered.status });

    // A name given at enrollment fills an unnamed card, never renames one.
    const givenName = String(body.name || '').trim();
    if (!registered.created && givenName && !String(registered.wallet.customer_name || '').trim()) {
      await base44.asServiceRole.entities.CustomerLoyalty.update(registered.wallet.id, {
        customer_name: givenName,
      });
      registered.wallet.customer_name = givenName;
    }

    const member = posMemberView(registered.wallet, program);
    const patch = {
      loyalty_customer: cleanMember(member),
      attached_by: 'customer',
      pending_points: pendingFor(member, session.subtotal),
    };
    await ent.updateMany({ id: session.id, status: 'live' }, { $set: patch });

    return Response.json({
      success: true,
      created: registered.created,
      member: patch.loyalty_customer,
      display: displayView({ ...session, ...patch }),
    });
  }

  return Response.json({ error: 'Invalid action' }, { status: 400 });
}