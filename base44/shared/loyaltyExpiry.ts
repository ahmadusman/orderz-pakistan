// Loyalty points expiry — the ageing counterpart to loyaltyEngine (earn) and
// loyaltyClawback (reverse).
//
// POLICY — FIRST IN, FIRST OUT (FIFO). Points are spent and expire in the order
// they were earned. A wallet's balance is therefore the sum of its CREDIT rows
// (earned / bonus / a restored redemption) minus everything that has spent or
// expired them, oldest credit consumed first. What survives that walk is the
// live balance, and the OLDEST of those surviving credits are the ones that
// expire: a customer redeeming points always spends their most fragile points
// first, which is the most generous reading of the rule and the convention every
// points program uses.
//
// The whole computation is LEDGER-BASED and re-derived from scratch on every
// run, never from a stored "how much expires" figure:
//   - a credit row past the window contributes its un-consumed remainder;
//   - 'redeemed', 'adjusted' and 'expired' rows are debits, and each one
//     consumes the oldest credit still standing.
// That is what makes a re-run harmless: the 'expired' row this run writes is
// itself a debit, so the next run's walk finds those credits already consumed
// and computes ZERO more to expire. No watermark, no counter, nothing to drift.
//
// Balances only ever move by ONE guarded $inc that cannot take total_points
// below zero (the same floor-zero pattern as loyaltyClawback), so a drifted
// cache can never be pushed negative. Points held for an open checkout
// (reserved_points) are never expired — only spendable points age out.
//
// A program with points_expiry_days of 0 (or unset) NEVER expires: the vendor
// has opted out, and expiry is opt-in only.

import { recomputeWalletTier } from './loyaltyTiers.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function int(v: any): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? n : 0;
}

export type LedgerRow = {
  id?: string;
  transaction_type?: string;
  points_change?: number;
  created_date?: string;
};

// A credit still standing on the wallet after every debit has taken its share,
// oldest first. Returns the sum of those credits whose earned date is older than
// the cutoff — i.e. exactly the points FIFO says have now expired.
export function fifoExpirablePoints(rows: LedgerRow[], cutoffMs: number): number {
  const ordered = (rows || [])
    .filter((r) => r && r.points_change != null)
    .map((r, i) => {
      const at = Date.parse(String(r.created_date || ''));
      return {
        pts: int(r.points_change),
        // A row with no readable date is treated as NEVER expiring rather than
        // as infinitely old — an unknown age must never cost a customer points.
        at: Number.isFinite(at) ? at : Infinity,
        order: i,
      };
    })
    .sort((a, b) => (a.at - b.at) || (a.order - b.order));

  // Live credit buckets, oldest first.
  const buckets: { remaining: number; at: number }[] = [];

  for (const row of ordered) {
    if (row.pts > 0) {
      buckets.push({ remaining: row.pts, at: row.at });
      continue;
    }
    if (row.pts === 0) continue;
    // A debit (redeemed / adjusted / an earlier expiry) eats the oldest credits.
    let owed = -row.pts;
    while (owed > 0 && buckets.length > 0) {
      const head = buckets[0];
      const take = Math.min(head.remaining, owed);
      head.remaining -= take;
      owed -= take;
      if (head.remaining <= 0) buckets.shift();
    }
  }

  return buckets.reduce((sum, b) => sum + (b.at < cutoffMs ? b.remaining : 0), 0);
}

// One guarded decrement that can never go below zero: the $gte guard and the
// $inc are a single operation, and a wallet holding less than asked gives back
// exactly what it holds. Returns the amount actually removed.
async function decrementBalance(Wallet: any, id: string, want: number): Promise<number> {
  if (want <= 0) return 0;
  const full: any = await Wallet.updateMany(
    { id, total_points: { $gte: want } },
    { $inc: { total_points: -want } }
  );
  if (Number(full?.updated) === 1) return want;

  const held = Math.max(0, int((rowsOf(await Wallet.filter({ id }))[0] || {}).total_points));
  if (held <= 0) return 0;
  const part: any = await Wallet.updateMany(
    { id, total_points: { $gte: held } },
    { $inc: { total_points: -held } }
  );
  return Number(part?.updated) === 1 ? held : 0;
}

async function reverseBalance(Wallet: any, id: string, amount: number): Promise<void> {
  if (!amount) return;
  await Wallet.updateMany({ id }, { $inc: { total_points: amount } }).catch(() => {});
}

