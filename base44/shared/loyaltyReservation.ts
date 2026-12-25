// THE loyalty POINTS HOLD — reserve → commit → release.
//
// Points never leave a wallet at "Apply". Applying a reward only takes a HOLD:
// the wallet's `reserved_points` counter goes up, `total_points` does not move.
// The points are deducted exactly once, inside createOrder, at the moment the
// order is really placed (commit). If the customer removes the reward, closes
// checkout, or simply never places the order, the hold is released (or expires)
// and the balance was never touched — an abandoned checkout can never burn
// points.
//
// MONEY RULES enforced here:
//   - A hold is taken with ONE compare-and-swap on `reserved_points`, so two
//     concurrent applies can never hold the same points twice and the spendable
//     balance (total_points − reserved_points) can never go negative.
//   - A reservation is claimed with a guarded status transition
//     reserved → committing, so ONE order can consume it. A second order trying
//     the same reservation loses the race and gets a 409.
//   - The commit is ONE guarded $inc that moves total_points and reserved_points
//     together, so the deduction is atomic and can never happen twice.
//   - Release and expiry are guarded too (status reserved only), so a release
//     racing a commit can never free points that were just spent.

import { checkRewardEligibility, tierLadderFrom } from './loyaltyRewardRules.ts';
import { recomputeWalletTier } from './loyaltyTiers.ts';
import { loyaltyEntitled, LOYALTY_PLAN_ERROR } from './loyaltyPlan.ts';
import { scopeIdForVendor } from './restaurantGroup.ts';

export const RESERVATION_TTL_MS = 15 * 60 * 1000;
const MAX_CAS_ATTEMPTS = 5;

function num(n: any): number {
  return Number(n) || 0;
}

/** Entity filters return an array in the SDK; tolerate the paged form too. */
function list(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function nowIso(): string {
  return new Date().toISOString();
}

async function readWallet(base44: any, wallet_id: string): Promise<any | null> {
  if (!wallet_id) return null;
  const rows = list(await base44.asServiceRole.entities.CustomerLoyalty.filter({ id: wallet_id }));
  return rows[0] || null;
}

/** Spendable points = balance minus everything currently held for checkouts. */
export function availablePoints(wallet: any): number {
  return Math.max(0, num(wallet?.total_points) - Math.max(0, num(wallet?.reserved_points)));
}

/** Give a hold back. Guarded, so a double release can never push the counter negative. */
export async function freeHold(base44: any, wallet_id: string, points: any): Promise<void> {
  const p = num(points);
  if (!wallet_id || p <= 0) return;
  await base44.asServiceRole.entities.CustomerLoyalty.updateMany(
    { id: wallet_id, reserved_points: { $gte: p } },
    { $inc: { reserved_points: -p } }
  ).catch(() => null);
}

/**
 * Take a hold of `points` on the wallet. Compare-and-swap on the exact
 * `reserved_points` value read, retried a bounded number of times — a racing
 * apply changes the counter and this one re-reads instead of overdrawing.
 */
export async function holdPoints(base44: any, wallet_id: string, points: any): Promise<
  { ok: true; available: number } | { ok: false; status: number; error: string }
> {
  const p = num(points);
  if (p <= 0) return { ok: true, available: 0 };

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt++) {
    const wallet = await readWallet(base44, wallet_id);
    if (!wallet) return { ok: false, status: 404, error: 'No loyalty account found.' };
    const reserved = Math.max(0, num(wallet.reserved_points));
    const available = availablePoints({ ...wallet, reserved_points: reserved });
    if (available < p) {
      return {
        ok: false,
        status: 400,
        error: `You need ${p} points to redeem this reward.`,
      };
    }
    // A declared field is stored as null (not missing), and Mongo never matches
    // a missing field against 0 — so an untouched counter is matched both ways.
    const cas: any = await base44.asServiceRole.entities.CustomerLoyalty.updateMany(
      {
        id: wallet_id,
        $or: [
          { reserved_points: reserved },
          ...(reserved === 0 ? [{ reserved_points: { $exists: false } }] : []),
        ],
      },
      { $inc: { reserved_points: p } }
    );
    if (num(cas?.updated) === 1) return { ok: true, available: available - p };
  }
  return { ok: false, status: 409, error: 'Your points are in use by another checkout. Please try again.' };
}

