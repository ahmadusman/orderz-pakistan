import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

// A vendor's own Deals list (VendorDeal entity) — the promotions that are not a
// discounted menu item. Read is public so the customer menu can load it.
// Positional filter(query, sort, limit) returns the records array directly.
export default function useVendorDeals(vendorId) {
  const { data = [] } = useQuery({
    queryKey: ['vendor-deals', vendorId],
    queryFn: () => base44.entities.VendorDeal.filter(
      { vendor_id: vendorId, is_active: true },
      'sort_order',
      20,
    ),
    enabled: !!vendorId,
    staleTime: 60 * 1000,
  });

  return Array.isArray(data) ? data : [];
}