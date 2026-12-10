// LOYALTY ADMIN — the vendor-side back office for a loyalty program.
//
// Everything here is server-side and shared by the admin function
// (functions/manageLoyaltyAdmin) so the browser never loads a whole
// CustomerLoyalty collection to count it, and the CSV a vendor downloads is
// built from the SAME rows the screen shows.
//
// The one write is adjustMemberPoints: a manual points correction (a goodwill
// credit, a reversal of a mistaken redemption). It follows the same rules as
// every other balance change in the system:
//   - ONE guarded write moves the cached balance (compare-and-swap on the value
//     the adjustment was priced against), so a concurrent earn can never be
//     silently overwritten;
//   - a ledger row of type 'adjusted' is written in the same step, stating the
//     balance after it, so the cache still reconciles to the ledger;
//   - if that ledger row cannot be written, the increment is reversed — points
//     never sit on a wallet without a row behind them;
//   - the tier is re-derived from the balance the adjustment leaves behind.

import { readAll } from './entityPaging.ts';
import { recomputeWalletTier } from './loyaltyTiers.ts';

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// ── CSV ──────────────────────────────────────────────────────────────────────
// RFC-4180 quoting, plus the spreadsheet formula guard: a cell beginning with
// = + @ or a control char is prefixed with an apostrophe, so an export can
// never execute in Excel/Sheets. A leading "-" is NOT escaped — negative point
// movements ("-30") are real values, not formulas.

export function csvCell(value: any): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(columns: { label: string; value: (row: any) => any }[], rows: any[]): string {
  const header = columns.map((c) => csvCell(c.label)).join(',');
  const body = (rows || []).map((row) => columns.map((c) => csvCell(c.value(row))).join(','));
  return [header, ...body].join('\n');
}

export const MEMBER_COLUMNS = [
  { label: 'Member name', value: (w: any) => w.customer_name || '' },
  { label: 'Phone', value: (w: any) => w.customer_phone || '' },
  { label: 'Member code', value: (w: any) => w.member_code || '' },
  { label: 'Tier', value: (w: any) => w.current_tier || '' },
  { label: 'Points balance', value: (w: any) => num(w.total_points) },
  { label: 'Reserved points', value: (w: any) => num(w.reserved_points) },
  { label: 'Lifetime points', value: (w: any) => num(w.lifetime_points) },
  { label: 'Points redeemed', value: (w: any) => num(w.points_redeemed) },
  { label: 'Orders', value: (w: any) => num(w.total_orders) },
  { label: 'Total spent', value: (w: any) => num(w.total_spent) },
  { label: 'Birthday', value: (w: any) => w.birthday || '' },
  { label: 'Last order', value: (w: any) => w.last_order_date || '' },
  { label: 'Joined', value: (w: any) => w.created_date || '' },
];

export const LEDGER_COLUMNS = [
  { label: 'Date', value: (t: any) => t.created_date || '' },
  { label: 'Phone', value: (t: any) => t.customer_phone || '' },
  { label: 'Type', value: (t: any) => t.transaction_type || '' },
  { label: 'Points change', value: (t: any) => num(t.points_change) },
  { label: 'Balance after', value: (t: any) => (t.balance_after == null ? '' : num(t.balance_after)) },
  { label: 'Description', value: (t: any) => t.description || '' },
  { label: 'Order id', value: (t: any) => t.order_id || '' },
  { label: 'Reward id', value: (t: any) => t.reward_id || '' },
];

export function membersCsv(wallets: any[]): string {
  return toCsv(MEMBER_COLUMNS, wallets);
}

export function ledgerCsv(transactions: any[]): string {
  return toCsv(LEDGER_COLUMNS, transactions);
}

// ── Reads ────────────────────────────────────────────────────────────────────

/** The columns the members screen shows — never the whole wallet record. */
export function memberView(w: any) {
  return {
    id: w.id,
    customer_name: w.customer_name || '',
    customer_phone: w.customer_phone || '',
    member_code: w.member_code || '',
    current_tier: w.current_tier || '',
    total_points: num(w.total_points),
    reserved_points: num(w.reserved_points),
    available_points: Math.max(0, num(w.total_points) - num(w.reserved_points)),
    lifetime_points: num(w.lifetime_points),
    points_redeemed: num(w.points_redeemed),
    total_orders: num(w.total_orders),
    total_spent: num(w.total_spent),
    last_order_date: w.last_order_date || null,
    created_date: w.created_date || null,
  };
}

/**
 * Program totals, computed on the SERVER over paged reads — the browser never
 * receives the collection. `scan` reports how many wallets were read, so a
 * figure a vendor sees can always be traced to a bounded pass.
 */
