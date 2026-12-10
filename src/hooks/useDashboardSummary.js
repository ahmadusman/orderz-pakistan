import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

// One shared dashboard-summary query for the whole vendor admin first screen.
// AlertsBlock, TodayMetrics, CashOnHandMetric and PrinterStatusIndicator all
// read from this — React Query dedupes them into a single backend call.
//
// Visibility-aware polling (the dashboard left on a background tab is the
// single biggest idle-load source):
//   - visible: 60s
//   - hidden:  5 minutes
//   - refetch immediately on focus (refetchOnWindowFocus)
//
// refetchIntervalInBackground is ON so the backed-off 5-min poll still runs
// when hidden. The Live Orders strip is NOT served by this hook — it keeps its
// own realtime + poll transport so a missed order never costs money.
export function useDashboardSummary(vendorId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['dashboard-summary', vendorId],
    queryFn: () => base44.functions.invoke('getDashboardSummary', { vendorId }).then((r) => r.data),
    enabled: !!vendorId && enabled,
    staleTime: 20 * 1000,
    refetchInterval: () => (typeof document !== 'undefined' && document.visibilityState === 'visible' ? 60 * 1000 : 5 * 60 * 1000),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
}