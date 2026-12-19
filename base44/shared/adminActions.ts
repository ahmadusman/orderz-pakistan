// Pure admin-account-action logic — SINGLE SOURCE OF TRUTH for the admin
// controls that govern a vendor's trial and restaurant availability.
//
// Imported by the backend function (base44/functions/manageVendorAdmin) and
// unit-tested directly (tests/adminActions.test.js), so the guard rules can
// never drift from the enforcement.
//
// NO SDK/React imports — pure data logic. Every action returns patches; the
// caller applies them.

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_PACKAGES = ['starter', 'standard', 'all_in_one'];

export const ADMIN_ACTIONS = [
  'extend_trial', // push trial_end_date out N days
  'end_trial_now', // end the trial immediately (vendor becomes blocked until paid)
  'disable_restaurant', // customer menu goes to Preview Only (ordering off)
  'enable_restaurant', // re-enable customer ordering
  'pause_orders', // refuse new orders for N days (existing validateOrderAvailability check)
  'resume_orders', // clear the pause
  'grant_subscription', // grant a package for N months (clears the blocked state)
  'set_package', // set a vendor's package exactly — upgrade OR downgrade — with an optional expiry
];

export function computeAdminAction(input, ctx) {
  // GUARD: every action is admin-only. This runs through the same call the
  // backend function makes after verifying role server-side; a non-admin
  // caller gets a forbidden decision and NO patch is computed.
  if (!ctx || !ctx.isAdmin) return { error: 'Admin access required', status: 403 };
  const nowMs = ctx.nowMs || Date.now();
  const action = input?.action;
  if (!ADMIN_ACTIONS.includes(action)) return { error: 'Unknown action', status: 400 };

  const vendor = ctx.vendor;
  if (!vendor) return { error: 'Vendor not found', status: 404 };

  switch (action) {
    case 'extend_trial': {
      const days = Number(input?.days);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        return { error: 'days must be an integer between 1 and 365', status: 400 };
      }
      // Base is the later of the current trial end and now, so extending an
      // already-expired trial restarts the clock from today.
      const currentEnd = vendor.trial_end_date ? new Date(vendor.trial_end_date).getTime() : null;
      const base = Math.max(currentEnd || 0, nowMs);
      const newEnd = new Date(base + days * DAY_MS).toISOString();
      return { userPatch: { trial_end_date: newEnd, is_trial_active: true }, summary: `Trial extended by ${days} days → ${newEnd}` };
    }

    case 'end_trial_now':
      return { userPatch: { trial_end_date: new Date(nowMs).toISOString(), is_trial_active: false }, summary: 'Trial ended immediately — vendor is blocked until they subscribe' };

    case 'disable_restaurant':
      // is_preview_mode is the mechanism every customer surface already honours
      // (Preview Only, ordering disabled). Vendor can flip it back by publishing,
      // so re-disable if they do.
      return { profilePatch: { is_preview_mode: true }, summary: 'Restaurant disabled for customers (Preview Only)' };

    case 'enable_restaurant':
      return { profilePatch: { is_preview_mode: false }, summary: 'Restaurant re-enabled for customers' };

    case 'pause_orders': {
      const days = Number(input?.days);
      if (!Number.isInteger(days) || days < 1 || days > 90) {
        return { error: 'days must be an integer between 1 and 90', status: 400 };
      }
      return { profilePatch: { orders_paused_until: new Date(nowMs + days * DAY_MS).toISOString() }, summary: `New orders paused for ${days} days` };
    }

    case 'resume_orders':
      return { profilePatch: { orders_paused_until: null }, summary: 'Order pause cleared' };

    case 'grant_subscription': {
      const packageType = input?.package_type;
      if (!VALID_PACKAGES.includes(packageType)) {
        return { error: 'Invalid package_type', status: 400 };
      }
      const months = Number(input?.months);
      if (!Number.isInteger(months) || months < 1 || months > 36) {
        return { error: 'months must be an integer between 1 and 36', status: 400 };
      }
      const expires = new Date(nowMs + months * 30 * DAY_MS).toISOString();
      // The granted package is what the store gets, including All-in-One on a
      // claimed listing. Claiming already starts a store on Standard; coercing
      // the grant down meant an admin's All-in-One never stuck and the store
      // kept asking the vendor to upgrade.
      const effectivePackage = packageType;
      return {
        userPatch: {
          subscription_package: effectivePackage,
          subscription_expires: expires,
          subscription_start_date: vendor.subscription_start_date || new Date(nowMs).toISOString(),
          is_trial_active: false,
        },
        profilePatch: { subscription_package: effectivePackage, subscription_expires: expires },
        summary: `${effectivePackage} granted for ${months} month(s), expires ${expires}`,
      };
    }

    // Set the package exactly as chosen. Unlike grant_subscription (which adds a
    // term on top of today) this REPLACES the package, so a downgrade really
    // downgrades — and it takes an explicit expiry date instead of months.
    case 'set_package': {
      const packageType = input?.package_type;
      if (!VALID_PACKAGES.includes(packageType)) {
        return { error: 'Invalid package_type', status: 400 };
      }
      const rawExpires = input?.expires;
      let expires: string | null = null;
      if (rawExpires) {
        const t = new Date(rawExpires).getTime();
        if (!Number.isFinite(t)) return { error: 'expires must be a valid date', status: 400 };
        expires = new Date(t).toISOString();
      }
      const userPatch: any = {
        subscription_package: packageType,
        subscription_expires: expires,
        is_trial_active: false,
      };
      if (!vendor.subscription_start_date) {
        userPatch.subscription_start_date = new Date(nowMs).toISOString();
      }
      return {
        userPatch,
        profilePatch: { subscription_package: packageType, subscription_expires: expires },
        summary: `${packageType} set${expires ? ` until ${expires.slice(0, 10)}` : ' with no expiry'}`,
      };
    }

    default:
      return { error: 'Unknown action', status: 400 };
  }
}