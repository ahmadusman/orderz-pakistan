import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

// A vendor's active banners (Banner entity) for the Classic Design 1 menu.
// Read is public so the customer menu can load them. Positional filter
// (query, sort, limit) returns the records array directly.
export default function useVendorBanners(vendorId) {
  const { data = [] } = useQuery({
    queryKey: ['vendor-banners', vendorId],
    queryFn: () => base44.entities.Banner.filter(
      { vendor_id: vendorId, is_active: true },
      'sort_order',
      20,
    ),
    enabled: !!vendorId,
    staleTime: 60 * 1000,
  });

  return Array.isArray(data) ? data : [];
}