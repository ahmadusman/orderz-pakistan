import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { AlertTriangle } from 'lucide-react';
import EmptyState from '@/components/dashboard/EmptyState';
import { ChartSkeleton, ListSkeleton } from '@/components/dashboard/Skeleton';
import RevenueTrendCard from './RevenueTrendCard';
import OrderDistributionCard from './OrderDistributionCard';
import TopItemsCard from './TopItemsCard';
import OrderSourceSplit from './OrderSourceSplit';
import CommissionSavingsCard from './CommissionSavingsCard';
import ReviewAnalyticsCard from '@/components/reviews/ReviewAnalyticsCard';
import ReportDownloads from './ReportDownloads';
import { comparisonWindows } from '@/lib/metricComparison';
import { orderFulfilment } from '@/lib/fulfilment';
import { parseRollover, parseInstant, businessDayWindow } from '@/lib/businessDay';
import { orderNetContribution } from '@/lib/revenue';

// Performance band — the former AnalyticsDashboardWidget split into separate
// cards. One shared paginated orders fetch feeds the three data cards
// (revenue trend, order distribution, top items). Each card keeps the exact
// plan gate it had before via the show* props, so hidden cards reflow out of
// the grid without leaving holes. Refetches hold the previous render at
// reduced opacity — no skeleton flash, no layout jump.

const SOURCE_PERIOD = { daily: 'today', weekly: 'week', monthly: 'month' };

