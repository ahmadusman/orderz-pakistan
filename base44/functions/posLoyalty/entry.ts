// Loyalty redemption at the till / kiosk — by member_code barcode only.
//
// Auth is the DEVICE, not a customer login:
//   - a POS till proves itself with its terminal_token (same rule as
//     managePOSTerminal), and
//   - a kiosk is a public, vendor-scoped surface, so it names its vendor.
// In both cases the customer is identified by the barcode they scan — a typed
// phone number is refused, because possession of the card is the proof.
//
// This endpoint only HOLDS points (reserve). The deduction happens when the
// order is really placed: create_pos_order (till) and createOrder (kiosk)
// claim the reservation and commit it.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import {
  applyPosReward,
  lookupPosCustomer,
  normalizeMemberCode,
  posCartSubtotal,
  posMemberView,
  posProgramFor,
  posRewardsFor,
  registerPosCustomer,
  resolveMemberWallet,
  walletMemberCode,
} from '../../shared/posLoyalty.ts';
import { releaseReservation } from '../../shared/loyaltyReservation.ts';
import { loyaltyEntitled, LOYALTY_PLAN_ERROR } from '../../shared/loyaltyPlan.ts';
import { scopeIdForVendor } from '../../shared/restaurantGroup.ts';

// Stage C — POS PIN redemption: after the till holds a reward, push the pending
// redemption to the customer's display so they approve it with their PIN on
// their own screen (the cashier screen never shows the pad). Mirrors udhaar's
// pushAuthToDisplay; the PIN is verified from the display by manageUdhaarAuth
// (loyalty_verify / loyalty_set_pin), which flips the hold to pin_confirm_status
// 'approved' — the same gate claimReservation enforces at commit.
async function pushLoyaltyAuthToDisplay(
  base44: any,
  args: { terminalId: string; vendorId: string; reservation: any; rewardName: string },
): Promise<{ ok: boolean; reason: string }> {
  const { terminalId, vendorId, reservation, rewardName } = args;
  if (!terminalId) return { ok: false, reason: 'no-terminal' };
  if (!reservation?.id) return { ok: false, reason: 'no-reservation' };

  // The Customer that holds the PIN (same PIN as udhaar), by phone within vendor.
  const phone = String(reservation.customer_phone || '');
  let customer: any = null;
  if (phone) {
    const exact = await base44.asServiceRole.entities.Customer.filter({ vendor_id: vendorId, customer_phone: phone });
    customer = (Array.isArray(exact) ? exact : exact?.items || [])[0] || null;
    if (!customer) {
      const tail = phone.replace(/\D/g, '').slice(-10);
      if (tail.length >= 7) {
        const all = await base44.asServiceRole.entities.Customer.filter({ vendor_id: vendorId });
        const rows = Array.isArray(all) ? all : all?.items || [];
        customer = rows.find((c: any) => String(c.customer_phone || '').replace(/\D/g, '').endsWith(tail)) || null;
      }
    }
  }
  const hasPin = !!(customer && customer.udhaar_pin_set && customer.udhaar_pin_hash);

  // The terminal's newest still-open display link (same rule as udhaar). Plain
  // filter + JS sort — the options form of filter is what 400s in this runtime.
  const live = await base44.asServiceRole.entities.CustomerDisplaySession.filter({
    terminal_id: terminalId,
    status: 'live',
  });
  const rows = Array.isArray(live) ? live : live?.items || [];
  const now = Date.now();
  const open = rows
    .filter((s: any) => !s.expires_at || new Date(s.expires_at).getTime() > now)
    .sort((a: any, b: any) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime());
  const session = open[0];
  if (!session) return { ok: false, reason: `no-live-session(${rows.length})` };

  // update(id, data) — the same write the whole codebase uses; updateMany/$set 400s here.
  await base44.asServiceRole.entities.CustomerDisplaySession.update(session.id, {
    loyalty_auth: {
      reservation_id: reservation.id,
      customer_id: customer?.id || '',
      customer_name: customer?.customer_name || '',
      reward_name: rewardName || '',
      points: Number(reservation.points_held) || 0,
      status: hasPin ? 'awaiting_pin' : 'awaiting_enrollment',
      needs_enrollment: !hasPin,
      attempts_left: 5,
      locked_until: customer?.udhaar_pin_locked_until || '',
      expires_at: reservation.expires_at || '',
    },
  });
  return { ok: true, reason: `pushed:${session.id}` };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'resolve');

    // ── Who is asking: a till (terminal token) or a kiosk (vendor) ──
    let vendorId = '';
    let source = '';
    let terminalId = '';
    if (body?.terminal_token) {
      const terminals = await base44.asServiceRole.entities.POSTerminal.filter({
        terminal_token: String(body.terminal_token),
      });
      const terminal = terminals[0];
      if (!terminal || !terminal.is_activated || !terminal.is_active) {
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
      }
      vendorId = terminal.vendor_id;
      terminalId = terminal.id;
      source = 'pos';
    } else if (body?.surface === 'kiosk' && body?.vendor_id) {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
        vendor_id: String(body.vendor_id),
      });
      if (!profiles[0]) return Response.json({ error: 'Store not found' }, { status: 404 });
      vendorId = String(body.vendor_id);
      source = 'kiosk';
    } else {
      return Response.json({ error: 'Missing terminal or store' }, { status: 400 });
    }

    // ── PLAN GATE ──
    // The loyalty module is Standard and above. A downgraded vendor's till must
    // not offer rewards (resolve) or take a hold on them (apply) — the route
    // guard does not protect a device that talks to this endpoint directly.
    // RELEASE is left open on purpose: an existing hold must always be freeable.
    // Attaching a customer (lookup) and enrolling one (register) are part of the
    // same paid module: a downgraded vendor's till must not build membership.
    const gated = ['resolve', 'apply', 'customer_lookup', 'register_customer'];
    if (gated.includes(action)) {
      const plan = await loyaltyEntitled(base44, vendorId);
      if (!plan.ok) return Response.json({ error: LOYALTY_PLAN_ERROR }, { status: 403 });
    }

    // ── CUSTOMER LOOKUP: who is standing at the counter? ──
    // Phone number or member barcode, resolved in the store's POOLING SCOPE so a
    // restaurant-group member is found once for the whole group. Nothing moves:
    // the response carries the balance and the earn terms the till shows as
    // PENDING points.
    if (action === 'customer_lookup') {
      const scope_id = await scopeIdForVendor(base44, vendorId);
      const program = await posProgramFor(base44, scope_id);
      if (!program) {
        return Response.json(
          { error: 'This store has no active loyalty program.' },
          { status: 404 }
        );
      }
      const found = await lookupPosCustomer(base44, { scope_id, query: body?.query });
      if (!found.ok) return Response.json({ error: found.error }, { status: found.status });
      return Response.json({
        success: true,
        found: !!found.wallet,
        member: found.wallet ? posMemberView(found.wallet, program) : null,
        phone: found.phone,
      });
    }

    // ── REGISTER: enroll the customer by phone (no OTP, no SMS) ──
    if (action === 'register_customer') {
      const scope_id = await scopeIdForVendor(base44, vendorId);
      const program = await posProgramFor(base44, scope_id);
      if (!program) {
        return Response.json(
          { error: 'This store has no active loyalty program.' },
          { status: 404 }
        );
      }
      const registered = await registerPosCustomer(base44, {
        scope_id,
        phone: body?.phone,
        name: body?.name,
        program,
      });
      if (!registered.ok) {
        return Response.json({ error: registered.error }, { status: registered.status });
      }
      return Response.json({
        success: true,
        created: registered.created,
        member: posMemberView(registered.wallet, program),
      });
    }

    // ── RESOLVE: the scan → who is this card, what can it spend ──
    if (action === 'resolve') {
      const resolved = await resolveMemberWallet(base44, {
        vendor_id: vendorId,
        member_code: body?.member_code,
      });
      if (!resolved.ok) return Response.json({ error: resolved.error }, { status: resolved.status });
      const wallet = resolved.wallet;

      const priced = await posCartSubtotal(base44, { vendor_id: vendorId, items: body?.items || [] });
      if (!priced.ok) return Response.json({ error: priced.error }, { status: priced.status });

      const { available, tier, rewards } = await posRewardsFor(base44, {
        vendor_id: vendorId,
        wallet,
        subtotal: priced.subtotal,
        menu: priced.menu,
      });

      return Response.json({
        success: true,
        member: {
          member_code: walletMemberCode(wallet),
          name: wallet.customer_name || '',
          tier,
          total_points: Number(wallet.total_points) || 0,
          reserved_points: Number(wallet.reserved_points) || 0,
          available_points: available,
        },
        subtotal: priced.subtotal,
        rewards,
      });
    }

    // ── APPLY: take the hold (no points move) ──
    if (action === 'apply') {
      const rewardId = String(body?.reward_id || '').trim();
      if (!rewardId) return Response.json({ error: 'reward_id is required' }, { status: 400 });
      if (!normalizeMemberCode(body?.member_code)) {
        return Response.json({ error: 'Scan the customer’s loyalty card to redeem.' }, { status: 400 });
      }

      const applied = await applyPosReward(base44, {
        vendor_id: vendorId,
        member_code: body?.member_code,
        reward_id: rewardId,
        items: body?.items || [],
        idempotency_key: String(body?.idempotency_key || ''),
      });
      if (!applied.ok) return Response.json({ error: applied.error }, { status: applied.status });

      // Stage C: the hold is created pin_confirm_status 'awaiting' — it can't be
      // committed until the customer approves it with their PIN on the display.
      // Push the pad to the till's customer display (best-effort). The till then
      // polls `loyalty_status`.
      if (source === 'pos') {
        // Best-effort, but recorded: write the push outcome onto the hold so a
        // failure can be diagnosed instead of vanishing. (Diagnostic breadcrumb.)
        let pushNote = '';
        try {
          const r = await pushLoyaltyAuthToDisplay(base44, {
            terminalId,
            vendorId,
            reservation: applied.reservation,
            rewardName: applied.reward?.reward_name || '',
          });
          pushNote = `loyaltypush ${r.ok ? 'OK' : 'SKIP'} ${r.reason} term=${terminalId}`;
        } catch (e: any) {
          pushNote = `loyaltypush THREW ${e?.message || 'err'} term=${terminalId}`;
        }
        try {
          await base44.asServiceRole.entities.LoyaltyReservation.update(applied.reservation.id, {
            description: pushNote,
          });
        } catch { /* breadcrumb only */ }
      }

      return Response.json({
        success: true,
        needs_pin: source === 'pos',
        reservation_id: applied.reservation.id,
        member_code: normalizeMemberCode(body?.member_code),
        reward_id: applied.reward.id,
        reward_name: applied.reward.reward_name || '',
        points_held: Number(applied.reservation.points_held) || 0,
        discount_amount: applied.value,
        grant: applied.grant,
        subtotal: applied.subtotal,
        available_points: applied.available,
      });
    }

    // ── RELEASE: the reward was removed or the sale was voided ──
    // ── TILL: poll whether the customer has approved the redemption on their
    // display. Not plan-gated — the till must always be able to watch a hold. ──
    if (action === 'loyalty_status') {
      const rid = String(body?.reservation_id || '').trim();
      if (!rid) return Response.json({ error: 'reservation_id is required' }, { status: 400 });
      const rows = await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: rid });
      const r = (Array.isArray(rows) ? rows : rows?.items || [])[0];
      if (!r) return Response.json({ error: 'Redemption not found' }, { status: 404 });
      return Response.json({
        success: true,
        status: r.pin_confirm_status || 'awaiting',
        reservation_status: r.status || '',
        expired: !!(r.expires_at && new Date(r.expires_at).getTime() < Date.now()),
      });
    }

    if (action === 'release') {
      const reservationId = String(body?.reservation_id || '').trim();
      if (!reservationId) return Response.json({ error: 'reservation_id is required' }, { status: 400 });
      const rows = await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: reservationId });
      const reservation = rows[0];
      // A hold from another store is never released by this device.
      if (!reservation || reservation.vendor_id !== vendorId) {
        return Response.json({ success: true, released: false });
      }
      const released = await releaseReservation(base44, {
        reservation_id: reservationId,
        reason: String(body?.reason || 'pos_voided'),
      });
      return Response.json({ success: true, ...released });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});