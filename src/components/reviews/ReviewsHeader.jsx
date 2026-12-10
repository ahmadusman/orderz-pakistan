import React from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Stars } from './StarRating';
import { comparisonWindows, accountAgeDays } from '@/lib/metricComparison';
import { parseRollover } from '@/lib/businessDay';

// Header summary: average rating for the period, total, distribution across
// 1-5, and change vs the previous period (weekday-matched, shared utility).
export default function ReviewsHeader({ reviews, period, onPeriodChange, user }) {
  const now = new Date();
  const rollover = parseRollover(user?.day_end_settings?.day_rollover_time || '04:00');
  const tz = user?.vendor_timezone || 'UTC';
  const w = comparisonWindows(period, 'weekday', tz, rollover, now);
  const inWin = (r, t0, t1) => { const t = new Date(r.created_date).getTime(); return t >= t0 && t < t1; };
  const cur = reviews.filter((r) => inWin(r, w.curStart.getTime(), w.curEnd.getTime()));
  const prior = reviews.filter((r) => inWin(r, w.priorStart.getTime(), w.priorEnd.getTime()));
  const curAvg = cur.length ? cur.reduce((s, r) => s + r.rating, 0) / cur.length : 0;
  const priorAvg = prior.length ? prior.reduce((s, r) => s + r.rating, 0) / prior.length : 0;
  const dist = [1, 2, 3, 4, 5].map((n) => reviews.filter((r) => r.rating === n).length);
  const total = reviews.length;
  const maxDist = Math.max(1, ...dist);
  const suppressed = accountAgeDays(user?.created_date, now) < 7 || prior.length === 0;
  const delta = prior.length ? curAvg - priorAvg : null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-3xl font-bold text-gray-900">{total ? curAvg.toFixed(1) : '—'}</span>
            <Stars value={curAvg} size={20} />
          </div>
          <p className="text-xs text-gray-500 mt-1">{cur.length} {cur.length === 1 ? 'review' : 'reviews'} this {period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month'}{total ? ` · ${total} all-time` : ''}</p>
          {!suppressed && delta !== null && (
            <p className={`text-xs mt-1 font-medium ${delta > 0.05 ? 'text-green-600' : delta < -0.05 ? 'text-red-500' : 'text-gray-400'}`}>
              {delta > 0.05 ? '↑' : delta < -0.05 ? '↓' : '→'} {delta > 0 ? '+' : ''}{delta.toFixed(1)} {w.label}
            </p>
          )}
        </div>
        <Tabs value={period} onValueChange={onPeriodChange}>
          <TabsList>
            <TabsTrigger value="daily">Today</TabsTrigger>
            <TabsTrigger value="weekly">Week</TabsTrigger>
            <TabsTrigger value="monthly">Month</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {total > 0 && (
        <div className="mt-4 space-y-1.5">
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="flex items-center gap-2 text-xs">
              <span className="w-3 text-gray-500">{n}</span>
              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(dist[n - 1] / maxDist) * 100}%` }} />
              </div>
              <span className="w-6 text-right text-gray-400 tabular-nums">{dist[n - 1]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}