/**
 * Free the holds this customer let lapse. Runs before a new hold is taken, so a
 * timed-out reservation never locks the customer out of their own points.
 */
export async function sweepExpiredReservations(
  base44: any,
  args: { vendor_id: string; customer_phone?: string; customer_user_id?: string }
): Promise<string[]> {
  const { vendor_id, customer_phone, customer_user_id } = args;
  const query: any = { vendor_id, status: 'reserved' };
  if (customer_phone) query.customer_phone = customer_phone;
  else if (customer_user_id) query.customer_user_id = customer_user_id;
  else return [];

  const rows = list(
    await base44.asServiceRole.entities.LoyaltyReservation.filter(query, '-created_date', 50)
  ).filter((r: any) => r.expires_at && String(r.expires_at) <= nowIso());

  const swept: string[] = [];
  for (const row of rows) {
    const claim: any = await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
      { id: row.id, status: 'reserved' },
      { $set: { status: 'expired', released_at: nowIso(), release_reason: 'timeout' } }
    );
    if (num(claim?.updated) !== 1) continue; // another caller swept or committed it
    await freeHold(base44, row.wallet_id, row.points_held);
    swept.push(row.id);
  }
  return swept;
}

/**
 * Put a reward on hold for this checkout. No points are deducted.
 * A retry of the same apply (same idempotency key) returns the SAME live
 * reservation instead of holding the points a second time.
 */
