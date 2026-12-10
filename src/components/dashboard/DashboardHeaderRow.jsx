import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import SegmentedControl from './SegmentedControl';

// Section 1 of the dashboard main area. Left: date meta line with the live
// "Updated Ns ago" indicator (accent pulse dot) and the live-orders refresh
// button; the h1 welcome below. Right: the comparison-basis and range
// segmented controls — they drive the SAME period / compareMode state that
// TodayMetrics consumes (hoisted to VendorDashboard; no second source of
// truth). The row wraps below 900px.
function firstName(user) {
  const name = (user?.full_name || user?.vendor_store_name || '').trim();
  return name ? name.split(/\s+/)[0] : '';
}

export default function DashboardHeaderRow({
  user, period, onPeriodChange, compareMode, onCompareModeChange,
  lastUpdated, onRefresh, isRefreshing, showLive,
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!showLive) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [showLive]);

  const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const secsAgo = lastUpdated ? Math.max(0, Math.round((now - lastUpdated) / 1000)) : null;

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[13px] text-vd-meta">
          <span>{dateStr}</span>
          {showLive && secsAgo !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-vd-accent animate-pulse" />
                Updated {secsAgo}s ago
              </span>
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Refresh live orders"
                className="flex h-7 w-7 items-center justify-center rounded-vd-control text-vd-meta transition hover:bg-vd-muted hover:text-vd-body"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
        </div>
        <h1 className="mt-1 text-[26px] font-bold leading-tight text-vd-text">
          {firstName(user) ? `Welcome back, ${firstName(user)}` : 'Welcome back'}
        </h1>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <SegmentedControl
          ariaLabel="Comparison basis"
          value={compareMode}
          onChange={onCompareModeChange}
          options={[
            { value: 'weekday', label: 'vs weekday' },
            { value: 'previous', label: 'vs previous' },
          ]}
        />
        <SegmentedControl
          ariaLabel="Date range"
          value={period}
          onChange={onPeriodChange}
          options={[
            { value: 'daily', label: 'Today' },
            { value: 'weekly', label: 'Week' },
            { value: 'monthly', label: 'Month' },
          ]}
        />
      </div>
    </div>
  );
}