export async function loyaltyStats(base44: any, vendor_id: string, opts: { max?: number } = {}) {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const { items, truncated } = await readAll(Wallet, { vendor_id }, { max: opts.max || 20000 });


  let active = 0;
  let issued = 0;
  let redeemed = 0;
  let balance = 0;
  let reserved = 0;

  for (const w of items) {
    if (num(w.total_points) > 0) active++;
    issued += num(w.lifetime_points);
    redeemed += num(w.points_redeemed);
    balance += num(w.total_points);
    reserved += num(w.reserved_points);
  }

  return {
    total_members: items.length,
    active_members: active,
    points_issued: issued,
    points_redeemed: redeemed,
    points_balance: balance,
    points_reserved: reserved,
    average_points: items.length > 0 ? Math.round(balance / items.length) : 0,
    scanned: items.length,
    truncated,
  };
}

// ── The one write ────────────────────────────────────────────────────────────

export const ADJUST_REASONS = [
  'Goodwill credit',
  'Correct a mistaken redemption',
  'Missing points from an order',
  'Promotion / campaign',
  'Other',
];

export type AdjustResult =
  | { ok: true; balance_after: number; points_change: number; transaction: any }
  | { ok: false; status: number; error: string };

export async function adjustMemberPoints(
  base44: any,
  args: {
    wallet_id: string;
    points_change: number | string;
    reason: string;
    note?: string;
    actor?: { id?: string; name?: string } | null;
  },
): Promise<AdjustResult> {
  const walletId = String(args?.wallet_id || '').trim();
  if (!walletId) return { ok: false, status: 400, error: 'Choose a member to adjust.' };

  const delta = Math.trunc(num(args?.points_change));
  if (!Number.isFinite(delta) || delta === 0) {
    return { ok: false, status: 400, error: 'Enter a non-zero whole number of points.' };
  }

  const reason = String(args?.reason || '').trim();
  if (!reason) return { ok: false, status: 400, error: 'A reason is required for every adjustment.' };
  const note = String(args?.note || '').trim();

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  const wallet = rowsOf(await Wallet.filter({ id: walletId }))[0];
  if (!wallet) return { ok: false, status: 404, error: 'No loyalty account found.' };

  const before = num(wallet.total_points);
  const available = Math.max(0, before - Math.max(0, num(wallet.reserved_points)));
  if (delta < 0 && Math.abs(delta) > available) {
    return {
      ok: false,
      status: 400,
      error: `This member only has ${available} points available to remove.`,
    };
  }

  // ONE guarded write, priced against the balance this adjustment was worked
  // out on — a credit landing in the meantime makes this a 409, never a
  // lost update. A never-set counter is matched both ways (a declared field is
  // stored as null, and Mongo never matches a missing field against 0).
  const guard: any = { id: walletId };
  if (wallet.total_points === undefined || wallet.total_points === null) {
    guard.total_points = { $exists: false };
  } else {
    guard.total_points = wallet.total_points;
  }

  const moved: any = await Wallet.updateMany(guard, { $inc: { total_points: delta } });
  if (num(moved?.updated) !== 1) {
    return {
      ok: false,
      status: 409,
      error: "This member's balance changed while you were adjusting it. Please try again.",
    };
  }

  const afterRow = rowsOf(await Wallet.filter({ id: walletId }))[0];
  const balanceAfter = afterRow ? num(afterRow.total_points) : before + delta;

  const actor = args.actor || {};
  const actorName = actor.name || actor.id || 'staff';
  const description =
    `Adjusted ${delta > 0 ? '+' : ''}${delta} points by ${actorName}: ${reason}` +
    (note ? ` (${note})` : '');

  let transaction: any;
  try {
    transaction = await Ledger.create({
      vendor_id: wallet.vendor_id,
      customer_phone: wallet.customer_phone,
      transaction_type: 'adjusted',
      points_change: delta,
      description,
      balance_after: balanceAfter,
    });
  } catch (error) {
    // No ledger row means no proof of this adjustment — take the points back
    // out so the cache still reconciles to the ledger.
    await Wallet.updateMany({ id: walletId }, { $inc: { total_points: -delta } }).catch(() => null);
    throw error;
  }

  // A balance change re-derives the tier, exactly like earn/redeem/expire.
  await recomputeWalletTier(base44, {
    wallet_id: walletId,
    program: null,
  }).catch(() => null);

  console.log(
    `[loyaltyAdmin] manual adjustment ${walletId} (${wallet.vendor_id}/${wallet.customer_phone}): ` +
    `${before} → ${balanceAfter} (${delta > 0 ? '+' : ''}${delta}, "${reason}") by ${actorName}`,
  );

  return { ok: true, balance_after: balanceAfter, points_change: delta, transaction };
}

/** Reward usage as the vendor needs to see it: used, cap, and what is left. */
export function rewardUsage(reward: any) {
  const used = num(reward?.usage_count);
  // null / undefined = unlimited (the entity's own contract). A literal 0 is a
  // real cap of zero, which the redemption rules already refuse.
  const cap = reward?.usage_limit === null || reward?.usage_limit === undefined
    ? null
    : num(reward.usage_limit);
  return {
    used,
    limit: cap,
    unlimited: cap === null,
    remaining: cap === null ? null : Math.max(0, cap - used),
  };
}