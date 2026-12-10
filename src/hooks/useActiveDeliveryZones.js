import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

/**
 * Fetches the vendor's active named delivery zones (multi-zone delivery).
 * Shared by WebMenu and CustomerMenu: both used to run their own plain
 * DeliveryZone.filter effect, so the phone-width web path (CustomerMenu
 * mounted inside WebMenu) fired the request twice. One react-query key
 * dedupes them into a single network call wherever they are co-mounted.
 *
 * Returns the standard react-query result; consumers read .data (array of
 * zones, [] before load).
 */
export function useActiveDeliveryZones(vendorId, enabled = true) {
  return useQuery({
    queryKey: ['active-delivery-zones', vendorId],
    queryFn: async () => {
      const page = await base44.entities.DeliveryZone.filter({ vendor_id: vendorId, is_active: true });
      return page.items || [];
    },
    enabled: enabled && !!vendorId,
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}