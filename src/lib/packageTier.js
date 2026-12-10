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

/**
 * Claimed restaurants (admin-created listings claimed through the Claim flow)
 * are capped at the Standard package: even if their stored package reads
 * all_in_one, no All-in-One feature is ever available to them. Call this at
 * every tier-evaluation site that has the vendor record at hand.
 */
export function capClaimedPackage(pkg, isClaimed) {
  const tier = normalizePackage(pkg);
  return isClaimed && tier === 'all_in_one' ? 'standard' : tier;
}