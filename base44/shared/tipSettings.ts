// Loads a vendor's tip settings and applies the plan gate. ONE place, used by
// getPublicMenu (what checkout renders) and by createOrder / computeOrderTotals
// (what the server will actually charge) — so the UI and the charge can never
// disagree about whether tipping is on.
//
// Plan gate: tipping is Standard and above. A Starter vendor's settings are
// ignored even if a record exists, so a crafted request cannot mint a tip.

import { DEFAULT_TIP_SETTINGS } from "./tipMath.ts";
import { TIER_RANK } from "./planGating.ts";

// Same normalisation as src/lib/packageTier.js (legacy tiers included).
export function normalizeTier(pkg: any): string {
  if (!pkg) return "starter";
  const p = String(pkg).toLowerCase().replace(/[-\s]/g, "_");
  if (["all_in_one", "allinone", "all_in_one_package", "prime_plus", "prime+", "enterprise", "ent"].includes(p)) return "all_in_one";
  if (["standard", "standard_plus", "std", "std+", "prime", "plus"].includes(p)) return "standard";
  return "starter";
}

export function tipsAllowedForPlan(pkg: any): boolean {
  return TIER_RANK[normalizeTier(pkg)] >= TIER_RANK.standard;
}

// Effective settings for a vendor: stored record merged over defaults, forced
// OFF below Standard. `profile` is the PublicVendorProfile (for the plan).
export async function loadTipSettings(base44: any, vendorId: string, profile: any) {
  const rows = await base44.asServiceRole.entities.TipSettings.filter({ vendor_id: vendorId }).catch(() => []);
  const stored = (Array.isArray(rows) ? rows[0] : rows) || {};
  const merged: any = { ...DEFAULT_TIP_SETTINGS };
  for (const k of Object.keys(DEFAULT_TIP_SETTINGS)) {
    if (stored[k] !== undefined && stored[k] !== null) merged[k] = stored[k];
  }
  // tip_default is legitimately null — only a real number survives.
  merged.tip_default = typeof stored.tip_default === "number" ? stored.tip_default : null;
  if (!tipsAllowedForPlan(profile?.subscription_package)) merged.tips_enabled_online = false;
  return merged;
}