// SINGLE-WALLET INVARIANT — at most ONE CustomerLoyalty row per (vendor_id, person).
//
// A person is identified by EITHER their platform user id OR their normalized
// phone. Two rows for the same person are duplicates, whatever created them:
// creditOrderPoints used to key on the raw phone string while
// getCustomerLoyaltyView keyed on the user id, so the same human could earn two
// wallets (and, worse, two welcome bonuses).
//
// Every path that reads or writes a balance goes through resolveWallet(), which
//   1. finds EVERY row belonging to that person (user id OR normalized phone),
//   2. if there is more than one, merges them (summing the balances, keeping the
//      earliest row, retargeting the ledger), and
//   3. returns the single surviving wallet.
// A duplicate therefore cannot be read from or written to: the moment a path
// touches the person, the rows collapse.
//
// The merge is atomic per duplicate — ONE guarded updateMany flips
// merged_into, and only the caller that wins that write moves that row's
// balance — so two concurrent merges (a card open racing an order) sum each
// duplicate exactly once. It is idempotent for the same reason: a duplicate
// already claimed (or already gone) contributes nothing.

import { recomputeWalletTier } from './loyaltyTiers.ts';

export function normalizeWalletPhone(p: any): string {
  return String(p == null ? '' : p).replace(/[^0-9]/g, '');
}

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function num(v: any): number {
  return Number(v) || 0;
}

// Earliest created_date wins; ties fall back to the lowest id, so every caller
// (and every concurrent merge) agrees on the SAME survivor.
function bySurvivorOrder(a: any, b: any): number {
  const at = String(a?.created_date || '');
  const bt = String(b?.created_date || '');
  if (at !== bt) return at < bt ? -1 : 1;
  return String(a?.id || '') < String(b?.id || '') ? -1 : 1;
}

// Every wallet belonging to one person in one store. Candidates come from two
// indexed lookups (user id, normalized phone) plus an exact-phone lookup for
// rows written before phone_normalized existed; the re-check below is what
// makes "never mix two people" true even if a stored phone_normalized is stale.
export async function findPersonWallets(
  base44: any,
  opts: { vendor_id: string; phone?: string; user_id?: string }
): Promise<any[]> {
  const vendor_id = opts?.vendor_id;
  if (!vendor_id) return [];
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;

  const phone = String(opts?.phone || '').trim();
  const norm = normalizeWalletPhone(phone);
  const user_id = String(opts?.user_id || '').trim();

  const queries: Promise<any>[] = [];
  if (user_id) queries.push(Wallet.filter({ vendor_id, customer_user_id: user_id }));
  if (norm) queries.push(Wallet.filter({ vendor_id, phone_normalized: norm }));
  if (phone) queries.push(Wallet.filter({ vendor_id, customer_phone: phone }));
  if (!queries.length) return [];

  const results = await Promise.all(queries);
  const found = new Map<string, any>();
  for (const res of results) {
    for (const row of rowsOf(res)) {
      if (!row?.id || row.merged_into) continue; // claimed by an in-flight merge
      const rowNorm = normalizeWalletPhone(row.customer_phone);
      const phoneMatch = !!norm && !!rowNorm && norm === rowNorm;
      const userMatch = !!user_id && row.customer_user_id === user_id;
      if (!phoneMatch && !userMatch) continue;
      found.set(row.id, row);
    }
  }
  return [...found.values()].sort(bySurvivorOrder);
}

