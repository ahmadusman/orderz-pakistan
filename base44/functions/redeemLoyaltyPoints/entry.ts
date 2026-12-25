import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveLoyaltyViewerScope, canViewOwnRecord } from '../../shared/loyaltyViewAuth.ts';
import { resolveWallet } from '../../shared/loyaltyWallet.ts';
import { reserveReward, releaseReservation } from '../../shared/loyaltyReservation.ts';
import { computeOrderTotals, discountedBase } from '../../shared/orderPricing.ts';
import { checkRewardEligibility, tierLadderFrom } from '../../shared/loyaltyRewardRules.ts';
import { loyaltyEntitled, LOYALTY_PLAN_ERROR } from '../../shared/loyaltyPlan.ts';
import { scopeIdForVendor } from '../../shared/restaurantGroup.ts';
import { verifyPin, isValidPin, hashPin, newPinSalt } from '../../shared/udhaarPin.ts';

// Customer-facing loyalty reward APPLY. Called from the checkout popup when a
// logged-in customer picks a reward for their order.
//
// PHASE 3 — APPLY NEVER DEDUCTS. Applying puts the reward ON HOLD for this
// checkout (LoyaltyReservation + the wallet's reserved_points counter) and
// returns the discount to show. The points leave the wallet only when
// createOrder really places the order (commitReservation). So:
//   - the × chip → action 'release'   (hold freed, balance untouched)
//   - closing / abandoning checkout   → action 'release'
//   - never placing the order         → the hold times out (TTL) and is swept
//
// MONEY RULES (see base44/shared/loyaltyReservation.ts):
//   - The hold is one compare-and-swap on reserved_points, so two concurrent
//     applies can never hold the same points twice and the spendable balance
//     can never go negative.
//   - Every apply carries an idempotency key. A retry (timeout, double click)
//     with the same key returns the SAME hold instead of holding points twice.
//   - Release is guarded on status reserved: it can never free points a commit
//     already spent, and calling it twice is a no-op.
//
// GROUP SCOPE: the reward catalog, the wallet and the program are keyed by the
// store's pool — its admin-assigned restaurant group, else its own vendor id
// (standalone, unchanged). Points earned at any member of the group are
// therefore spendable here. The plan gate stays on the REAL vendor.
//
// Identity: the caller must be the authenticated customer the record belongs
// to (customer_user_id, or the phone on their own User account). An
// unauthenticated caller gets a 401 — no personal data leaves.

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

// ── Loyalty-redemption PIN gate (reuses the SAME customer PIN as udhaar) ──────
const MAX_PIN_FAILS = 5;                 // cumulative wrong PINs before lockout
const PIN_LOCK_MS = 15 * 60 * 1000;      // lockout duration — matches udhaar

function digitsOf(v: any): string {
  return String(v || '').replace(/\D/g, '');
}

// The Customer record that holds the PIN for a wallet's phone, within the REAL
// vendor (the PIN lives per vendor + phone, like udhaar). Exact phone first,
// then a last-10-digits match so formatting differences still resolve.
async function customerForPin(base44: any, vendor_id: string, phone: string): Promise<any> {
  if (!vendor_id || !phone) return null;
  const exact = rowsOf(
    await base44.asServiceRole.entities.Customer.filter({ vendor_id, customer_phone: phone }),
  )[0];
  if (exact) return exact;
  const tail = digitsOf(phone).slice(-10);
  if (tail.length < 7) return null;
  const all = rowsOf(
    await base44.asServiceRole.entities.Customer.filter({ vendor_id }, { limit: 500 }),
  );
  return all.find((c: any) => digitsOf(c.customer_phone).endsWith(tail)) || null;
}

/**
 * The order's REAL figures, recomputed here from the stored menu with the very
 * same pricing module createOrder uses. The apply step therefore prices the
 * reward on the server's numbers — the cart's own subtotal, delivery fee and
 * item prices are never read, so a crafted request can neither unlock a
 * minimum-order reward nor inflate the base a percentage reward is worked out
 * on, and a grant (free item / free delivery) is priced from stored data too.
 */
async function loadServerPricing(
  base44: any,
  vendor_id: string,
  body: any,
  reward: any
): Promise<
  | { ok: true; subtotal: number; deliveryFee: number; freeItemPrice: number; freeItemName: string }
  | { ok: false; status: number; error: string }
