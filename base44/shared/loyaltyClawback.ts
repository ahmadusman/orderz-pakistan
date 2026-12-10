// Loyalty clawback — the exact mirror of loyaltyEngine.ts, run when an order
// that moved points is CANCELLED or REFUNDED.
//
// It reverses what that order moved, and only that:
//   - the order's 'earned' rows come back off the wallet (total_points AND
//     lifetime_points), because the sale they paid for was undone;
//   - the order's 'redeemed' rows are given back (total_points and
//     points_redeemed), because the customer never received what they spent
//     those points on.
// The welcome bonus is deliberately NOT touched: it belongs to the WALLET, not
// to one order, and cancelling an order must not strip it (its 'bonus' row
// carries the order_id of the first order, which is exactly why the reversal
// reads 'earned' rows only).
//
// Every balance move is one atomic, guarded $inc — never a read-then-write —
// and floors at zero, so a customer who already spent the points can never end
// up with a negative balance.
//
// Idempotent TWO ways, because a cancel and a refund webhook can both fire for
// one order:
//   1. LEDGER — an 'adjusted' row for this order_id means it is already
//      reversed; return without touching anything.
//   2. WALLET CLAIM — CustomerLoyalty.reversed_order_ids is appended with ONE
//      guarded updateMany ($ne → $push). Two concurrent callers that both read
//      "not reversed" cannot both win: only the push that lands moves money.
// The claim is released if the write below throws, so a retry starts clean and
// no balance is ever left moved without the ledger row that proves it.
//
// Best-effort by design: every caller wraps it in try/catch, so a loyalty
// failure can never block a cancellation or a refund.

import { recomputeWalletTier } from './loyaltyTiers.ts';

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

// One guarded balance move. A positive delta is a plain increment. A negative
// delta is a DECREMENT that may never take the balance below zero: the guard
// ($gte) and the $inc are a single operation, and a wallet holding less than
// asked gives back exactly what it holds.
async function applyDelta(Wallet: any, id: string, field: string, delta: number): Promise<number> {
  if (!delta) return 0;
  if (delta > 0) {
    const inc: any = await Wallet.updateMany({ id }, { $inc: { [field]: delta } });
    return Number(inc?.updated) === 1 ? delta : 0;
  }
  const want = -delta;
  const full: any = await Wallet.updateMany(
    { id, [field]: { $gte: want } },
    { $inc: { [field]: -want } }
  );
  if (Number(full?.updated) === 1) return delta;

  const held = Math.max(0, Number((rowsOf(await Wallet.filter({ id }))[0] || {})[field]) || 0);
  if (held <= 0) return 0;
  const part: any = await Wallet.updateMany(
    { id, [field]: { $gte: held } },
    { $inc: { [field]: -held } }
  );
  return Number(part?.updated) === 1 ? -held : 0;
}

export async function clawbackOrderPoints(
  base44: any,
  opts: { order_id: string; order_number?: string; reason?: string }
): Promise<{ reversed: number; restored: number; balance: number } | null> {
  const order_id = opts?.order_id;
  if (!order_id) return null;

  const Order = base44.asServiceRole.entities.Order;
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  const order = rowsOf(await Order.filter({ id: order_id }))[0] || null;

  // What this order actually moved.
  const rows = rowsOf(await Ledger.filter({ order_id }));
  const sum = (type: string) => rows
    .filter((r: any) => r.transaction_type === type)
    .reduce((s: number, r: any) => s + Math.abs(Number(r.points_change) || 0), 0);
  const earned = sum('earned');
  const redeemed = sum('redeemed');
  if (earned <= 0 && redeemed <= 0) return null; // nothing was credited or spent

  // 1. Already reversed (a re-fired cancel, or a refund after a cancel).
  if (rows.some((r: any) => r.transaction_type === 'adjusted')) return null;

  const vendor_id = order?.vendor_id || rows[0]?.vendor_id;
  const customer_phone = order?.customer_phone || rows[0]?.customer_phone;
  if (!vendor_id || !customer_phone) return null;
  const wallet = rowsOf(await Wallet.filter({ vendor_id, customer_phone }))[0] || null;
  if (!wallet) return null;

  // 2. Claim the reversal with ONE conditional write, so concurrent callers
  // cannot both move the balance.
  const claim: any = await Wallet.updateMany(
    { id: wallet.id, reversed_order_ids: { $ne: order_id } },
    { $push: { reversed_order_ids: order_id } }
  );
  if (Number(claim?.updated) !== 1) return null;
  const releaseClaim = () =>
    Wallet.updateMany({ id: wallet.id }, { $pull: { reversed_order_ids: order_id } }).catch(() => {});

  // 3. Move the balance: spendable points first (the redeemed ones return, the
  // earned ones leave), then the two counters that can only fall.
  const totalDelta = redeemed - earned;
  let applied = 0;
  let lifetimeApplied = 0;
  let redeemedApplied = 0;
  try {
    applied = await applyDelta(Wallet, wallet.id, 'total_points', totalDelta);
    lifetimeApplied = await applyDelta(Wallet, wallet.id, 'lifetime_points', -earned);
    redeemedApplied = await applyDelta(Wallet, wallet.id, 'points_redeemed', -redeemed);

    const balance = Number((rowsOf(await Wallet.filter({ id: wallet.id }))[0] || {}).total_points) || 0;
    const orderNumber = opts.order_number || order?.order_number || order_id;
    const what = [
      earned > 0 ? `reversed ${earned} earned points` : '',
      redeemed > 0 ? `restored ${redeemed} redeemed points` : '',
    ].filter(Boolean).join(' and ');

    // The audit row: points_change is the real net move of the spendable
    // balance, balance_after the balance it left behind.
    await Ledger.create({
      vendor_id,
      customer_phone,
      transaction_type: 'adjusted',
      points_change: applied,
      order_id,
      description: `Order ${orderNumber} ${opts.reason || 'cancelled or refunded'} — ${what}`,
      balance_after: balance,
    });

    // The reversal moved the balance: re-derive the tier from what is left.
    await recomputeWalletTier(base44, { wallet_id: wallet.id }).catch(() => null);

    return { reversed: earned, restored: redeemed, balance };
  } catch (error) {
    // No ledger row means no proof: put the balance back and release the claim.
    if (applied) await applyDelta(Wallet, wallet.id, 'total_points', -applied).catch(() => {});
    if (lifetimeApplied) await applyDelta(Wallet, wallet.id, 'lifetime_points', -lifetimeApplied).catch(() => {});
    if (redeemedApplied) await applyDelta(Wallet, wallet.id, 'points_redeemed', -redeemedApplied).catch(() => {});
    await releaseClaim();
    throw error;
  }
}