// Fold 2+ rows for one person into the earliest of them.
export async function mergeWallets(
  base44: any,
  wallets: any[],
  opts: { reason?: string } = {}
): Promise<{ survivor_id: string | null; merged: number; removed_ids: string[]; balance: number }> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  const rows = (Array.isArray(wallets) ? wallets : []).filter((r: any) => r && r.id);
  if (rows.length < 2) {
    return { survivor_id: rows[0]?.id || null, merged: 0, removed_ids: [], balance: num(rows[0]?.total_points) };
  }

  const sorted = [...rows].sort(bySurvivorOrder);
  const survivor = sorted[0];
  const vendor_id = survivor.vendor_id;

  // The phone the merged wallet keeps: the survivor's own, else the first
  // duplicate that has one. Every retargeted ledger row lands on it, so a card
  // that looks up by phone still finds the whole history.
  const keptPhone = String(
    sorted.find((r: any) => String(r.customer_phone || '').trim())?.customer_phone || ''
  ).trim();
  const keptNorm = normalizeWalletPhone(keptPhone);

  const state: any = { ...survivor };
  const removed_ids: string[] = [];
  let points = 0, lifetime = 0, redeemed = 0, orders = 0, spent = 0;

  for (const dup of sorted.slice(1)) {
    // ONE guarded write per duplicate: the caller that flips merged_into owns
    // that row's balance. Concurrent merges therefore split the duplicates
    // between them and each balance is summed exactly once.
    const claim: any = await Wallet.updateMany(
      {
        id: dup.id,
        // "Not claimed yet". A declared field is stored as null (not missing),
        // so $exists:false alone never matches a real row — hence both forms.
        $or: [{ merged_into: { $exists: false } }, { merged_into: null }],
      },
      { $set: { merged_into: survivor.id } }
    );
    if (Number(claim?.updated) !== 1) continue;

    const moved = {
      total_points: num(dup.total_points),
      lifetime_points: num(dup.lifetime_points),
      points_redeemed: num(dup.points_redeemed),
      // Holds move with the points they hold: dropping them would free another
      // checkout's reservation and let the same points be spent twice.
      reserved_points: num(dup.reserved_points),
      total_orders: num(dup.total_orders),
      total_spent: num(dup.total_spent),
    };
    await Wallet.updateMany({ id: survivor.id }, { $inc: moved });
    points += moved.total_points;
    lifetime += moved.lifetime_points;
    redeemed += moved.points_redeemed;
    orders += moved.total_orders;
    spent += moved.total_spent;

    // Identity: keep what the survivor already has, take from the duplicate
    // only what it is missing.
    const patch: any = {};
    if (!state.customer_user_id && dup.customer_user_id) patch.customer_user_id = dup.customer_user_id;
    if (!state.member_code && dup.member_code) patch.member_code = dup.member_code;
    if (!state.customer_name && dup.customer_name) patch.customer_name = dup.customer_name;
    if (!state.customer_email && dup.customer_email) patch.customer_email = dup.customer_email;
    if (dup.welcome_bonus_granted) patch.welcome_bonus_granted = true;
    // Bonus identity travels with the person too: a merged wallet keeps their
    // birthday, their referral code and any referral still waiting to be paid,
    // and is never credited a second birthday bonus for a year it already had.
    if (!state.birthday && dup.birthday) patch.birthday = dup.birthday;
    if (!state.referral_code && dup.referral_code) patch.referral_code = dup.referral_code;
    if (!state.pending_referral_code && !state.referred_by) {
      if (dup.referred_by) patch.referred_by = dup.referred_by;
      else if (dup.pending_referral_code) patch.pending_referral_code = dup.pending_referral_code;
    }
    if (dup.referral_bonus_paid === true) patch.referral_bonus_paid = true;
    if (num(dup.birthday_bonus_year) > num(state.birthday_bonus_year)) {
      patch.birthday_bonus_year = num(dup.birthday_bonus_year);
    }
    if (dup.last_order_date && (!state.last_order_date || String(dup.last_order_date) > String(state.last_order_date))) {
      patch.last_order_date = dup.last_order_date;
    }
    if (keptPhone && state.customer_phone !== keptPhone) patch.customer_phone = keptPhone;
    if (keptNorm && state.phone_normalized !== keptNorm) patch.phone_normalized = keptNorm;
    if (Object.keys(patch).length) {
      await Wallet.updateMany({ id: survivor.id }, { $set: patch });
      Object.assign(state, patch);
    }

    // Reversals already claimed by either wallet stay claimed by the merged
    // one, so a later cancel/refund still cannot reverse the same order twice.
    for (const order_id of (Array.isArray(dup.reversed_order_ids) ? dup.reversed_order_ids : [])) {
      await Wallet.updateMany({ id: survivor.id }, { $addToSet: { reversed_order_ids: order_id } });
    }

    // History follows the person: every ledger row written under the
    // duplicate's phone now belongs to the surviving wallet's phone.
    const dupPhone = String(dup.customer_phone || '').trim();
    if (dupPhone && keptPhone && dupPhone !== keptPhone) {
      await Ledger.updateMany(
        { vendor_id, customer_phone: dupPhone },
        { $set: { customer_phone: keptPhone } }
      );
    }

    await Wallet.delete(dup.id);
    removed_ids.push(dup.id);
  }

  if (!removed_ids.length) {
    const unchanged = rowsOf(await Wallet.filter({ id: survivor.id }))[0] || state;
    return { survivor_id: survivor.id, merged: 0, removed_ids: [], balance: num(unchanged.total_points) };
  }

  const fresh = rowsOf(await Wallet.filter({ id: survivor.id }))[0] || state;
  const balance = num(fresh.total_points);

  // The audit row: the ledger now says why two histories became one. It carries
  // no order_id, so clawback (which reads by order) never mistakes it for an
  // order's movement.
  await Ledger.create({
    vendor_id,
    customer_phone: String(fresh.customer_phone || keptPhone || ''),
    transaction_type: 'adjusted',
    points_change: 0,
    description:
      `Merged ${removed_ids.length} duplicate loyalty wallet(s) into ${survivor.id} ` +
      `(${opts?.reason || 'duplicate wallet'}) — summed ${points} points, ${lifetime} lifetime, ` +
      `${redeemed} redeemed, ${orders} orders`,
    balance_after: balance,
  });

  // The merged balance is a new balance: the surviving wallet's tier is
  // re-derived from it rather than inherited from whichever row survived.
  await recomputeWalletTier(base44, { wallet: { ...fresh, total_points: balance } }).catch(() => null);

  return { survivor_id: survivor.id, merged: removed_ids.length, removed_ids, balance };
}

// The single entry point every loyalty path uses: find the person's wallet(s),
// collapse duplicates, return the one that survived.
export async function resolveWallet(
  base44: any,
  opts: { vendor_id: string; phone?: string; user_id?: string; reason?: string }
): Promise<{ wallet: any | null; merged: number }> {
  const candidates = await findPersonWallets(base44, opts);
  if (!candidates.length) return { wallet: null, merged: 0 };
  if (candidates.length === 1) return { wallet: candidates[0], merged: 0 };

  const merged = await mergeWallets(base44, candidates, { reason: opts?.reason });
  const fresh = rowsOf(await base44.asServiceRole.entities.CustomerLoyalty.filter({ id: merged.survivor_id }))[0] || null;
  return { wallet: fresh, merged: merged.merged };
}