> {
  const items = Array.isArray(body?.items) ? body.items : [];
  if (items.length === 0) {
    return { ok: false, status: 400, error: 'Your cart is empty.' };
  }

  const [profiles, menuItems, categories, schedules, coupons, deliveryZones] = await Promise.all([
    base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }),
    base44.asServiceRole.entities.MenuItem.filter({ vendor_id }),
    base44.asServiceRole.entities.Category.filter({ vendor_id }),
    base44.asServiceRole.entities.AvailabilitySchedule.filter({ vendor_id }),
    base44.asServiceRole.entities.Coupon.filter({ vendor_id }),
    base44.asServiceRole.entities.DeliveryZone.filter({ vendor_id }),
  ]);
  const profile = rowsOf(profiles)[0];
  if (!profile) return { ok: false, status: 404, error: 'Store not found' };

  const orderItems = items.map((it: any) => ({
    menu_item_id: it?.menu_item_id || it?.item_id,
    name: it?.name || '',
    quantity: Number(it?.quantity) || 0,
    variation: it?.variation || '',
    addons: Array.isArray(it?.addons) ? it.addons : [],
    customizations: Array.isArray(it?.customizations) ? it.customizations : [],
  }));

  // Price against the fulfilment the customer actually chose: a delivery order
  // carries a fee, and that fee is exactly what a free_delivery reward waives.
  // No address is required — a fixed fee resolves without one.
  const deliveryType = body?.delivery_type === 'delivery' ? 'delivery' : 'pickup';
  const computed: any = computeOrderTotals({
    profile,
    menuItems: rowsOf(menuItems),
    categories: rowsOf(categories),
    schedules: rowsOf(schedules),
    coupons: rowsOf(coupons),
    deliveryZones: rowsOf(deliveryZones),
    orderItems,
    deliveryType,
    deliveryLocation: body?.delivery_location || null,
    scheduledForMs: null,
    nowMs: Date.now(),
    tip: 0,
    couponCode: '',
  } as any);

  if (!computed?.ok) {
    const first = Array.isArray(computed?.errors) ? computed.errors[0] : null;
    return { ok: false, status: 400, error: first || 'This order could not be priced.' };
  }

  // The reward's free item, resolved from the STORED menu — its own price, and
  // only while it is still on sale.
  const freeItemId = String(reward?.free_item_id || '').trim();
  const freeItem = freeItemId
    ? rowsOf(menuItems).find((m: any) => m?.id === freeItemId && m?.is_available !== false) || null
    : null;

  return {
    ok: true,
    subtotal: Number(computed.subtotal) || 0,
    deliveryFee: deliveryType === 'delivery' ? Number(computed.deliveryFee) || 0 : 0,
    freeItemPrice: freeItem ? Number(discountedBase(freeItem)) || 0 : 0,
    freeItemName: freeItem?.name || '',
  };
}

/** One response shape for both a fresh hold and an idempotent replay. */
function reservationResponse(args: {
  reward: any;
  discountAmount: number;
  pointsHeld: number;
  newBalance: number;
  available: number;
  reservation: any;
  grant?: any;
  replayed?: boolean;
}) {
  const { reward, discountAmount, pointsHeld, newBalance, available, reservation, grant, replayed } = args;
  return Response.json({
    ok: true,
    replayed: !!replayed,
    // The handle createOrder commits at Place Order. Nothing is deducted yet.
    reservation_id: reservation?.id || null,
    redemption_id: reservation?.id || null,
    expires_at: reservation?.expires_at || null,
    reward: {
      id: reward.id,
      reward_name: reward.reward_name,
      reward_type: reward.reward_type,
      reward_value: Number(reward.reward_value) || 0,
    },
    // Kept for the checkout chip's wording: these points are HELD, not spent.
    points_held: pointsHeld,
    points_redeemed: pointsHeld,
    // A grant (free item / free delivery) the checkout shows as an inclusion
    // rather than a money-off discount. The order applies it server-side.
    grant: grant
      ? {
          type: grant.type,
          menu_item_id: grant.menu_item_id || '',
          name: grant.name || '',
          value: Number(grant.value) || 0,
        }
      : null,
    discount_type: reward.reward_type === 'discount_percentage' ? 'percentage' : 'fixed',
    discount_value: Number(reward.reward_value) || 0,
    discount_amount: discountAmount,
    available_points: available,
    new_balance: newBalance,
  });
}

