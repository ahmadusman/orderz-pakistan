// Backend entitlement mirror of the frontend gating (src/lib/vendorNav.js +
// src/lib/packageTier.js). Kept in lockstep — tests/planGating.test.js asserts
// parity between this map and NAV_ITEMS_BY_ID so the two cannot silently drift.
//
// Imported by backend functions that must enforce a vendor's plan / admin flag
// server-side (POS terminal, etc.) so a client route guard cannot be bypassed
// by calling the function directly. A client guard stops casual URL access;
// this stops a determined user from ringing up sales on a module they have not
// paid for.

export const TIER_RANK: Record<string, number> = {
  starter: 0,
  standard: 1,
  all_in_one: 2,
};

// moduleId -> lowest plan tier that includes it. This is the SEEDED DEFAULT
// only: at runtime access is derived from each package's included_modules[]
// (admin Packages & Pricing, see moduleMinPlanMap below), so ticking a module
// onto a package really unlocks it server-side. Mirrors NAV_ITEMS_BY_ID minPlan
// in src/lib/vendorNav.js; tests/planGating.test.js asserts parity.
export const MODULE_MIN_PLAN: Record<string, string> = {
  dashboard: "starter",
  orders: "starter",
  pending_payments: "starter",
  kitchen: "all_in_one",
  pos: "starter",
  tables: "all_in_one",
  token: "all_in_one",
  menu_items: "starter",
  inventory: "all_in_one",
  crm: "standard",
  loyalty: "standard",
  gift_cards: "standard",
  reviews: "standard",
  delivery_zones: "standard",
  delivery: "standard",
  riders: "standard",
  rider_cash: "standard",
  coupons: "standard",
  whatsapp_campaigns: "standard",
  kiosk: "all_in_one",
  analytics: "standard",
  order_sources: "standard",
  reports: "all_in_one",
  money: "starter",
  cash: "starter",
  day_end_history: "starter",
  invoicing: "all_in_one",
  profit_calc: "all_in_one",
  staff: "all_in_one",
  design_studio: "standard",
  pwa: "standard",
  qr_designer: "starter",
  website_channels: "standard",
  card_terminals: "all_in_one",
  printers: "starter",
  settings: "starter",
  qr_tableside: "standard",
  waiter: "all_in_one",
  pos_overrides: "all_in_one",
};

// Core modules can never be admin-disabled: they carry no flag, so no admin
// switch can lock a vendor out of their own store. Mirrors `core` in
// src/lib/featureRegistry.js.
export const CORE_MODULES = ["dashboard", "orders", "menu_items", "settings"];

// The three flags whose keys are ALREADY live in PlatformSettings.feature_flags
// and vendor_feature_overrides. Renaming them would silently re-enable or
// disable those vendors, so they are kept verbatim. Every other module follows
// the `${id}_enabled` convention — the same rule src/lib/featureRegistry.js
// uses, which keeps the two maps identical (tests/planGating.test.js).
export const LEGACY_FLAG_ALIASES: Record<string, string> = {
  pos: "pos_system_enabled",
  kitchen: "kitchen_display_enabled",
  tables: "table_management_enabled",
};

export function adminFlagKey(moduleId: string): string {
  return LEGACY_FLAG_ALIASES[moduleId] || `${moduleId}_enabled`;
}

// moduleId -> PlatformSettings.feature_flags key, DERIVED from the module ids
// this file already owns (MODULE_MIN_PLAN minus the core modules) instead of
// hand-listed. Deliberately NOT imported from src/lib/featureRegistry.js:
// backend functions are bundled from base44/ only, so a src/ import would not
// resolve at deploy time. Parity with the frontend registry is asserted by
// tests/planGating.test.js, so the two cannot drift.
export const MODULE_ADMIN_FLAG: Record<string, string> = Object.fromEntries(
  Object.keys(MODULE_MIN_PLAN)
    .filter((id) => !CORE_MODULES.includes(id))
    .map((id) => [id, adminFlagKey(id)]),
);

export function normalizePackage(pkg?: string | null): string {
  if (!pkg) return "starter";
  const p = String(pkg).toLowerCase().replace(/[-\s]/g, "_");
  if (
    p === "all_in_one" ||
    p === "allinone" ||
    p === "all_in_one_package" ||
    p === "prime_plus" ||
    p === "prime+" ||
    p === "enterprise" ||
    p === "ent"
  )
    return "all_in_one";
  if (
    p === "standard" ||
    p === "standard_plus" ||
    p === "std" ||
    p === "std+" ||
    p === "prime" ||
    p === "plus"
  )
    return "standard";
  return "starter";
}

// The tier a stored package key belongs to (the retired Standard package keeps
// its own key but is the Standard tier, not Starter).
function tierOfPackageKey(key: any): string {
  const raw = String(key || "").toLowerCase();
  if (raw === "standard_paid") return "standard";
  return normalizePackage(raw);
}

