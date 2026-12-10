import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  computeSavings, resolveRates, periodWindowForSavings,
} from '@/lib/orderSources';
import { formatMoney } from '@/lib/businessDay';
import { useVendorOrders } from '@/hooks/useVendorOrders';
import CommissionSavingsBreakdown from './CommissionSavingsBreakdown';
import TruncatedWarning from './TruncatedWarning';

// Performance band, card 5 — Commission saved. The one card with its own
// surface: accent-tinted background + border tokens. The hero amount uses
// PROPORTIONAL figures (the dashboard root sets tabular globally — equal-width
// digits make a large standalone number look loose) and the accent token,
// which here is brand identity, not a data series. The breakdown dialog and
// the count-up, thresholds and period persistence are all unchanged.
const PERIODS = [
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
];

function packageMonthly(pkg) {
  if (pkg === 'all_in_one') return 149.99;
  if (pkg === 'standard') return 79.99;
  return 0;
}

function monthsSince(dateStr) {
  if (!dateStr) return 0;
  const start = new Date(dateStr).getTime();
  if (isNaN(start)) return 0;
  return Math.max(1, Math.round((Date.now() - start) / (30 * 86400000)));
}

// Counts up to `target` once per browser session, on first view only. Respects
// prefers-reduced-motion (jumps to final). `enabled` is false while the card
// is hidden so the one-shot session flag isn't consumed by a hidden render.
function useCountUp(target, enabled) {
  const [val, setVal] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (!enabled || target <= 0) { setVal(target); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setVal(target); return; }
    const sessionKey = 'commissionSavingsAnimated';
    if (sessionStorage.getItem(sessionKey)) { setVal(target); return; }
    sessionStorage.setItem(sessionKey, '1');
    const dur = 900;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(target * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, enabled]);
  return val;
}

export default function CommissionSavingsCard({ user }) {
  const [period, setPeriod] = useState(() => localStorage.getItem('commissionSavingsPeriod') || 'year');
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const { data: vendorOrders, isLoading } = useVendorOrders(user?.id);
  const orders = vendorOrders?.orders || [];

  const currency = user?.vendor_currency || 'USD';
  const pkg = user?.subscription_package || 'starter';
  const subscriptionMonthly = user?.subscription_monthly_amount != null
    ? user.subscription_monthly_amount
    : packageMonthly(pkg);
  const startDate = user?.subscription_start_date || user?.trial_end_date || user?.created_date;
  const onTrial = !!user?.is_trial_active
    || (user?.trial_end_date && new Date(user.trial_end_date) > new Date())
    || !subscriptionMonthly;

  const savings = useMemo(() => {
    if (!user || !orders.length) return null;
    const rates = resolveRates(user.aggregator_commission_rates);
    const tz = user.vendor_timezone || 'UTC';
    const monthsSubscribed = monthsSince(startDate);
    const w = periodWindowForSavings(period, tz, startDate);
    return computeSavings(orders, { ...w, rates, currency, subscriptionMonthly, period, monthsSubscribed });
  }, [orders, user, period, currency, subscriptionMonthly, startDate]);

  const canShow = !!savings && !onTrial && savings.directOrders >= 20 && savings.kept > 0;
  const animated = useCountUp(savings?.kept || 0, canShow);

  if (!user || isLoading || !canShow) return null;

  const periodLabel = period === 'month' ? 'this month' : period === 'year' ? 'this year' : 'all time';

  return (
    <div className="rounded-vd-card border border-vd-accentBorder bg-vd-accentSoft px-5 py-[18px]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="vd-h3">Commission saved</h3>
        <Select
          value={period}
          onValueChange={(p) => { setPeriod(p); localStorage.setItem('commissionSavingsPeriod', p); }}
        >
          <SelectTrigger className="h-8 w-auto rounded-vd-control border border-vd-accentBorder bg-vd-card px-2.5 text-xs font-medium text-vd-body">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <p className="mt-1.5 text-[13px] text-vd-body">You've kept an estimated</p>
      <p className="text-vd-accent" style={{ fontFeatureSettings: "'tnum' 0", fontSize: 30, fontWeight: 700, lineHeight: 1.2 }}>
        {formatMoney(currency, animated)}
      </p>
      <p className="mt-1 text-[13px] text-vd-body">
        by taking <span className="font-semibold">{savings.directOrders}</span> orders direct instead of through delivery apps {periodLabel}.
      </p>
      <p className="mt-1.5 text-xs text-vd-meta">
        Based on a {savings.appliedRate}% commission rate · after your {formatMoney(currency, savings.subscriptionCost)} subscription
      </p>
      <button
        onClick={() => setBreakdownOpen(true)}
        className="mt-1 text-xs font-semibold text-vd-accent hover:underline"
      >
        How we calculate this
      </button>
      <TruncatedWarning truncated={vendorOrders?.truncated} className="mt-3" />

      <CommissionSavingsBreakdown
        open={breakdownOpen}
        onOpenChange={setBreakdownOpen}
        user={user}
        savings={savings}
        period={period}
      />
    </div>
  );
}