export async function reserveReward(
  base44: any,
  args: {
    vendor_id: string;
    wallet: any;
    reward: any;
    points: number;
    discountAmount: number;
    discountType: string;
    discountValue: number;
    idempotencyKey: string;
    ttlMs?: number;
    /** SERVER-computed subtotal the hold was priced against (re-checked at commit). */
    orderSubtotal?: number;
    /**
     * The non-discount grant this reward carries (free_item / free_delivery),
     * priced by the server at apply time and frozen on the row so the commit can
     * re-check it without trusting anything new.
     */
    grant?: { type: 'free_item'; menu_item_id?: string; value?: number } | { type: 'free_delivery'; value?: number } | null;
  }
): Promise<{ ok: true; reservation: any; replayed: boolean; available?: number } | { ok: false; status: number; error: string }> {
  const { vendor_id, wallet, reward, points, idempotencyKey } = args;

  // PLAN GATE: taking a hold IS redeeming — this is the one entry every apply
  // goes through (the customer checkout and the till/kiosk alike). A vendor
  // below the loyalty plan cannot put a reward on hold, so nothing can be
  // committed for them either. RELEASE is deliberately not gated: a hold taken
  // before a downgrade must still be given back, or those points stay stuck.
  // The gate is checked on the REAL vendor — each group member is entitled in
  // its own right.
  const plan = await loyaltyEntitled(base44, vendor_id);
  if (!plan.ok) return { ok: false, status: 403, error: LOYALTY_PLAN_ERROR };

  // POOL: a hold belongs to the store's scope (its admin-assigned restaurant
  // group, else its own vendor id), so a reservation taken at one member is
  // found, swept and committed at any other member. Standalone vendors resolve
  // to their own id — identical to before.
  const pool = await scopeIdForVendor(base44, vendor_id);

  // Self-healing: anything this customer let expire no longer holds points.
  await sweepExpiredReservations(base44, {
    vendor_id: pool,
    customer_phone: wallet.customer_phone,
    customer_user_id: wallet.customer_user_id,
  });

  if (idempotencyKey) {
    const priors = list(
      await base44.asServiceRole.entities.LoyaltyReservation.filter(
        { vendor_id: pool, idempotency_key: idempotencyKey },
        '-created_date',
        5
      )
    ).filter((r: any) => r.customer_phone === wallet.customer_phone);

    // Newest first: only a still-live hold replays. A released/expired one was
    // already given back, so a fresh apply is allowed to take a new hold.
    const live = priors.find(
      (r: any) => r.status === 'reserved' && String(r.expires_at || '') > nowIso()
    );
    if (live) {
      if (live.reward_id !== reward.id) {
        return { ok: false, status: 409, error: 'You have already applied a different reward to this checkout.' };
      }
      // The hold is already counted in reserved_points, so what is left is the
      // customer's real spendable balance.
      const current = await readWallet(base44, wallet.id);
      return { ok: true, reservation: live, replayed: true, available: availablePoints(current) };
    }
    const committed = priors.find((r: any) => r.status === 'committed' || r.status === 'committing');
    if (committed && committed.reward_id === reward.id) {
      return { ok: false, status: 409, error: 'This reward has already been used on an order.' };
    }
  }

  const hold = await holdPoints(base44, wallet.id, points);
  if (!hold.ok) return hold;

  const ttl = num(args.ttlMs) || RESERVATION_TTL_MS;
  let reservation: any;
  try {
    reservation = await base44.asServiceRole.entities.LoyaltyReservation.create({
      // The POOL, so the hold is visible (and commit-able) at every member of
      // the group. For a standalone vendor this is its own id.
      vendor_id: pool,
      wallet_id: wallet.id,
      customer_phone: wallet.customer_phone,
      customer_user_id: wallet.customer_user_id || null,
      reward_id: reward.id,
      reward_name: reward.reward_name || '',
      points_held: num(points),
      discount_amount: num(args.discountAmount),
      discount_type: args.discountType,
      discount_value: num(args.discountValue),
      status: 'reserved',
      // The customer must approve this redemption with their PIN before it can
      // be committed (see claimReservation). verifyLoyaltyPin flips this to
      // 'approved' once the customer enters the correct PIN (on the POS
      // customer-display, or in their own app).
      pin_confirm_status: 'awaiting',
      expires_at: new Date(Date.now() + ttl).toISOString(),
      idempotency_key: idempotencyKey || '',
      // Frozen proof of what the reward was priced against, so the commit can
      // re-check the minimum-order rule without trusting anything new.
      order_subtotal: num(args.orderSubtotal),
      // The grant (if any), also frozen: the item price the free line is worth
      // and the fee that will be waived, both server-computed.
      grant_type: args.grant?.type || '',
      free_item_id: args.grant?.type === 'free_item' ? args.grant.menu_item_id || '' : '',
      free_item_value: args.grant?.type === 'free_item' ? num(args.grant.value) : 0,
      delivery_fee_saved: args.grant?.type === 'free_delivery' ? num(args.grant.value) : 0,
    });
  } catch (err) {
    // No reservation row means nothing backs the hold — give the points back
    // rather than leave them held by a record that does not exist.
    await freeHold(base44, wallet.id, points);
    throw err;
  }
  // The spendable balance AFTER this hold — what the checkout may still offer.
  return { ok: true, reservation, replayed: false, available: hold.available };
}

/**
 * Claim a reservation for the order about to be placed: ONE guarded transition
 * reserved → committing. The caller that wins owns the commit; everyone else
 * gets a 409, so a reservation can never pay for two orders.
 */
