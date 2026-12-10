// Claim status of a restaurant listing.
//
// A listing can be pre-built by an admin (see PublicVendorProfile.claim_status)
// and not yet claimed by its owner. Such a listing is a menu preview only: the
// owner has no account, so no order can ever be accepted, paid or fulfilled.
// Every ordering surface reads THIS one predicate so mobile and web can never
// disagree about it.

export const UNCLAIMED_ORDERING_MESSAGE =
  "This restaurant hasn't claimed its page yet — online ordering is currently unavailable.";

/** True when the listing is a pre-built page its owner has not claimed yet. */
export function isUnclaimedListing(profile) {
  return profile?.claim_status === 'unclaimed';
}