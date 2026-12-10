import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import KpiStrip from './KpiStrip';
import { MetricsSkeleton } from './Skeleton';
import EmptyState from './EmptyState';
import { compareDashboardMetrics } from '@/lib/metricComparison';
import { formatMoney } from '@/lib/businessDay';
import { useDashboardSummary } from '@/hooks/useDashboardSummary';
import { AlertTriangle } from 'lucide-react';
import TruncatedWarning from './TruncatedWarning';
import { createPageUrl } from '@/utils';

// Unified KPI strip (dashboard section 4). The period + comparison-basis
// controls now live in the page header and arrive as props — the same states
// the header drives (single source of truth; this component never sets
// them). Reads the shared dashboard-summary order/customer/cash set, and
// compareDashboardMetrics stays the single comparison implementation.
export default function TodayMetrics({ vendorId, currency = 'PKR', period, compareMode = 'weekday', user }) {
  const navigate = useNavigate();
  const { data: summary, isLoading: loading, isError, refetch } = useDashboardSummary(vendorId);
  const orders = summary?.orders || [];
  const customers = summary?.customers || [];

  const result = useMemo(() => {
    if (!user || !summary) return null;
    return compareDashboardMetrics({
      orders, customers, preset: period, mode: compareMode,
      tz: user.vendor_timezone || 'UTC',
      rolloverTime: user.day_end_settings?.day_rollover_time || '04:00',
      createdDate: user.created_date,
    });
  }, [summary, orders, customers, period, compareMode, user]);

  const cells = useMemo(() => {
    if (!result) return null;
    const { metrics } = result;
    const onHand = summary?.cashOnHand || { tillCash: 0, riderCash: 0, total: 0 };
    return [
      { label: 'Orders', value: metrics.orders.current, cmp: metrics.orders },
      { label: 'Revenue', value: formatMoney(currency, metrics.revenue.current), cmp: metrics.revenue },
      { label: 'New customers', value: metrics.newCustomers.current, cmp: metrics.newCustomers },
      { label: 'Avg order value', value: formatMoney(currency, metrics.aov.current), cmp: metrics.aov },
      {
        label: 'Cash on hand',
        value: formatMoney(currency, onHand.total),
        sub: `${formatMoney(currency, onHand.tillCash)} in tills · ${formatMoney(currency, onHand.riderCash)} with riders`,
        muted: true,
        onClick: () => navigate(`${createPageUrl('Money')}?tab=cash`),
      },
    ];
  }, [result, summary, currency, navigate]);

  if (isError) {
    return (
      <div className="vd-card p-4">
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load metrics"
          description="Your dashboard data didn't load."
          action={{ label: 'Retry', onClick: refetch }}
        />
      </div>
    );
  }
  if (loading) return <MetricsSkeleton />;
  if (!cells) return null;

  return (
    <div className="space-y-3">
      <KpiStrip cells={cells} />
      <TruncatedWarning truncated={summary?.truncated} />
    </div>
  );
}