export async function claimReservation(
  base44: any,
  args: { reservation_id: string; vendor_id: string; customer_user_id?: string }
): Promise<{ ok: true; reservation: any } | { ok: false; status: number; error: string }> {
  const { reservation_id, vendor_id, customer_user_id } = args;
  const row = list(
    await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: reservation_id })
  )[0];
  // A hold is stored under the store's POOL (group or its own vendor id), so the
  // caller's vendor id is resolved the same way before comparing. Standalone
  // vendors resolve to their own id — identical to before.
  const pool = await scopeIdForVendor(base44, vendor_id);
  if (!row || row.vendor_id !== pool) {
    return { ok: false, status: 404, error: 'No reward reservation was found. Please re-apply the reward and try again.' };
  }
  if (customer_user_id && row.customer_user_id && row.customer_user_id !== customer_user_id) {
    return { ok: false, status: 403, error: 'This reward does not belong to your account.' };
  }
  if (row.status !== 'reserved') {
    return { ok: false, status: 409, error: 'This reward has already been used. Please re-apply it or choose another.' };
  }
  if (row.expires_at && String(row.expires_at) <= nowIso()) {
    const lapse: any = await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
      { id: row.id, status: 'reserved' },
      { $set: { status: 'expired', released_at: nowIso(), release_reason: 'timeout' } }
    );
    if (num(lapse?.updated) === 1) await freeHold(base44, row.wallet_id, row.points_held);
    return { ok: false, status: 409, error: 'This reward reservation expired. Please re-apply the reward.' };
  }

  // PIN REDEMPTION GATE: the hold can be spent only after the customer has
  // approved it with their PIN (verifyLoyaltyPin flips pin_confirm_status to
  // 'approved'). Both the POS and the online/app commit claim through here, so
  // this one check protects every path. Anything other than 'approved' —
  // awaiting, or a field never stamped — blocks.
  if (row.pin_confirm_status !== 'approved') {
    return {
      ok: false,
      status: 428,
      error: 'Waiting for the customer to approve this redemption with their PIN.',
    };
  }

  const claim: any = await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
    { id: row.id, status: 'reserved' },
    { $set: { status: 'committing', claimed_at: nowIso() } }
  );
  if (num(claim?.updated) !== 1) {
    return { ok: false, status: 409, error: 'This reward has already been used. Please re-apply it or choose another.' };
  }
  return { ok: true, reservation: { ...row, status: 'committing' } };
}

/** Put a claimed reservation back when the order it was claimed for failed. */
export async function revertClaim(base44: any, reservation: any): Promise<void> {
  if (!reservation?.id) return;
  await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
    { id: reservation.id, status: 'committing' },
    { $set: { status: 'reserved', claimed_at: null } }
  ).catch(() => null);
}

/**
 * THE DEDUCTION. Called by createOrder once the order row exists: moves the held
 * points into points_redeemed in ONE guarded $inc, writes the redeemed
 * LoyaltyTransaction with the order_id, and marks the reservation committed.
 */
