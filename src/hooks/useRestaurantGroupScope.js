import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { groupScopeId } from '@/lib/restaurantGroup';

// Resolves the logged-in vendor's POOLING SCOPE for customer-owned data.
//
// Standalone vendors (no group_id) get their own user id back, which is exactly
// what every screen filtered by before — so nothing changes for them. Members of
// an admin-created Restaurant Group get the group id, so their CRM reads and
// writes land on the same customer records as their sibling stores.
//
// group_id comes from the vendor's own PublicVendorProfile row and is only ever
// set by the admin manageRestaurantGroup function; this hook merely reads it.
export default function useRestaurantGroupScope(vendorId) {
  const { data: profile } = useQuery({
    queryKey: ['vendor-group-profile', vendorId],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return Math.max(0, rows?.length) ? rows[0] : null;
    },
    enabled: !!vendorId,
    staleTime: 5 * 60 * 1000,
  });

  const groupId = String(profile?.group_id || '').trim();
  const scopeId = profile ? groupScopeId(profile) : (vendorId || '');

  return { profile, groupId, scopeId, isGrouped: !!groupId };
}