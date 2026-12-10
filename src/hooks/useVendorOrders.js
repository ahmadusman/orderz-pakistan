import { useQuery } from '@tanstack/react-query';
import { fetchAllVendorOrders } from '@/lib/orderFetch';

// One shared, paginated fetch of the vendor's full order history. The Order
// Sources report, the dashboard OrderSourceSplit card and the CommissionSavings
// card all need the raw order set — arbitrary period windows, custom date ranges
// and the trend / new-vs-returning charts are recomputed client-side from it, so
// moving the aggregation server-side would re-page thousands of orders on every
// period change. React Query dedupes these consumers onto a SINGLE cache entry,
// so a 3,000-order vendor renders with one set of paged round-trips instead of
// three independent ones (the "24 queries for one render" problem).
//
// Figures still reconcile exactly with Day End / Analytics / the Dashboard
// because the downstream computeReport / computeSavings use the canonical
// orderNetContribution from @/lib/revenue — pinned by tests/revenueConsistency.
//
// This is a heavy fetch, so it does NOT poll. It stays fresh via staleTime + the
// shared visibility-aware refetch-on-focus that the rest of the admin uses.
export function useVendorOrders(vendorId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['vendor-orders-all', vendorId],
    queryFn: () => fetchAllVendorOrders(vendorId),
    enabled: !!vendorId && enabled,
    staleTime: 60 * 1000,
  });
}