export async function commitReservation(
  base44: any,
  args: { reservation: any; order_id: string; server_subtotal?: number }
): Promise<{ ok: true; balance_after: number; transaction: any } | { ok: false; error: string }> {
  const { reservation, order_id } = args;
  const points = num(reservation.points_held);

  // ── THE REWARD'S OWN RULES, RE-CHECKED AT THE MOMENT OF DEDUCTION ───────
  // A hold can sit for 15 minutes: the vendor may have edited the reward, let
  // it expire, or other orders may have used it up. Every rule is applied
  // again against the STORED reward and the wallet's CURRENT tier — the client
  // is not consulted.
  const rewardRow = list(
    await base44.asServiceRole.entities.LoyaltyReward.filter({ id: reservation.reward_id })
  )[0];
  const walletNow = await readWallet(base44, reservation.wallet_id);
  const programs = list(
    await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: reservation.vendor_id })
  );
  const rule = checkRewardEligibility({
    reward: rewardRow,
    // The subtotal frozen at apply, unless the caller prices this order higher.
    serverSubtotal: num(args.server_subtotal) || num(reservation.order_subtotal),
    customerTier: walletNow?.current_tier,
    ladder: tierLadderFrom(programs[0]),
    // Grant rewards: the values the apply froze, so free_item / free_delivery
    // are re-checked at deduction exactly like a discount is.
    freeItemPrice: num(reservation.free_item_value),
    deliveryFee: num(reservation.delivery_fee_saved),
  });
  if (!rule.ok) {
    await revertClaim(base44, reservation);
    return { ok: false, error: rule.error };
  }

  // usage_limit made real: ONE guarded $inc, so the counter can never pass the
  // cap even when several checkouts commit the last redemption at once.
  const cap = rewardRow?.usage_limit == null ? null : Number(rewardRow.usage_limit);
  const usageQuery: any = { id: reservation.reward_id };
  if (cap != null) {
    usageQuery.$or = [{ usage_count: { $lt: cap } }, { usage_count: { $exists: false } }];
  }
  const usage: any = await base44.asServiceRole.entities.LoyaltyReward.updateMany(
    usageQuery,
    { $inc: { usage_count: 1 } }
  );
  if (num(usage?.updated) !== 1) {
    await revertClaim(base44, reservation);
    return { ok: false, error: 'This reward has reached its redemption limit.' };
  }
  const giveUsageBack = async () => {
    await base44.asServiceRole.entities.LoyaltyReward.updateMany(
      { id: reservation.reward_id },
      { $inc: { usage_count: -1 } }
    ).catch(() => null);
  };

  if (points > 0) {
    const dec: any = await base44.asServiceRole.entities.CustomerLoyalty.updateMany(
      { id: reservation.wallet_id, total_points: { $gte: points }, reserved_points: { $gte: points } },
      { $inc: { total_points: -points, points_redeemed: points, reserved_points: -points } }
    );
    if (num(dec?.updated) !== 1) {
      // Nothing was deducted. Hand the reservation (and the usage slot) back so
      // the customer's points are not stuck in limbo by a commit that could not run.
      await giveUsageBack();
      await revertClaim(base44, reservation);
      return { ok: false, error: 'Your points could not be redeemed on this order.' };
    }
  }

  const wallet = await readWallet(base44, reservation.wallet_id);
  const balanceAfter = num(wallet?.total_points);

  let transaction: any;
  try {
    transaction = await base44.asServiceRole.entities.LoyaltyTransaction.create({
      vendor_id: reservation.vendor_id,
      customer_phone: reservation.customer_phone,
      transaction_type: 'redeemed',
      points_change: -points,
      reward_id: reservation.reward_id,
      order_id,
      idempotency_key: reservation.idempotency_key || '',
      description: `Redeemed ${points} points for "${reservation.reward_name || 'reward'}"`,
      balance_after: balanceAfter,
    });
  } catch (err) {
    // No ledger row means no proof of the redemption — give the points back and
    // let the reservation be used (or released) again.
    if (points > 0) {
      await base44.asServiceRole.entities.CustomerLoyalty.updateMany(
        { id: reservation.wallet_id },
        { $inc: { total_points: points, points_redeemed: -points, reserved_points: points } }
      ).catch(() => null);
    }
    await giveUsageBack();
    await revertClaim(base44, reservation);
    throw err;
  }

  // The deduction is a balance change: re-derive the tier from the balance it
  // left behind, so spending points can move a member down a rung.
  await recomputeWalletTier(base44, {
    wallet_id: reservation.wallet_id,
    program: programs[0] || null,
  }).catch(() => null);

  await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
    { id: reservation.id, status: 'committing' },
    { $set: { status: 'committed', order_id, committed_at: nowIso() } }
  );

  return { ok: true, balance_after: balanceAfter, transaction };
}

/**
 * Free a hold with NO deduction — the × chip, a closed checkout, or a lapsed
 * hold. Guarded on status reserved, so a committed reservation (points already
 * spent) is never given back, and releasing twice is a no-op.
 */
export async function releaseReservation(
  base44: any,
  args: { reservation_id: string; reason?: string }
): Promise<{ ok: true; released: boolean; status: string | null }> {
  const { reservation_id, reason } = args;
  const row = list(
    await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: reservation_id })
  )[0];
  if (!row) return { ok: true, released: false, status: null };

  const rel: any = await base44.asServiceRole.entities.LoyaltyReservation.updateMany(
    { id: row.id, status: 'reserved' },
    { $set: { status: 'released', released_at: nowIso(), release_reason: reason || 'customer_removed' } }
  );
  if (num(rel?.updated) !== 1) {
    // Already committed, released or expired: no points to give back.
    return { ok: true, released: false, status: row.status || null };
  }
  await freeHold(base44, row.wallet_id, row.points_held);
  return { ok: true, released: true, status: 'released' };
}