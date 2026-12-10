import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { computeReport, periodFromPreset, resolveRates } from '@/lib/orderSources';
import { formatMoney } from '@/lib/businessDay';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useVendorOrders } from '@/hooks/useVendorOrders';
import TruncatedWarning from './TruncatedWarning';

// Performance band, card 4 — Order sources: the direct-percentage hero figure
// (proportional digits — tabular makes a large standalone number look loose),
// an 8px stacked bar (series1 = direct, seriesRef = aggregator) with a 2px
// surface gap, and a legend carrying both percentages as text. The full
// breakdown lives on the Order Sources report. Same logic as the previous
// compact split: hidden figure thresholds, truncation warning and the
// "would have paid" estimate all preserved.
export default function OrderSourceSplit({ user: userProp, period = 'week' }) {
  // Resolve the effective vendor (own account, admin-viewing-as, or unclaimed
  // listing) so timezone/rollover/commission rates come from the right
  // restaurant. A userProp passed by the parent still takes precedence.
  const { effectiveUser } = useEffectiveVendor();
  const user = userProp || effectiveUser;

  const { data: vendorOrders, isLoading } = useVendorOrders(user?.id);
  const orders = vendorOrders?.orders || [];

  const { split, savings, appliedRate, ready } = useMemo(() => {
    if (!user || !orders.length) return { split: 0, savings: 0, appliedRate: 0, ready: false };
    const rates = resolveRates(user.aggregator_commission_rates);
    const currency = user.vendor_currency || 'USD';
    const tz = user.vendor_timezone || 'UTC';
    const rolloverTime = user.day_end_settings?.day_rollover_time || '04:00';
    const w = periodFromPreset(period, tz, rolloverTime);
    const r = computeReport(orders, { ...w, rates, currency });
    return {
      split: r.headline.directPct,
      savings: r.headline.savings,
      appliedRate: r.headline.appliedRate,
      ready: r.headline.directOrders >= 20,
    };
  }, [orders, user, period]);

  if (!user) return null;

  const currency = user.vendor_currency || 'USD';
  const pct = Math.round(split * 100);

  return (
    <div className="vd-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="vd-h3">Order sources</h3>
        <Link to="/OrderSources" className="flex items-center gap-1 text-[13px] font-semibold text-vd-accent hover:underline">
          Full report <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-3 h-3 animate-pulse rounded-vd-pill bg-vd-muted" />
      ) : orders.length === 0 ? (
        <p className="mt-3 text-[13px] text-vd-meta">Your direct vs aggregator split will appear here once orders come in.</p>
      ) : (
        <div className="mt-3">
          <TruncatedWarning truncated={vendorOrders?.truncated} className="mb-2" />

          {/* Hero figure — proportional figures, the word "direct" beside it */}
          <p className="flex items-baseline gap-1.5" style={{ fontFeatureSettings: "'tnum' 0" }}>
            <span className="text-[28px] font-bold leading-none text-vd-text">{pct}%</span>
            <span className="text-[13px] text-vd-meta">direct</span>
          </p>

          {/* 8px stacked bar — series1 direct, seriesRef aggregator, 2px surface gap */}
          <div className="mt-2.5 flex h-2 items-stretch overflow-hidden rounded-vd-pill">
            <div className="h-full" style={{ width: `${split * 100}%`, backgroundColor: 'var(--vd-series1)' }} />
            <div className="w-0.5 shrink-0 bg-vd-card" />
            <div className="h-full flex-1" style={{ backgroundColor: 'var(--vd-seriesRef)' }} />
          </div>

          {/* Legend — both percentages as text */}
          <div className="mt-2 flex items-center gap-3 text-xs text-vd-body">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-vd-series1" />Direct {pct}%</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-vd-seriesRef" />Aggregator {100 - pct}%</span>
          </div>

          {ready && (
            <p className="mt-3 flex items-start gap-1.5 border-t border-vd-divider pt-2.5 text-xs text-vd-body">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vd-accent" />
              <span>
                You would have paid an estimated <span className="font-semibold">{formatMoney(currency, savings)}</span> in aggregator commission this {period === 'today' ? 'day' : period === 'month' ? 'month' : 'week'} on these direct orders.
                <span className="text-vd-meta"> Est. at {appliedRate}%.</span>
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}