// Expire one wallet's aged points. Returns the points actually expired (0 when
// nothing was old enough, the program never expires, or everything left is held
// for an open checkout).
export async function expireWalletPoints(
  base44: any,
  opts: { wallet: any; days: number; now_ms?: number }
): Promise<{ expired: number; balance: number; expirable: number }> {
  const wallet = opts?.wallet;
  const days = int(opts?.days);
  const empty = { expired: 0, balance: int(wallet?.total_points), expirable: 0 };
  if (!wallet?.id || days <= 0) return empty; // 0 = never

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  const nowMs = Number(opts.now_ms) > 0 ? Number(opts.now_ms) : Date.now();
  const cutoffMs = nowMs - days * DAY_MS;
  const cutoffDay = new Date(cutoffMs).toISOString().slice(0, 10);

  const rows = rowsOf(await Ledger.filter({
    vendor_id: wallet.vendor_id,
    customer_phone: wallet.customer_phone,
  }));
  const expirable = fifoExpirablePoints(rows, cutoffMs);
  if (expirable <= 0) return { ...empty, expirable: 0 };

  // Points held for a checkout that has not been placed yet stay put: only the
  // spendable part of the balance can age out.
  const spendable = Math.max(
    0,
    int(wallet.total_points) - Math.max(0, int(wallet.reserved_points))
  );
  const want = Math.min(expirable, spendable);
  if (want <= 0) return { expired: 0, balance: int(wallet.total_points), expirable };

  const applied = await decrementBalance(Wallet, wallet.id, want);
  if (!applied) return { expired: 0, balance: int(wallet.total_points), expirable };

  try {
    const balance = int((rowsOf(await Wallet.filter({ id: wallet.id }))[0] || {}).total_points);
    await Ledger.create({
      vendor_id: wallet.vendor_id,
      customer_phone: wallet.customer_phone,
      transaction_type: 'expired',
      points_change: -applied,
      description:
        `Expired ${applied} points earned before ${cutoffDay} ` +
        `(${days}-day expiry, oldest points first)`,
      balance_after: balance,
      idempotency_key: `expire:${wallet.id}:${cutoffDay}`,
    });
    // Expiry moves the balance too: the member may have dropped a tier.
    await recomputeWalletTier(base44, { wallet_id: wallet.id }).catch(() => null);
    return { expired: applied, balance, expirable };
  } catch (error) {
    // No ledger row means no proof of the expiry: put the points back.
    await reverseBalance(Wallet, wallet.id, applied);
    throw error;
  }
}

// One page of an entity, following the SDK's cursor contract. A fake/older
// client that returns a plain array is treated as a single complete page.
async function nextPage(List: any, query: any, cursor: string | null, limit: number) {
  const res: any = await List.filter(query, cursor ? { limit, cursor } : { limit });
  if (Array.isArray(res)) return { items: res, next: null };
  const items = res?.items || [];
  const next = res?.has_more && res?.next_cursor && res.next_cursor !== cursor ? res.next_cursor : null;
  return { items, next };
}

// Sweep every vendor that has an opt-in expiry window.
//
// ONE window per vendor: where a vendor has several active programs, the first
// one that sets points_expiry_days wins, so a wallet is never aged twice by two
// different windows in the same run.
export async function expireLoyaltyPoints(
  base44: any,
  opts: { vendor_id?: string | null; now_ms?: number; max_wallets?: number } = {}
) {
  const nowMs = Number(opts.now_ms) > 0 ? Number(opts.now_ms) : Date.now();
  const maxWallets = Math.min(Math.max(int(opts.max_wallets) || 2000, 1), 10000);

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Program = base44.asServiceRole.entities.LoyaltyProgram;

  const programQuery: any = { is_active: true };
  if (opts.vendor_id) programQuery.vendor_id = opts.vendor_id;

  const programs = rowsOf(await Program.filter(programQuery));
  const windowByVendor = new Map<string, number>();
  for (const p of programs) {
    const days = int(p?.points_expiry_days);
    if (!p?.vendor_id || days <= 0) continue; // 0 = never expires
    if (!windowByVendor.has(p.vendor_id)) windowByVendor.set(p.vendor_id, days);
  }

  let wallets_scanned = 0;
  let wallets_expired = 0;
  let points_expired = 0;
  let truncated = false;
  const expired: any[] = [];

  for (const [vendor_id, days] of windowByVendor) {
    const seen = new Set<string>();
    let cursor: string | null = null;

    for (;;) {
      const page = await nextPage(Wallet, { vendor_id }, cursor, 200);
      for (const wallet of page.items) {
        if (wallets_scanned >= maxWallets) {
          truncated = true;
          break;
        }
        wallets_scanned++;
        const res = await expireWalletPoints(base44, { wallet, days, now_ms: nowMs });
        if (res.expired > 0) {
          wallets_expired++;
          points_expired += res.expired;
          expired.push({
            wallet_id: wallet.id,
            vendor_id,
            customer_phone: wallet.customer_phone,
            expired: res.expired,
            balance: res.balance,
          });
        }
      }
      if (truncated) break;
      const next = page.next;
      if (!next || seen.has(next)) break;
      seen.add(next);
      cursor = next;
    }
    if (truncated) break;
  }

  console.log(
    `[loyaltyExpiry] ${windowByVendor.size} program(s): ${wallets_scanned} wallets scanned, ` +
    `${wallets_expired} expired, ${points_expired} points removed`
  );

  return {
    programs: windowByVendor.size,
    wallets_scanned,
    wallets_expired,
    points_expired,
    truncated,
    expired: expired.slice(0, 200),
  };
}