// moduleId -> lowest tier that unlocks it, derived from the config's
// included_modules[] — the same rule the frontend uses (getModulePlanMap).
export function deriveModuleMinPlan(
  packages: any[] | null | undefined,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const p of Array.isArray(packages) ? packages : []) {
    if (!p || p.is_active === false) continue;
    const tier = tierOfPackageKey(p.key || p.id);
    const rank = TIER_RANK[tier] ?? 0;
    for (const id of Array.isArray(p.included_modules) ? p.included_modules : []) {
      if (!id) continue;
      const prev = map[id];
      if (!prev || rank < (TIER_RANK[prev] ?? 0)) map[id] = tier;
    }
  }
  return map;
}

// Defaults overlaid with the admin's config: a module no package lists keeps
// its seeded tier rather than silently unlocking for everyone.
export function moduleMinPlanMap(
  settings: any | null | undefined,
): Record<string, string> {
  return { ...MODULE_MIN_PLAN, ...deriveModuleMinPlan(settings?.packages) };
}

export function isEntitled(
  pkg: string | null | undefined,
  moduleId: string,
  settings?: any | null,
): boolean {
  const tier = normalizePackage(pkg);
  const map = settings ? moduleMinPlanMap(settings) : MODULE_MIN_PLAN;
  const min = map[moduleId] || "all_in_one";
  return TIER_RANK[tier] >= TIER_RANK[min];
}

// Claimed restaurants (admin-created listings claimed via the Claim flow) are
// capped at Standard: even if their stored package reads all_in_one, no
// All-in-One module is ever entitled. Backend callers pass the vendor record's
// is_claimed_listing flag; mirrors capClaimedPackage in src/lib/packageTier.js.
export function capClaimed(pkg: string | null | undefined, isClaimed: boolean | undefined | null): string {
  const tier = normalizePackage(pkg);
  return isClaimed && tier === "all_in_one" ? "standard" : tier;
}

export function isEntitledCapped(
  pkg: string | null | undefined,
  moduleId: string,
  isClaimed: boolean | undefined | null,
  settings?: any | null,
): boolean {
  return isEntitled(capClaimed(pkg, isClaimed), moduleId, settings);
}

// PlatformSettings is a singleton keyed 'main', but several admin surfaces
// create it lazily (feature control, payment gateways, content), so more than
// one 'main' record can exist and every reader used to take an arbitrary
// records[0]. The admin's switch and the enforcement then disagree — an admin
// sees POS enabled for a restaurant while the POS gate reads a stale copy and
// refuses the till. Resolve every record into ONE effective settings object:
// flags and per-vendor overrides are merged oldest → newest so the newest write
// wins, and a vendor override present in any record survives.
export function resolvePlatformSettings(records: any[] | null | undefined): any {
  const list = (records || []).filter(Boolean);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];

  // Newest first.
  const sorted = [...list].sort((a, b) =>
    String(b?.updated_date || b?.created_date || "").localeCompare(
      String(a?.updated_date || a?.created_date || ""),
    )
  );

  // Plain fields: the newest record that defines a value wins.
  const base: Record<string, any> = {};
  for (let i = sorted.length - 1; i >= 0; i--) {
    for (const [key, value] of Object.entries(sorted[i] || {})) {
      if (value === undefined || value === null) continue;
      base[key] = value;
    }
  }

  // feature_flags: per flag, the newest record that defines it wins.
  const featureFlags: Record<string, any> = {};
  for (let i = sorted.length - 1; i >= 0; i--) {
    Object.assign(featureFlags, sorted[i]?.feature_flags || {});
  }
  base.feature_flags = featureFlags;

  // vendor_feature_overrides: taken WHOLE from the newest record that has the
  // key — never merged key-by-key across records. Feature Control always writes
  // the complete override map, so a vendor missing from that map means "no
  // override". Merging older records back in resurrected overrides the admin had
  // cleared, which left a vendor's POS switched off forever while the panel
  // showed it on.
  let overrides: Record<string, any> | undefined;
  for (const rec of sorted) {
    const o = rec?.vendor_feature_overrides;
    if (o && typeof o === "object") {
      overrides = { ...(o as Record<string, any>) };
      break;
    }
  }
  base.vendor_feature_overrides = overrides || {};
  return base;
}

// The backend twin of isModuleAdminDisabled in src/lib/moduleGate.js — same
// rule, same precedence (override false, then override true, then the system
// flag). Core modules have no flagKey, so they are never admin-disabled.
// tests/planGating.test.js asserts the two agree on every module.
export function isAdminDisabled(
  platformSettings: any | null | undefined,
  vendorId: string,
  moduleId: string,
): boolean {
  const flagKey = MODULE_ADMIN_FLAG[moduleId];
  if (!flagKey) return false;
  const vendorOverride =
    platformSettings?.vendor_feature_overrides?.[vendorId]?.[flagKey];
  if (vendorOverride === false) return true; // admin disabled this vendor
  if (vendorOverride === true) return false; // admin explicitly enabled
  return platformSettings?.feature_flags?.[flagKey] === false; // system-wide off
}