export default function PerformanceBand({
  user, currency, period, menuItemCount, navigate, showAnalyticsCards, showReviews,
}) {
  const vendorId = user?.id;

  const { data: orders = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['analytics-orders', vendorId],
    queryFn: async () => {
      // Paginated — a single 500-row filter silently understates revenue for
      // vendors with more orders.
      const all = [];
      let skip = 0;
      while (skip < 5000) {
        const batch = await base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 500, skip);
        all.push(...batch);
        if (!batch || batch.length < 500) break;
        skip += 500;
      }
      return all;
    },
    enabled: !!vendorId && showAnalyticsCards,
    staleTime: 30 * 1000,
    ...visibilityPollOptions(60 * 1000),
  });

  const analytics = useMemo(() => {
    const now = new Date();
    const DAY = 86400000;
    const tz = user?.vendor_timezone || 'UTC';
    const rollover = parseRollover(user?.day_end_settings?.day_rollover_time || '04:00');
    // Canonical period window (vendor timezone + business-day rollover) — the
    // SAME window the KPI strip uses, so this band and the headline agree.
    // Timestamps go through parseInstant because the platform stores
    // created_date WITHOUT a trailing 'Z'; a raw new Date() reads it in the
    // viewer's local zone and shifts a late-UTC order onto the wrong calendar
    // day (a Toronto viewer saw a 01:54 UTC sale jump to "tomorrow" and vanish
    // from the revenue trend while still counting in the distribution).
    const cmpWin = comparisonWindows(period, 'weekday', tz, rollover, now);
    const inWin = (o, start, end) => {
      const t = parseInstant(o.created_date).getTime();
      return t >= start.getTime() && t < end.getTime();
    };
    const periodOrders = orders.filter(o => inWin(o, cmpWin.curStart, cmpWin.curEnd));

    // Revenue by day (last 7 days) vs the same weekday last week.
    const revenueByDay = [];
    const fmtDay = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric' });
    for (let i = 6; i >= 0; i--) {
      const win = businessDayWindow(new Date(now.getTime() - i * DAY), tz, rollover);
      const prior = businessDayWindow(new Date(now.getTime() - (i + 7) * DAY), tz, rollover);
      const dayOrders = orders.filter(o => inWin(o, win.start, win.end));
      const priorDayOrders = orders.filter(o => inWin(o, prior.start, prior.end));
      revenueByDay.push({
        date: fmtDay.format(win.start),
        revenue: Math.round(dayOrders.reduce((s, o) => s + orderNetContribution(o), 0)),
        priorRevenue: Math.round(priorDayOrders.reduce((s, o) => s + orderNetContribution(o), 0)),
      });
    }

    // Order types — every channel stays listed; zero-value ones render muted.
    // Every order lands in exactly ONE bucket, decided from the canonical
    // order_type. Dine-in is evaluated first: a till sale rung up for a seated
    // table (order_type 'counter' WITH a table_id) is a dine-in sale. Only
    // tab-less counter/kiosk sales land in Walk-in — the name POS gives these
    // customers everywhere else in the product. (Pickup used to count by the
    // derived mirror, so it overlapped Dine-in and Walk-in.)
    const typeBucket = (o) => {
      if (o.table_id || o.order_type === 'dine_in') return 'dine_in';
      if (o.order_type === 'counter' || o.order_type === 'kiosk') return 'walk_in';
      return orderFulfilment(o);
    };
    const ordersByType = [
      { name: 'Pickup', value: periodOrders.filter(o => typeBucket(o) === 'pickup').length },
      { name: 'Delivery', value: periodOrders.filter(o => typeBucket(o) === 'delivery').length },
      { name: 'Dine-in', value: periodOrders.filter(o => typeBucket(o) === 'dine_in').length },
      { name: 'Walk-in', value: periodOrders.filter(o => typeBucket(o) === 'walk_in').length },
    ];

    // Popular items with rank movement vs the same prior period.
    const itemCounts = {};
    const prevCounts = {};
    periodOrders.forEach(order => {
      (order?.items ?? []).forEach(item => {
        const itemName = item?.name || 'Unknown';
        itemCounts[itemName] = (itemCounts[itemName] || 0) + (item?.quantity || 1);
      });
    });
    const prevPeriodOrders = orders.filter(o => inWin(o, cmpWin.priorStart, cmpWin.priorEnd));
    prevPeriodOrders.forEach(order => {
      (order?.items ?? []).forEach(item => {
        const itemName = item?.name || 'Unknown';
        prevCounts[itemName] = (prevCounts[itemName] || 0) + (item?.quantity || 1);
      });
    });
    const prevRanked = Object.entries(prevCounts).sort((a, b) => b[1] - a[1]).map(([name], i) => ({ name, rank: i + 1 }));
    const popularItems = Object.entries(itemCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], i) => {
        const prev = prevRanked.find(p => p.name === name);
        return { name, count, rank: i + 1, prevRank: prev ? prev.rank : null };
      });

    return { revenueByDay, ordersByType, popularItems };
  }, [orders, period, user]);

  const refreshing = isFetching && !isLoading;

  return (
    <section className="mt-3" aria-label="Performance">
      {/* Band header */}
      <div className="flex flex-col">
        <h2 className="vd-h2">Performance</h2>
        <p className="text-[13px] text-vd-meta">Live metrics and insights</p>
      </div>

      {/* 3 columns ≥1280px · 2 ≥900px · 1 below. Spanning cards fall back to
          full width; below 1280px the reviews row also spans full so no empty
          cell is left beside it. */}
      <div className="mt-4 grid items-stretch gap-5 min-[900px]:grid-cols-2 min-[1280px]:grid-cols-3">
        {showAnalyticsCards && (isError ? (
          <div className="vd-card p-4 min-[900px]:col-span-2">
            <EmptyState icon={AlertTriangle} title="Couldn't load analytics" description="Your charts didn't load." action={{ label: 'Retry', onClick: refetch }} />
          </div>
        ) : isLoading ? (
          <>
            <div className="vd-card p-5 min-[900px]:col-span-2"><ChartSkeleton /></div>
            <div className="vd-card p-5"><ChartSkeleton /></div>
            <div className="vd-card p-5"><ListSkeleton rows={5} /></div>
          </>
        ) : (
          <>
            <RevenueTrendCard data={analytics.revenueByDay} currency={currency} isRefreshing={refreshing} className="min-[900px]:col-span-2" />
            <OrderDistributionCard data={analytics.ordersByType} isRefreshing={refreshing} />
            <TopItemsCard items={analytics.popularItems} menuItemCount={menuItemCount} />
          </>
        ))}

        {showAnalyticsCards && <OrderSourceSplit user={user} period={SOURCE_PERIOD[period] || 'week'} />}
        {showAnalyticsCards && <CommissionSavingsCard user={user} />}
        {showReviews && <ReviewAnalyticsCard user={user} navigate={navigate} className="min-[900px]:col-span-2 min-[1280px]:col-span-1" />}
        <ReportDownloads className="min-[900px]:col-span-2" />
      </div>
    </section>
  );
}