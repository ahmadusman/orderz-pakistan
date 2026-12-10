import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import EmptyState from '@/components/dashboard/EmptyState';
import { Calendar } from 'lucide-react';

// Performance band, card 1 — "Revenue, last 7 days", two series: this week in
// series1, the same weekdays last week in seriesRef (a reference, never a
// competing identity). One y-axis, solid hairline grid, 11px muted axis labels.
// Direct-labels only this week's endpoint.
const AXIS = { fontSize: 11, fill: 'var(--vd-textMuted)' };

function compact(v) {
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return String(v);
}

export default function RevenueTrendCard({ data = [], currency, isRefreshing, className }) {
  const isEmpty = data.every(d => d.revenue === 0 && d.priorRevenue === 0);
  const lastIdx = data.length - 1;
  const endpoint = data[lastIdx];

  // Markers ≥8px (r4) with a 2px surface ring; only the endpoint carries a
  // direct label — never a number on every point.
  const renderDot = (props) => {
    const { cx, cy, index } = props;
    if (index !== lastIdx) {
      return <circle cx={cx} cy={cy} r={4} fill="var(--vd-series1)" stroke="var(--vd-card)" strokeWidth={2} />;
    }
    return (
      <g>
        <circle cx={cx} cy={cy} r={4} fill="var(--vd-series1)" stroke="var(--vd-card)" strokeWidth={2} />
        <text x={cx - 10} y={cy + 3.5} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--vd-text)">
          {compact(endpoint.revenue)}
        </text>
      </g>
    );
  };

  return (
    <div className={`vd-card p-5 ${className || ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="vd-h3">Revenue, last 7 days</h3>
          <p className="mt-0.5 text-xs text-vd-meta">Compared with the same days last week</p>
        </div>
        {/* Legend — the coloured mark carries identity, text stays in text tokens */}
        <div className="flex items-center gap-3 text-xs text-vd-body">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-vd-series1" />This week</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-vd-seriesRef" />Last week</span>
        </div>
      </div>

      {isEmpty ? (
        <div className="mt-2">
          <EmptyState icon={Calendar} title="No revenue yet" description="Your daily revenue will chart here once orders start coming in." />
        </div>
      ) : (
        // Refetch holds the previous render at reduced opacity — no skeleton
        // flash, no layout jump. The 220px container includes the axis band.
        <div className={`mt-3 h-[220px] transition-opacity ${isRefreshing ? 'opacity-60' : ''}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke="var(--vd-divider)" strokeDasharray="none" />
              <XAxis dataKey="date" tick={AXIS} axisLine={{ stroke: 'var(--vd-divider)' }} tickLine={false} dy={6} />
              <YAxis tick={AXIS} tickFormatter={compact} axisLine={false} tickLine={false} width={44} />
              <Tooltip
                cursor={{ stroke: 'var(--vd-border)' }}
                contentStyle={{ background: 'var(--vd-card)', border: '1px solid var(--vd-border)', borderRadius: 9, fontSize: 12, boxShadow: 'none', padding: '8px 10px' }}
                labelStyle={{ color: 'var(--vd-textMuted)', fontSize: 11, fontWeight: 600 }}
                itemStyle={{ color: 'var(--vd-textBody)' }}
              />
              <Line type="monotone" dataKey="priorRevenue" name="Last week" stroke="var(--vd-seriesRef)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: 'var(--vd-card)', strokeWidth: 2 }} />
              <Line type="monotone" dataKey="revenue" name="This week" stroke="var(--vd-series1)" strokeWidth={2} dot={renderDot} activeDot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}