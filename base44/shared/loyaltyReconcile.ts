// LOYALTY RECONCILIATION — comparing the points cache to its ledger.
//
// CustomerLoyalty.total_points is a CACHE that loyaltyEngine (earn),
// loyaltyReservation (redeem), loyaltyExpiry, loyaltyClawback and the admin
// adjustment keep in lockstep with the LoyaltyTransaction ledger. If any
// historical write ever moved one without the other — a credit from before the
// idempotency claims existed, a partial failure, a manual edit — the cache and
// the ledger disagree and the balance can no longer be trusted.
//
// TRUTH DIRECTION: the ledger is the record of what happened; the cached
// balance is only a projection of it. A repair therefore sets total_points to
// the signed sum of that wallet's points_change rows — never the other way round.
//
// PAGED: both collections are read page by page, so neither is ever pulled into
// one request or into a browser.
//
// READ-ONLY UNLESS OPTED IN: mode 'report' (the default) writes nothing.
// mode 'repair' is the explicit opt-in. Every repaired wallet is logged with its
// before/after, and each write is GUARDED on the exact cached value the audit
// compared — a balance that moved while the scan ran (a live credit) is skipped
// and reported, never silently overwritten.
//
// Called by TWO call sites, both authorised there, never here:
//   - functions/loyaltyReconciliation  → platform admin, any vendor or all
//   - functions/manageLoyaltyAdmin     → a vendor's own store (or an admin)

import { readPage } from './entityPaging.ts';

const PAGE = 200;
const MAX_REPAIRS = 500;

function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Signed sum of the ledger per wallet: vendor_id + customer_phone is the wallet
// key, and points_change already carries its sign (earned/bonus positive,
// redeemed negative, adjusted either way).
async function scanLedger(Ledger: any, query: any) {
  const sums = new Map<string, number>();
  const seen = new Set<string>();
  let rows = 0;
  let unattributed = 0;
  let cursor: string | null = null;

  for (;;) {
    const page = await readPage(Ledger, query, { cursor, limit: PAGE });
    for (const t of page.items) {
      const vendor_id = t?.vendor_id;
      const phone = t?.customer_phone;
      if (!vendor_id || !phone) {
        unattributed++;
        continue;
      }
      const key = `${vendor_id}||${phone}`;
      sums.set(key, (sums.get(key) || 0) + num(t.points_change));
      rows++;
    }
    const next = page.next;
    if (!next || seen.has(next)) break;
    seen.add(next);
    cursor = next;
  }

  return { sums, rows, unattributed };
}

export type ReconcileArgs = {
  vendor_id?: string | null;
  limit?: number;
  mode?: 'report' | 'repair';
  actor?: { id?: string; name?: string } | null;
  max_repairs?: number;
};

export async function reconcileLoyalty(base44: any, args: ReconcileArgs = {}) {
  const mode: 'report' | 'repair' = args.mode === 'repair' ? 'repair' : 'report';
  const vendor_id = typeof args.vendor_id === 'string' && args.vendor_id ? args.vendor_id : null;
  const limit = Math.min(Math.max(Number(args.limit) || 200, 1), 500);
  const maxRepairs = Math.min(Math.max(Number(args.max_repairs) || MAX_REPAIRS, 1), MAX_REPAIRS);
  const query = vendor_id ? { vendor_id } : {};
  const actor = args.actor || {};
  const actorLabel = actor.name ? `${actor.name} (${actor.id || 'unknown'})` : actor.id || 'unknown';

  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const Ledger = base44.asServiceRole.entities.LoyaltyTransaction;

  // 1. Every wallet's ledger truth, built once in pages.
  const ledger = await scanLedger(Ledger, query);

  // 2. Walk the wallets in pages and compare each cache to its ledger sum.
  const drifted: any[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  let wallets = 0;
  let consistent = 0;
  let totalAbsDelta = 0;

  for (;;) {
    const page = await readPage(Wallet, query, { cursor, limit: PAGE });
    for (const w of page.items) {
      wallets++;
      const ledgerSum = round2(ledger.sums.get(`${w.vendor_id}||${w.customer_phone}`) || 0);
      const cached = round2(num(w.total_points));
      const delta = round2(cached - ledgerSum);
      if (delta === 0) {
        consistent++;
        continue;
      }
      totalAbsDelta = round2(totalAbsDelta + Math.abs(delta));
      drifted.push({ wallet: w, cached, ledgerSum, delta });
    }
    const next = page.next;
    if (!next || seen.has(next)) break;
    seen.add(next);
    cursor = next;
  }

  // 3. Repair, only when explicitly asked for.
  let repair: any = null;
  if (mode === 'repair') {
    let repaired = 0;
    let skipped = 0;
    let failed = 0;
    let remaining = 0;
    const changes: any[] = [];

    for (const d of drifted) {
      if (changes.length >= maxRepairs) {
        remaining++;
        continue;
      }
      const w = d.wallet;
      // Guard on the exact cached value that was audited: if the balance moved
      // since (a credit landed while we scanned), do not overwrite it.
      const guard: any = { id: w.id };
      if (w.total_points === undefined || w.total_points === null) {
        guard.total_points = { $exists: false };
      } else {
        guard.total_points = w.total_points;
      }

      try {
        const res: any = await Wallet.updateMany(guard, { $set: { total_points: d.ledgerSum } });
        if (Number(res?.updated) === 1) {
          repaired++;
          changes.push({
            wallet_id: w.id,
            vendor_id: w.vendor_id,
            customer_phone: w.customer_phone,
            before: d.cached,
            after: d.ledgerSum,
            delta: d.delta,
          });
          console.log(
            `[loyaltyReconciliation] repaired ${w.id} (${w.vendor_id}/${w.customer_phone}): ` +
            `${d.cached} → ${d.ledgerSum} (delta ${d.delta}) by ${actorLabel}`,
          );
        } else {
          skipped++;
          console.warn(
            `[loyaltyReconciliation] skipped ${w.id} (${w.vendor_id}/${w.customer_phone}): ` +
            `cached balance changed during the audit (was ${d.cached})`,
          );
        }
      } catch (error) {
        failed++;
        console.error(`[loyaltyReconciliation] failed ${w.id}: ${(error as Error).message}`);
      }
    }

    repair = { repaired, skipped, failed, remaining, max_per_run: maxRepairs, changes };
    console.log(
      `[loyaltyReconciliation] repair run by ${actorLabel}: ` +
      `${repaired} repaired, ${skipped} skipped, ${failed} failed, ${remaining} over cap`,
    );
  }

  const rows = drifted.slice(0, limit).map((d) => ({
    wallet_id: d.wallet.id,
    vendor_id: d.wallet.vendor_id,
    customer_phone: d.wallet.customer_phone,
    customer_name: d.wallet.customer_name || null,
    cached_balance: d.cached,
    ledger_sum: d.ledgerSum,
    delta: d.delta,
  }));

  console.log(
    `[loyaltyReconciliation] ${mode} by ${actorLabel}: ${wallets} wallets, ` +
    `${drifted.length} drifted, absolute drift ${totalAbsDelta}`,
  );

  return {
    mode,
    vendor_id,
    scanned: {
      wallets,
      ledger_rows: ledger.rows,
      unattributed_ledger_rows: ledger.unattributed,
    },
    summary: {
      wallets,
      consistent,
      drifted: drifted.length,
      total_abs_delta: totalAbsDelta,
    },
    drift: rows,
    truncated: drifted.length > rows.length,
    repair,
  };
}