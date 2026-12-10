// Pure decision function for the route-level module guard. The hook
// (useModuleGate) resolves the effective vendor + PlatformSettings, then calls
// this. Kept pure so tests/planGating.test.js can assert every outcome without
// React Query.
//
// Outcomes:
//   'loading'        — vendor not yet resolved
//   'locked'         — plan does not include the module (show FeatureGateScreen)
//   'admin_disabled' — admin turned it off (show ModuleUnavailableScreen, NOT
//                      an upgrade prompt — the vendor's plan already includes it)
//   'entitled'       — render the page

import { isItemLocked, NAV_ITEMS_BY_ID, MODULE_ADMIN_FLAG } from '@/lib/vendorNav';
import { effectivePlanTier } from '@/lib/trialStatus';

export function resolveModuleGate(moduleId, user, platformSettings) {
  const item = NAV_ITEMS_BY_ID[moduleId];
  if (!item) return { status: 'entitled', moduleId }; // unknown module: don't block (defensive)
  if (!user) return { status: 'loading', moduleId };

  // Trial enforcement lives here: an expired unpaid trial reads as 'starter'
  // (see effectivePlanTier), so every module gate locks paid features.
  const tier = effectivePlanTier(user);

  if (isItemLocked(item, tier)) {
    return { status: 'locked', moduleId, item, tier };
  }

  const flagKey = MODULE_ADMIN_FLAG[moduleId];
  if (flagKey) {
    const vendorOverride = platformSettings?.vendor_feature_overrides?.[user.id]?.[flagKey];
    if (vendorOverride === false) return { status: 'admin_disabled', moduleId, item, tier };
    if (vendorOverride === true) return { status: 'entitled', moduleId, item, tier };
    if (platformSettings?.feature_flags?.[flagKey] === false) {
      return { status: 'admin_disabled', moduleId, item, tier };
    }
  }

  return { status: 'entitled', moduleId, item, tier };
}