/**
 * Normalize any subscription_package value (including legacy tiers from the
 * old 5-tier model) into the current 3-tier model: starter | standard | all_in_one.
 *
 * Legacy mapping:
 *   - standard_plus / prime          -> standard   (core paid features)
 *   - prime_plus / all_in_one        -> all_in_one (premium modules)
 *   - starter / null / unknown       -> starter
 *
 * Use this everywhere package gating is evaluated so vendors on legacy
 * stored values aren't wrongly locked out of features they paid for.
 */
export function normalizePackage(pkg) {
  if (!pkg) return 'starter';
  const p = String(pkg).toLowerCase().replace(/[-\s]/g, '_');
  if (p === 'all_in_one' || p === 'allinone' || p === 'all_in_one_package' || p === 'prime_plus' || p === 'prime+' || p === 'enterprise' || p === 'ent') return 'all_in_one';
  if (p === 'standard' || p === 'standard_plus' || p === 'std' || p === 'std+' || p === 'prime' || p === 'plus') return 'standard';
  return 'starter';
}

export function isStandardOrHigher(pkg) {
  return normalizePackage(pkg) !== 'starter';
}

export function isAllInOneTier(pkg) {
  return normalizePackage(pkg) === 'all_in_one';
}

// NOTE: there is deliberately NO claimed-listing cap any more. Claiming a
// listing already STARTS it on Standard (claimRestaurant writes it), but the
// old permanent cap then silently knocked any later All-in-One grant back to
// Standard — so an admin could set All-in-One and the store kept asking the
// vendor to upgrade. The stored package is now the single source of truth.