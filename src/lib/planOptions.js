// Shared helpers for every admin surface that lets an admin SET or DISPLAY a
// vendor's subscription_package. Sourced entirely from the plan definition
// object (src/lib/plans via vendorNav) so no admin UI can offer a plan id or
// price that contradicts the canonical pricing.
//
// The only values an admin may WRITE to subscription_package are the normalized
// tier ids below — the same values normalizePackage() emits and vendorNav
// TIER_RANK keys on — so a stored value round-trips through gating with no
// mapping. Legacy stored values (standard_plus / prime / prime_plus / …) are
// handled at read time by normalizePackage and are never re-offered.

import { getPlanByTier } from '@/lib/vendorNav';
import { normalizePackage } from '@/lib/packageTier';
import { PLANS_BY_ID } from '@/lib/plans';

export const CANONICAL_PACKAGE_IDS = ['starter', 'standard', 'all_in_one'];

// Options for a <Select> that sets subscription_package.
// Each option carries the canonical plan name + annual price (from the plan
// object) so the label can show "All-in-One · CAD 959.88/yr" without hardcoding.
export function planSelectOptions() {
  return CANONICAL_PACKAGE_IDS.map((tier) => {
    const plan = getPlanByTier(tier);
    return {
      value: tier,
      label: plan?.name || tier,
      priceMonthlyAnnual: plan?.priceMonthlyAnnual,
      annualTotal: plan?.annualTotal,
      priceMonthly: plan?.priceMonthly,
    };
  });
}

// Reject any subscription_package write that is not exactly a canonical tier.
export function isValidSubscriptionPackage(pkg) {
  return CANONICAL_PACKAGE_IDS.includes(pkg);
}

// Display name for ANY stored value (canonical or legacy) — traces to the plan
// object via normalizePackage + getPlanByTier. Never returns a legacy label.
export function packageDisplayName(pkg) {
  const plan = getPlanByTier(normalizePackage(pkg));
  if (plan?.name) return plan.name;
  // No resolvable package (e.g. every package deactivated): name the BASE tier
  // from the built-in catalog. 'Starter' is a retired label no plan carries.
  return PLANS_BY_ID.starter?.name || '';
}

// Annual subscription price (from the plan object) for any stored package value.
export function packageAnnualPrice(pkg) {
  return getPlanByTier(normalizePackage(pkg))?.annualTotal || 0;
}