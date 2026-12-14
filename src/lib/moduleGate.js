// Pure decision functions for module access. The hook (useModuleGate) resolves
// the effective vendor + PlatformSettings, then calls this. Kept pure so
// tests/planGating.test.js can assert every outcome without React Query.
//
// Outcomes:
//   'loading'        — vendor not yet resolved
//   'locked'         — plan does not include the module (show FeatureGateScreen)
//   'admin_disabled' — admin turned it off (show ModuleUnavailableScreen, NOT
//                      an upgrade prompt — the vendor's plan already includes it)
//   'entitled'       — render the page

import { isItemLocked, NAV_ITEMS_BY_ID, MODULE_ADMIN_FLAG } from '@/lib/vendorNav';
import { effectivePlanTier } from '@/lib/trialStatus';

// THE admin-flag rule — one implementation, used by the route guard, the
// sidebar, the dashboard and the public tablet path, so no two surfaces can
// disagree about whether an admin switched a module off.
//
//   override === false             -> disabled (admin switched THIS vendor off)
//   override === true              -> enabled  (admin explicitly switched it on)
//   otherwise systemFlag === false -> disabled (switched off for everyone)
//
// Core modules carry no flagKey (featureRegistry: core), so they are never
// admin-disabled. Missing settings / missing key reads as "nothing off".
export function isModuleAdminDisabled(moduleId, { vendorId, platformSettings } = {}) {
  const flagKey = MODULE_ADMIN_FLAG[moduleId];
  if (!flagKey) return false;
  const override = platformSettings?.vendor_feature_overrides?.[vendorId]?.[flagKey];
  if (override === false) return true; // admin disabled this vendor
  if (override === true) return false; // admin explicitly enabled
  return platformSettings?.feature_flags?.[flagKey] === false; // system-wide off
}

export function resolveModuleGate(moduleId, user, platformSettings) {
  const item = NAV_ITEMS_BY_ID[moduleId];
  if (!item) return { status: 'entitled', moduleId }; // unknown module: don't block (defensive)
  if (!user) return { status: 'loading', moduleId };

  // Trial enforcement lives here: an expired unpaid trial reads as 'starter'
  // (see effectivePlanTier), so every module gate locks paid features.
  const tier = effectivePlanTier(user);

  // PLAN FIRST — unchanged.
  if (isItemLocked(item, tier)) {
    return { status: 'locked', moduleId, item, tier };
  }

  if (isModuleAdminDisabled(moduleId, { vendorId: user.id, platformSettings })) {
    return { status: 'admin_disabled', moduleId, item, tier };
  }

  return { status: 'entitled', moduleId, item, tier };
}