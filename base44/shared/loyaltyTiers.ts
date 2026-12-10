// THE TIER LADDER — one definition of a vendor's loyalty tiers, and the single
// place a member's tier is decided.
//
// ORDER: the rungs are ordered by min_points, NEVER by the array's own order.
// A vendor can save their tiers in any sequence (the editor lets them add a tier
// at the bottom, or re-save a reordered list) and the ladder is still correct.
// Ties keep the order they were saved in, so the result is stable.
//
// BASIS: the member's tier is the highest rung whose min_points their CURRENT
// points balance reaches — so a tier moves DOWN as well as up: redeeming points,
// expiring points, or a reversal can drop a member, and a vendor raising a
// threshold re-tiers their members the next time the wallet is recomputed.
//
// Every balance change recomputes it: earn (loyaltyEngine), redeem
// (commitReservation), expire (loyaltyExpiry), adjust (loyaltyClawback), merge
// (loyaltyWallet), plus the vendor's own threshold edit (recalcLoyaltyTiers).
// Each of those calls recomputeWalletTier() once its money write has landed.
//
// WHAT A TIER ACTUALLY DOES: points_multiplier changes how fast points are
// earned — it is enforced, on every earning path, through this same function.
// A tier's `benefits` text is the vendor's own description shown to customers;
// nothing in the system acts on it, so UIs label it as a perk rather than a
// guarantee.

export type LoyaltyTier = {
  name: string;
  min_points: number;
  points_multiplier: number;
  benefits: string;
};

/** Fallback ladder for a program that defines none (matches the entity default). */
export const DEFAULT_TIERS: LoyaltyTier[] = [
  { name: 'Bronze', min_points: 0, points_multiplier: 1, benefits: 'Standard rewards' },
  { name: 'Silver', min_points: 500, points_multiplier: 1.5, benefits: '1.5x points + exclusive offers' },
  { name: 'Gold', min_points: 1000, points_multiplier: 2, benefits: '2x points + VIP access' },
];

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

/** The vendor's tiers, lowest → highest by min_points (never input order). */
export function tierLadder(program: any): LoyaltyTier[] {
  const raw = Array.isArray(program?.tiers) ? program.tiers : [];
  const cleaned = raw
    .map((t: any, index: number) => ({
      name: String(t?.name || '').trim(),
      min_points: Math.max(0, Math.trunc(Number(t?.min_points) || 0)),
      points_multiplier: Number(t?.points_multiplier) > 0 ? Number(t.points_multiplier) : 1,
      benefits: String(t?.benefits || ''),
      index,
    }))
    .filter((t: any) => t.name);

  cleaned.sort((a: any, b: any) => (a.min_points - b.min_points) || (a.index - b.index));

  const ladder = cleaned.map(({ index, ...tier }: any) => tier);
  return ladder.length ? ladder : DEFAULT_TIERS.map((t) => ({ ...t }));
}

/**
 * The rung `points` sits on. With the tier system switched off the member keeps
 * the lowest rung's NAME (so a stored tier is never blank) but earns at 1x —
 * tiers are a bonus, and a disabled program pays no bonus.
 */
export function tierForPoints(program: any, points: any): { name: string; multiplier: number; tier: LoyaltyTier } {
  const ladder = tierLadder(program);
  const lowest = ladder[0];
  if (program?.tier_system_enabled !== true) {
    return { name: lowest?.name || 'Bronze', multiplier: 1, tier: lowest };
  }
  const pts = Math.max(0, Math.trunc(Number(points) || 0));
  let chosen = lowest;
  for (const tier of ladder) {
    if (pts >= tier.min_points) chosen = tier;
  }
  return {
    name: chosen?.name || 'Bronze',
    multiplier: Number(chosen?.points_multiplier) || 1,
    tier: chosen,
  };
}

/**
 * Re-read a wallet's tier from its CURRENT balance and store it if it moved.
 * Guarded on "not already this tier", so a concurrent recompute cannot undo a
 * newer one and an unchanged wallet costs no write.
 */
export async function recomputeWalletTier(
  base44: any,
  opts: { wallet?: any; wallet_id?: string; program?: any }
): Promise<{ from: string | null; to: string; changed: boolean } | null> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const wallet = opts?.wallet
    || rowsOf(await Wallet.filter({ id: opts?.wallet_id }))[0]
    || null;
  if (!wallet?.id) return null;

  let program = opts?.program || null;
  if (!program) {
    program = rowsOf(
      await base44.asServiceRole.entities.LoyaltyProgram.filter({
        vendor_id: wallet.vendor_id,
        is_active: true,
      })
    )[0] || null;
    if (!program) {
      // An inactive program still owns the ladder that names the wallet's tier.
      program = rowsOf(
        await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id: wallet.vendor_id })
      )[0] || null;
    }
  }
  if (!program) return null;

  const desired = tierForPoints(program, wallet.total_points).name;
  const from = wallet.current_tier || null;
  if (String(from || '') === desired) return { from, to: desired, changed: false };

  const res: any = await Wallet.updateMany(
    { id: wallet.id, current_tier: { $ne: desired } },
    { $set: { current_tier: desired } }
  );
  return { from, to: desired, changed: Number(res?.updated) === 1 };
}

/**
 * Re-tier every wallet of one store — the pass the vendor's threshold edit runs,
 * and a repair path after a ladder change. Paged, so a large membership is never
 * pulled into one request.
 */
export async function retierVendorWallets(
  base44: any,
  opts: { vendor_id: string; program?: any; max_wallets?: number } = { vendor_id: '' }
): Promise<{ scanned: number; changed: number; by_tier: Record<string, number>; truncated: boolean }> {
  const Wallet = base44.asServiceRole.entities.CustomerLoyalty;
  const vendor_id = opts.vendor_id;
  const maxWallets = Math.min(Math.max(Math.trunc(Number(opts.max_wallets) || 5000), 1), 20000);

  let program = opts.program || null;
  if (!program) {
    program = rowsOf(await base44.asServiceRole.entities.LoyaltyProgram.filter({ vendor_id }))[0] || null;
  }
  if (!vendor_id || !program) {
    return { scanned: 0, changed: 0, by_tier: {}, truncated: false };
  }

  let scanned = 0;
  let changed = 0;
  let truncated = false;
  const by_tier: Record<string, number> = {};
  const seen = new Set<string>();
  let cursor: string | null = null;

  for (;;) {
    const res: any = await Wallet.filter({ vendor_id }, cursor ? { limit: 200, cursor } : { limit: 200 });
    const items = Array.isArray(res) ? res : (res?.items || []);

    for (const wallet of items) {
      if (scanned >= maxWallets) {
        truncated = true;
        break;
      }
      scanned++;
      const result = await recomputeWalletTier(base44, { wallet, program });
      const tier = result?.to || tierForPoints(program, wallet.total_points).name;
      by_tier[tier] = (by_tier[tier] || 0) + 1;
      if (result?.changed) changed++;
    }
    if (truncated) break;

    const next = Array.isArray(res) ? null : (res?.has_more && res?.next_cursor !== cursor ? res.next_cursor : null);
    if (!next || seen.has(next)) break;
    seen.add(next);
    cursor = next;
  }

  console.log(`[loyaltyTiers] re-tiered ${vendor_id}: ${scanned} wallets scanned, ${changed} changed`);
  return { scanned, changed, by_tier, truncated };
}