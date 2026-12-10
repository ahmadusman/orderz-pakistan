import React from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import EmptyState from '@/components/dashboard/EmptyState';
import { Clock } from 'lucide-react';

// Performance band, card 2 — order distribution donut. Fixed series
// assignment: Pickup series1 · Delivery series2 · Dine-in series3 ·
// Walk-in seriesRef (tab-less till sales in the reference neutral — the
// theme's identity marks are exactly series1-3, so the fourth bucket takes
// the quiet neutral). A 2px surface stroke separates adjacent segments (the
// gap, not a border). The legend carries every channel's count + percentage
// as text — that visible text is what relieves the low-contrast marks.
// Zero-value channels stay listed in muted rather than vanishing.
const SERIES = ['var(--vd-series1)', 'var(--vd-series2)', 'var(--vd-series3)', 'var(--vd-seriesRef)'];

export default function OrderDistributionCard({ data = [], isRefreshing }) {
  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <div className="vd-card p-5">
      <h3 className="vd-h3">Order distribution</h3>

      {total === 0 ? (
        <div className="mt-2">
          <EmptyState icon={Clock} title="No orders yet" description="The split appears once you take your first." />
        </div>
      ) : (
        <div className={`mt-3 flex items-center gap-5 transition-opacity ${isRefreshing ? 'opacity-60' : ''}`}>
          {/* Donut — sized with its label band inside the card */}
          <div className="h-[150px] w-[150px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={72}
                  stroke="var(--vd-card)"
                  strokeWidth={2}
                >
                  {data.map((entry, i) => (
                    <Cell key={entry.name} fill={SERIES[i]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: 'var(--vd-card)', border: '1px solid var(--vd-border)', borderRadius: 9, fontSize: 12, boxShadow: 'none', padding: '8px 10px' }}
                  labelStyle={{ color: 'var(--vd-textMuted)', fontSize: 11, fontWeight: 600 }}
                  itemStyle={{ color: 'var(--vd-textBody)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend at the right — one row per channel with count + percentage */}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {data.map((d, i) => (
              <div key={d.name} className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-sm ${d.value === 0 ? 'opacity-40' : ''}`}
                  style={{ backgroundColor: SERIES[i] }}
                />
                <span className={`min-w-0 flex-1 truncate text-[13px] ${d.value === 0 ? 'text-vd-meta' : 'text-vd-body'}`}>
                  {d.name}
                </span>
                <span className={`shrink-0 text-xs ${d.value === 0 ? 'text-vd-meta' : 'text-vd-body'}`}>
                  {d.value} · {Math.round((d.value / total) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}