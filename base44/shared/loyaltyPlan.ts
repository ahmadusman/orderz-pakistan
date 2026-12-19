// LOYALTY IS A PAID MODULE — enforced on the SERVER, not just by the route.
//
// src/App.jsx gates the LoyaltyManagement page with ModuleGate (moduleId
// 'loyalty', Standard and above), but a route guard only stops someone clicking
// through the UI: a downgraded vendor's orders keep earning points and their
// customers keep redeeming them, because the functions that move points never
// looked at the plan. This module is that check.
//
// The entitlement comes from the SAME ladder the rest of the app uses
// (planGating.ts → MODULE_MIN_PLAN.loyalty), including the claimed-listing cap,
// so the server can never disagree with the sidebar.
//
// FAIL-OPEN ON A MISSING RECORD, never on a real plan: a vendor whose User row
// cannot be read is not evidence of a downgrade, and blocking a sale's points
// because a lookup raced would be worse than granting them. A record that IS
// found is judged strictly.

import { isEntitledCapped, resolvePlatformSettings } from './planGating.ts';

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

// The module map comes from the admin's Packages & Pricing config
// (PlatformSettings.packages → included_modules), so moving loyalty between
// packages changes enforcement here too. A settings lookup that fails must not
// downgrade a paying vendor: null falls back to the seeded defaults.
async function loadSettings(base44: any): Promise<any | null> {
  try {
    const rows = await base44.asServiceRole.entities.PlatformSettings.filter({
      setting_key: 'main',
    });
    return resolvePlatformSettings(rowsOf(rows));
  } catch (_) {
    return null;
  }
}

export const LOYALTY_PLAN_ERROR =
  'Your plan does not include the loyalty program. Upgrade to Standard to earn and redeem points.';

export type LoyaltyPlanCheck = { ok: boolean; vendor: any | null; package: string | null };

/**
 * Is this vendor entitled to the loyalty module right now?
 *
 * `ok: false` means points must NOT accrue and rewards must NOT be redeemable.
 * `ok: true` also covers the missing-record case (see the fail-open note above).
 */
export async function loyaltyEntitled(base44: any, vendor_id: string): Promise<LoyaltyPlanCheck> {
  if (!vendor_id) return { ok: false, vendor: null, package: null };

  // An admin-created listing has no User record — its vendor id is a UUID, and
  // asking the User collection for it by `id` throws "invalid Query: ID is not
  // Valid record id". That is the missing-record case this module already fails
  // open on, so the throw is caught rather than escaping as a 500.
  let vendor: any = null;
  try {
    vendor = rowsOf(await base44.asServiceRole.entities.User.filter({ id: vendor_id }))[0] || null;
  } catch (_) {
    vendor = null;
  }

  if (!vendor) return { ok: true, vendor: null, package: null };

  const pkg = vendor.subscription_package || null;
  const settings = await loadSettings(base44);
  return {
    ok: isEntitledCapped(pkg, 'loyalty', vendor.is_claimed_listing, settings),
    vendor,
    package: pkg,
  };
}