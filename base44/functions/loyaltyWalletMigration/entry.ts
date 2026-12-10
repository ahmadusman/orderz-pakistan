import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { normalizeWalletPhone, mergeWallets } from '../../shared/loyaltyWallet.ts';

// LOYALTY WALLET MIGRATION (admin) — Phase 2 of the single-wallet invariant.
//
// Two rows existed for one person whenever the order path (keyed on the raw
// phone string) and the card path (keyed on the user id) both created a wallet.
// New traffic can no longer do that — every path now goes through
// resolveWallet() — but the rows already written are still there, carrying
// split balances and (often) a welcome bonus in each.
//
// This function finds every group of rows that belong to ONE person in ONE
// store, and folds each group into its earliest row: balances summed, ledger
// retargeted, duplicates deleted, audit row written — exactly what
// resolveWallet does at runtime, applied to the backlog.
//
// DRY RUN IS THE DEFAULT. `{ dry_run: true }` (or an empty body) reports what
// would be merged and changes NOTHING. Only an explicit `{ dry_run: false }`
// writes, and each group goes through the same per-duplicate claim merge, so a
// re-run is safe and two operators running it at once cannot double-count.
//
// A person is identified by their platform user id OR their normalized phone;
// the migration also backfills phone_normalized on every scanned row, because
// rows written before that field existed can otherwise only be found by their
// exact phone string.

const PAGE = 200;
const MAX_ROWS = 50000;

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function num(v: any): number {
  return Number(v) || 0;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

// Streams every wallet in the queried scope. The real SDK returns a page for
// the options form; a plain array (older client / test double) ends the loop.
async function pageAll(Wallet: any, query: any): Promise<any[]> {
  const rows: any[] = [];
  let cursor: string | null = null;
  while (rows.length < MAX_ROWS) {
    const res: any = await Wallet.filter(query, cursor ? { limit: PAGE, cursor } : { limit: PAGE });
    rows.push(...rowsOf(res));
    if (Array.isArray(res) || !res?.has_more || !res?.next_cursor) break;
    cursor = res.next_cursor;
  }
  return rows;
}

function earliestFirst(a: any, b: any): number {
  const at = String(a?.created_date || '');
  const bt = String(b?.created_date || '');
  if (at !== bt) return at < bt ? -1 : 1;
  return String(a?.id || '') < String(b?.id || '') ? -1 : 1;
}

// Union-find over two kinds of identity: the same non-empty phone, or the same
// non-empty user id. A row with both ties its phone-group and its user-group
// together, which is exactly the duplicate this migration exists to fix.
function groupByPerson(wallets: any[]): any[][] {
  const parent = new Map<string, string>();
  const add = (k: string): string => {
    if (!parent.has(k)) parent.set(k, k);
    let cur = k;
    while (parent.get(cur) !== cur) cur = parent.get(cur) as string;
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = add(a);
    const rb = add(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const w of wallets) {
    const node = `w:${w.id}`;
    add(node);
    const vid = String(w.vendor_id || '');
    const norm = normalizeWalletPhone(w.customer_phone);
    if (norm) union(node, `p:${vid}:${norm}`);
    const uid = String(w.customer_user_id || '').trim();
    if (uid) union(node, `u:${vid}:${uid}`);
  }

  const groups = new Map<string, any[]>();
  for (const w of wallets) {
    const root = add(`w:${w.id}`);
    const list = groups.get(root) || [];
    list.push(w);
    groups.set(root, list);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    // Never merges unless explicitly asked: an empty body is a dry run.
    const dry_run = body?.dry_run !== false;
    const vendor_id = typeof body?.vendor_id === 'string' && body.vendor_id ? body.vendor_id : null;
    const max_groups = clamp(Number(body?.max_groups) || 200, 1, 1000);

    const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
    const wallets = await pageAll(Wallet, vendor_id ? { vendor_id } : {});

    // Rows whose normalized phone is missing or stale — the lookup key every
    // runtime path matches on.
    const needsNormalize = wallets.filter(
      (w) => String(w.phone_normalized || '') !== normalizeWalletPhone(w.customer_phone)
    );

    const groups = groupByPerson(wallets).sort((a, b) => earliestFirst(a[0], b[0]));

    const preview = groups.slice(0, 50).map((group) => {
      const sorted = [...group].sort(earliestFirst);
      const survivor = sorted[0];
      const extras = sorted.slice(1);
      return {
        vendor_id: survivor.vendor_id,
        survivor_id: survivor.id,
        customer_phone: survivor.customer_phone,
        customer_user_id: survivor.customer_user_id || null,
        duplicate_ids: extras.map((r: any) => r.id),
        rows: group.length,
        points_before: num(survivor.total_points),
        points_after: group.reduce((s, r) => s + num(r.total_points), 0),
        lifetime_after: group.reduce((s, r) => s + num(r.lifetime_points), 0),
        orders_after: group.reduce((s, r) => s + num(r.total_orders), 0),
      };
    });

    let normalized_applied = 0;
    let merged_groups = 0;
    let wallets_removed = 0;

    if (!dry_run) {
      // 1. Backfill the lookup key (batched, so this is one call per 200 rows).
      for (let i = 0; i < needsNormalize.length; i += PAGE) {
        const batch = needsNormalize.slice(i, i + PAGE).map((w: any) => ({
          id: w.id,
          phone_normalized: normalizeWalletPhone(w.customer_phone),
        }));
        await Wallet.bulkUpdate(batch);
        normalized_applied += batch.length;
      }

      // 2. Fold each duplicate group into its earliest row.
      for (const group of groups.slice(0, max_groups)) {
        const res = await mergeWallets(base44, group, { reason: 'loyalty wallet migration' });
        if (res.merged > 0) {
          merged_groups += 1;
          wallets_removed += res.merged;
          console.log(
            `[loyaltyWalletMigration] merged ${res.merged} duplicate(s) into ${res.survivor_id} ` +
            `(${group[0]?.vendor_id} / ${group[0]?.customer_phone}) — balance ${res.balance}`
          );
        }
      }
    }

    const extra_rows = groups.reduce((s, g) => s + g.length - 1, 0);
    console.log(
      `[loyaltyWalletMigration] ${dry_run ? 'DRY RUN' : 'applied'} by admin ${user.id}: ` +
      `${wallets.length} wallets scanned, ${groups.length} duplicate group(s) / ${extra_rows} extra row(s), ` +
      `${dry_run ? 'nothing written' : `${merged_groups} group(s) merged, ${wallets_removed} row(s) removed`}`
    );

    return Response.json({
      ok: true,
      dry_run,
      vendor_id,
      scanned: {
        wallets: wallets.length,
        vendors: new Set(wallets.map((w: any) => w.vendor_id)).size,
      },
      duplicates: { groups: groups.length, extra_rows },
      normalized_phone: { needed: needsNormalize.length, applied: normalized_applied },
      merged: dry_run ? null : { groups: merged_groups, wallets_removed, max_per_run: max_groups },
      groups: preview,
      truncated: groups.length > preview.length || groups.length > max_groups,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}