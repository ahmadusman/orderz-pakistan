import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useDashboardSummary } from '@/hooks/useDashboardSummary';
import { useCashOverview } from '@/hooks/useCashData';
import { compareDashboardMetrics } from '@/lib/metricComparison';
import { businessDayWindow, formatMoney, formatDayLabel, parseRollover } from '@/lib/businessDay';
import Skeleton from '@/components/dashboard/Skeleton';
import { Button } from '@/components/ui/button';
import { ShoppingBag, DollarSign, Undo2, Wallet, Bike } from 'lucide-react';

// Today — the money snapshot of the current trading day. All figures share the
// rollover-aware business-day window (same math as the dashboard metrics and
// Day End), so a late-night sale lands on the correct day everywhere.
export default function MoneyToday({ user, onGoTab }) {
  const vendorId = user?.id;
  const currency = user?.vendor_currency || 'USD';
  const tz = user?.vendor_timezone || 'UTC';
  const rollover = user?.day_end_settings?.day_rollover_time || '04:00';

  const { data: summary, isLoading } = useDashboardSummary(vendorId);
  const { data: overview } = useCashOverview(vendorId);

  const window = useMemo(
    () => businessDayWindow(new Date(), tz, parseRollover(rollover)),
    [tz, rollover]
  );

  const { data: refunds = [] } = useQuery({
    queryKey: ['money-today-refunds', vendorId],
    queryFn: () => base44.entities.Refund.filter(
      { vendor_id: vendorId, status: 'succeeded' },
      '-created_date',
      200
    ),
    enabled: !!vendorId,
    staleTime: 60 * 1000,
  });

  const metrics = useMemo(() => {
    if (!summary) return null;
    const result = compareDashboardMetrics({
      orders: summary.orders || [],
      customers: summary.customers || [],
      preset: 'daily',
      tz,
      rolloverTime: rollover,
      createdDate: user.created_date,
    });
    return result.metrics;
  }, [summary, tz, rollover, user.created_date]);

  // Refunds issued within the current business day.
  const refundsToday = useMemo(() => {
    if (!window?.start) return [];
    const start = new Date(window.start).getTime();
    return refunds.filter((r) => {
      const bds = r.business_day_start ? new Date(r.business_day_start).getTime() : null;
      const issued = r.issued_at ? new Date(r.issued_at).getTime() : null;
      return (bds !== null && Math.abs(bds - start) < 60 * 1000) || (issued !== null && issued >= start);
    });
  }, [refunds, window]);

  if (isLoading) {
    return <div className="p-4 md:p-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" />
    </div>;
  }

  const revenue = metrics?.revenue?.current ?? 0;
  const orderCount = metrics?.orders?.current ?? 0;
  const refundedToday = refundsToday.reduce((s, r) => s + (r.amount || 0), 0);
  const onHand = summary?.cashOnHand || { tillCash: 0, riderCash: 0, total: 0 };
  const openSessions = summary?.openSessionCount || 0;
  const riderOutstanding = (overview?.riders || []).reduce((s, r) => s + (r.outstanding || 0), 0);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Today</h1>
        <p className="text-sm text-gray-500">
          Trading day {window?.start ? formatDayLabel(window.start, tz) : ''} — revenue, cash and rider float for the current business day.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Tile icon={DollarSign} label="Revenue (today)" value={formatMoney(currency, revenue)} tone="text-gray-900" />
        <Tile icon={ShoppingBag} label="Orders (today)" value={String(orderCount)} tone="text-gray-900" />
        <Tile icon={Undo2} label="Refunded (today)" value={formatMoney(currency, refundedToday)} tone={refundedToday > 0 ? 'text-red-600' : 'text-gray-900'} />
        <Tile icon={Wallet} label="Cash on hand" value={formatMoney(currency, onHand.total)}
          sub={`${formatMoney(currency, onHand.tillCash)} in tills · ${openSessions} open session${openSessions === 1 ? '' : 's'}`} tone="text-gray-900" />
        {riderOutstanding > 0 && (
          <Tile icon={Bike} label="Outstanding with riders" value={formatMoney(currency, riderOutstanding)} tone="text-amber-700" />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onGoTab('cash')}><Wallet className="w-4 h-4 mr-2" /> Open Cash</Button>
        <Button variant="outline" onClick={() => onGoTab('day_end')}><span className="text-sm">Run Day End</span></Button>
        <Button variant="outline" onClick={() => onGoTab('audits')}><Undo2 className="w-4 h-4 mr-2" /> Refunds &amp; Cancellations</Button>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, tone = '' }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{label}</p>
        <Icon className="w-4 h-4 text-gray-400" />
      </div>
      <p className={`mt-2 text-2xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}