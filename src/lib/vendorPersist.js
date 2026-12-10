import { base44 } from '@/api/base44Client';

/**
 * Persist vendor-profile fields to the correct record depending on who the
 * current viewer is operating as:
 * - Admin viewing an unclaimed listing -> update the PublicVendorProfile
 * - Admin viewing a claimed vendor      -> update that vendor's User record
 * - Vendor editing their own store      -> updateMe
 *
 * `effectiveUser` is the object returned by useEffectiveVendor().
 */
export async function persistVendorData(effectiveUser, data) {
  if (effectiveUser?._is_unclaimed_listing) {
    return base44.entities.PublicVendorProfile.update(effectiveUser._profile_id, data);
  }
  const adminViewingAs = localStorage.getItem('admin_viewing_as');
  if (adminViewingAs && effectiveUser?.id && effectiveUser.role !== 'admin') {
    return base44.entities.User.update(effectiveUser.id, data);
  }
  return base44.auth.updateMe(data);
}