export default async function(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => ({}));
    const { vendor_id, reward_id } = body || {};
    const action = String(body?.action || 'reserve');
    if (!vendor_id) return Response.json({ error: 'vendor_id is required' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'You must be logged in to redeem rewards.' }, { status: 401 });

    const scope = resolveLoyaltyViewerScope(user, vendor_id);
    if (scope === 'none') {
      return Response.json({ error: 'You must be logged in to redeem rewards.' }, { status: 403 });
    }

    // GROUP SCOPE: the reward catalog, the customer's wallet and the ledger live
    // under the store's pool — its admin-assigned restaurant group, else its own
    // vendor id (standalone, unchanged). Resolved from the store's own profile,
    // never from the request body.
    const scopeId = await scopeIdForVendor(base44, vendor_id);

    // ── RELEASE ───────────────────────────────────────────────────────────
    // The × chip and an abandoned checkout both land here. Frees the hold with
    // no deduction; a reservation that was already committed is left alone.
    if (action === 'release') {
      const reservationId = String(body.reservation_id || '').trim();
      if (!reservationId) return Response.json({ error: 'reservation_id is required' }, { status: 400 });

      const rows: any[] = await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: reservationId });
      const reservation = (Array.isArray(rows) ? rows : []).find((r: any) => r?.id === reservationId);
      // A hold belongs to the store's pool, so it is compared against the scope.
      if (!reservation || reservation.vendor_id !== scopeId) {
        return Response.json({ ok: true, released: false });
      }
      // Only the customer who made the hold (or the vendor/admin) may drop it.
      if (scope === 'own' && reservation.customer_user_id && reservation.customer_user_id !== user.id) {
        return Response.json({ error: 'This reward does not belong to your account.' }, { status: 403 });
      }
      const released = await releaseReservation(base44, {
        reservation_id: reservationId,
        reason: body.reason || 'customer_removed',
      });
      return Response.json({ ok: true, ...released });
    }

    // ── PIN GATE: approve a held redemption with the customer's PIN ──────────
    // A hold is created pin_confirm_status:'awaiting' (shared/loyaltyReservation
    // .ts) and can only be committed once approved here. Same PIN as udhaar,
    // stored on the Customer record (keyed by vendor + phone), shared lockout.
    if (action === 'pin_status' || action === 'pin_verify' || action === 'pin_set') {
      const reservationId = String(body.reservation_id || '').trim();
      if (!reservationId) return Response.json({ error: 'reservation_id is required' }, { status: 400 });

      const row = rowsOf(
        await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: reservationId }),
      )[0];
      if (!row) {
        return Response.json({ error: 'No reward hold found. Please re-apply the reward.' }, { status: 404 });
      }
      // Only the customer the hold belongs to may approve it (app path).
      if (scope === 'own' && (!row.customer_user_id || row.customer_user_id !== user.id)) {
        return Response.json({ error: 'This redemption can only be approved by the customer it belongs to.' }, { status: 403 });
      }

      const nowIso = new Date().toISOString();

      if (action === 'pin_status') {
        return Response.json({
          status: row.pin_confirm_status || 'awaiting',
          reservation_status: row.status,
          expired: !!(row.expires_at && String(row.expires_at) <= nowIso),
        });
      }

      // verify + set both require an active, unexpired hold.
      if (row.status !== 'reserved') {
        return Response.json({ error: 'This reward hold is no longer active. Please re-apply the reward.' }, { status: 409 });
      }
      if (row.expires_at && String(row.expires_at) <= nowIso) {
        return Response.json({ error: 'This reward hold has expired. Please re-apply the reward.' }, { status: 409 });
      }
      if (row.pin_confirm_status === 'approved') {
        return Response.json({ ok: true, status: 'approved' });
      }

      // ── SET PIN (first-time enrollment) ──
      if (action === 'pin_set') {
        const newPin = String(body.pin || '').trim();
        if (!isValidPin(newPin)) {
          return Response.json({ ok: false, error: 'Your PIN must be 4 to 6 digits.' }, { status: 400 });
        }
        let customer = await customerForPin(base44, vendor_id, String(row.customer_phone || ''));
        if (!customer) {
          customer = await base44.asServiceRole.entities.Customer.create({
            vendor_id,
            customer_phone: String(row.customer_phone || ''),
          });
        }
        // Never silently overwrite an existing PIN — they must know it to change it.
        if (customer.udhaar_pin_set && customer.udhaar_pin_hash) {
          return Response.json({ ok: false, status: 'already_set', error: 'A PIN already exists for this account. Enter it to approve.' }, { status: 409 });
        }
        const salt = newPinSalt();
        const hash = await hashPin(newPin, salt);
        await base44.asServiceRole.entities.Customer.update(customer.id, {
          udhaar_pin_hash: hash,
          udhaar_pin_salt: salt,
          udhaar_pin_set: true,
          udhaar_pin_fail_count: 0,
          udhaar_pin_locked_until: null,
        });
        await base44.asServiceRole.entities.LoyaltyReservation.update(row.id, { pin_confirm_status: 'approved' });
        return Response.json({ ok: true, status: 'approved' });
      }

      // ── VERIFY existing PIN ──
      const customer = await customerForPin(base44, vendor_id, String(row.customer_phone || ''));
      if (!customer) {
        return Response.json({ ok: false, status: 'needs_enrollment', error: 'No PIN is set for this account yet. Set your PIN, then try again.' });
      }
      if (customer.udhaar_pin_locked_until && new Date(customer.udhaar_pin_locked_until).getTime() > Date.now()) {
        return Response.json({ ok: false, status: 'locked', until: customer.udhaar_pin_locked_until, error: 'Your PIN is locked after too many attempts. Please try again later or ask staff to reset it.' });
      }
      if (!customer.udhaar_pin_set || !customer.udhaar_pin_hash || !customer.udhaar_pin_salt) {
        return Response.json({ ok: false, status: 'needs_enrollment', error: 'Set your PIN first, then approve the redemption.' });
      }
      const pin = String(body.pin || '').trim();
      if (!isValidPin(pin)) {
        return Response.json({ ok: false, status: 'awaiting_pin', error: 'Enter your PIN.' });
      }
      const matches = await verifyPin(pin, customer.udhaar_pin_salt, customer.udhaar_pin_hash);
      if (matches) {
        await base44.asServiceRole.entities.LoyaltyReservation.update(row.id, { pin_confirm_status: 'approved' });
        await base44.asServiceRole.entities.Customer.update(customer.id, {
          udhaar_pin_fail_count: 0,
          udhaar_pin_locked_until: null,
        });
        return Response.json({ ok: true, status: 'approved' });
      }
      const fails = (Number(customer.udhaar_pin_fail_count) || 0) + 1;
      const lockUntil = fails >= MAX_PIN_FAILS ? new Date(Date.now() + PIN_LOCK_MS).toISOString() : null;
      await base44.asServiceRole.entities.Customer.update(customer.id, {
        udhaar_pin_fail_count: fails,
        udhaar_pin_locked_until: lockUntil,
      });
      if (lockUntil) {
        return Response.json({ ok: false, status: 'locked', until: lockUntil, error: 'Your PIN is now locked after too many attempts.' });
      }
      return Response.json({ ok: false, status: 'wrong_pin', fails_left: Math.max(0, MAX_PIN_FAILS - fails), error: 'Incorrect PIN.' });
    }

    // ── RESERVE ───────────────────────────────────────────────────────────
    if (!reward_id) return Response.json({ error: 'reward_id is required' }, { status: 400 });

    // PLAN GATE: redeeming is a Standard-and-above feature. Checked before any
    // pricing or hold work, so a downgraded vendor's customer is told plainly
    // that rewards are not available — and no reservation is ever created.
    // Checked on the REAL vendor: each group member is entitled in its own
    // right. RELEASE (above) is deliberately NOT gated: a hold taken before a
    // downgrade must still be given back, or those points stay stuck.
    const plan = await loyaltyEntitled(base44, vendor_id);
    if (!plan.ok) return Response.json({ error: LOYALTY_PLAN_ERROR }, { status: 403 });

    // Idempotency: one key per apply attempt, reused by the caller on a retry.
    // Without it a timeout retry would take a second hold on the same points.
    const idempotencyKey = String(body.idempotency_key || '').trim();
    if (!idempotencyKey) {
      return Response.json({ error: 'idempotency_key is required' }, { status: 400 });
    }

    // Load the reward from the POOL's catalog (public — LoyaltyReward is
    // vendor+admin restricted, so service role is required).
    const rewards = await base44.asServiceRole.entities.LoyaltyReward.filter({
      vendor_id: scopeId, is_active: true, id: reward_id,
    });
    const reward = rewards[0];
    if (!reward) return Response.json({ error: 'This reward is no longer available.' }, { status: 404 });

    // Find the customer's loyalty record — keyed by the pool, so it is the ONE
    // wallet this customer has across every member of the group.
    let customer: any = null;
    if (scope === 'full') {
      // Vendor/admin applying for a customer — require a phone in the body.
      const phone = body.customer_phone;
      if (!phone) return Response.json({ error: 'customer_phone is required' }, { status: 400 });
      const found = await resolveWallet(base44, { vendor_id: scopeId, phone, reason: 'vendor redemption' });
      customer = found.wallet;
    } else {
      // scope === 'own' — only the caller's own record, resolved through the
      // single-wallet invariant, so a guest (phone-only) wallet MERGES into
      // their account instead of staying unreachable.
      const ownPhone = String(user.customer_phone || user.customer_whatsapp || '').trim();
      const found = await resolveWallet(base44, {
        vendor_id: scopeId, phone: ownPhone, user_id: user.id, reason: 'redemption',
      });
      customer = found.wallet;

      if (customer && !customer.customer_user_id) {
        await base44.asServiceRole.entities.CustomerLoyalty.updateMany(
          {
            id: customer.id,
            $or: [{ customer_user_id: { $exists: false } }, { customer_user_id: null }],
          },
          { $set: { customer_user_id: user.id } }
        );
        customer = { ...customer, customer_user_id: user.id };
      }

      if (!customer) {
        return Response.json({ error: 'No loyalty account found for your account.' }, { status: 404 });
      }
    }

    if (!customer) return Response.json({ error: 'No loyalty account found.' }, { status: 404 });

    // Verify the caller is allowed to redeem from this record.
    if (scope === 'own' && !canViewOwnRecord(user, customer)) {
      return Response.json({ error: 'This loyalty account does not belong to you.' }, { status: 403 });
    }

    // Price the cart on the SERVER before any rule about the order's value is
    // applied. body.subtotal is ignored entirely. Runs after the ownership
    // checks, so a caller may never learn anything about a wallet that is not
    // theirs — not even whether the store exists.
    const pricing = await loadServerPricing(base44, vendor_id, body, reward);
    if (!pricing.ok) return Response.json({ error: pricing.error }, { status: pricing.status });
    const orderSubtotal = pricing.subtotal;

    // ── REWARD RULES, SERVER-SIDE ─────────────────────────────────────────
    // valid_until, usage_limit, minimum_order_amount (against the server
    // subtotal) and tier_required, all read from the STORED reward and the
    // wallet's current tier, and all re-checked again at commit. A grant is
    // priced here too: the free item's stored price, the server's delivery fee.
    const programs = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: scopeId }));
    const eligible = checkRewardEligibility({
      reward,
      serverSubtotal: orderSubtotal,
      customerTier: customer.current_tier,
      ladder: tierLadderFrom(programs[0]),
      freeItemPrice: pricing.freeItemPrice,
      freeItemName: pricing.freeItemName,
      deliveryFee: pricing.deliveryFee,
    });
    if (!eligible.ok) {
      return Response.json({ error: eligible.error }, { status: eligible.status });
    }
    const grant = eligible.grant;
    // What comes off the total: a money-off reward's value, or the waived
    // delivery fee. A free item grants the item itself, so nothing is deducted
    // from the bill — it is added at zero when the order is placed.
    const discountAmount = grant
      ? grant.type === 'free_delivery' ? grant.value : 0
      : eligible.value;
    const discountType = grant
      ? grant.type
      : reward.reward_type === 'discount_percentage' ? 'percentage' : 'fixed';
    const discountValue = grant ? grant.value : Number(reward.reward_value) || 0;

    // vendor_id stays the REAL vendor: the hold's own plan gate and its pool
    // resolution both happen inside reserveReward.
    const reserved = await reserveReward(base44, {
      vendor_id,
      wallet: customer,
      reward,
      points: Number(reward.points_required) || 0,
      discountAmount,
      discountType,
      discountValue,
      idempotencyKey,
      orderSubtotal,
      grant,
    });
    if (!reserved.ok) {
      return Response.json({ error: reserved.error }, { status: reserved.status || 400 });
    }

    return reservationResponse({
      reward,
      discountAmount,
      grant,
      pointsHeld: Number(reserved.reservation.points_held) || 0,
      // total_points is untouched until the order is placed — the hold only
      // reduces what is SPENDABLE, so the dialog must read `available` (the
      // post-hold figure from the reservation path), never total_points.
      newBalance: Number(customer.total_points) || 0,
      available: Number(reserved.available) || 0,
      reservation: reserved.reservation,
      replayed: reserved.replayed,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}