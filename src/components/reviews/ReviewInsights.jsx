import React, { useMemo } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Stars } from './StarRating';

const STOP = new Set(['the','a','an','and','or','but','was','is','it','to','of','for','in','on','at','my','we','they','this','that','had','have','with','not','very','too','so','be','as','from','were','you','your','our','their','food','order','ordered','restaurant','just','really','got','were','good','bad','great','nice']);

// Insights live inside the Reviews screen, not the dashboard. Rating trend,
// average by item (min 5 ratings), by order source, by fulfilment type, and
// the most frequent words in negative reviews — no sentiment analysis.
export default function ReviewInsights({ reviews }) {
  const trend = useMemo(() => {
    const weeks = [];
    for (let i = 11; i >= 0; i--) {
      const start = new Date(); start.setDate(start.getDate() - i * 7 - 6); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 7);
      const wk = reviews.filter((r) => { const t = new Date(r.created_date); return t >= start && t < end; });
      weeks.push({ label: start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), avg: wk.length ? +(wk.reduce((s, r) => s + r.rating, 0) / wk.length).toFixed(2) : null });
    }
    return weeks;
  }, [reviews]);

  const byItem = useMemo(() => {
    const m = {};
    reviews.forEach((r) => (r.item_ratings || []).forEach((ir) => { m[ir.name] = m[ir.name] || { sum: 0, n: 0 }; m[ir.name].sum += ir.rating; m[ir.name].n++; }));
    return Object.entries(m).filter(([, v]) => v.n >= 5).map(([name, v]) => ({ name, avg: +(v.sum / v.n).toFixed(2), n: v.n })).sort((a, b) => a.avg - b.avg);
  }, [reviews]);

  const bySource = useMemo(() => group(reviews, (r) => r.order_source || 'unknown'), [reviews]);
  const byFulfilment = useMemo(() => group(reviews, (r) => r.fulfilment_type || 'unknown'), [reviews]);

  const words = useMemo(() => {
    const m = {};
    reviews.filter((r) => r.rating <= 3).forEach((r) => {
      (r.comment || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).forEach((w) => { if (w.length > 3 && !STOP.has(w)) m[w] = (m[w] || 0) + 1; });
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [reviews]);

  if (!reviews.length) return <p className="text-sm text-gray-400">No reviews yet to analyse.</p>;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h3 className="text-sm font-semibold mb-3">Rating trend (last 12 weeks)</h3>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" style={{ fontSize: 11 }} />
            <YAxis domain={[1, 5]} style={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="avg" stroke="#2563EB" strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <BreakdownCard title="Average by order source" rows={bySource} />
        <BreakdownCard title="Average by fulfilment type" rows={byFulfilment} />
      </div>
      {byItem.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h3 className="text-sm font-semibold mb-1">Average rating by item</h3>
          <p className="text-xs text-gray-400 mb-3">Items with fewer than 5 ratings are hidden.</p>
          <ResponsiveContainer width="100%" height={Math.max(120, byItem.length * 36)}>
            <BarChart data={byItem} layout="horizontal">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[1, 5]} style={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={110} style={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="avg" fill="#2563EB" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {words.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h3 className="text-sm font-semibold mb-3">Most frequent words in negative reviews (1-3★)</h3>
          <div className="flex flex-wrap gap-2">
            {words.map(([w, c]) => <span key={w} className="text-xs px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">{w} <span className="text-gray-400">{c}</span></span>)}
          </div>
        </div>
      )}
    </div>
  );
}

function group(reviews, keyFn) {
  const m = {};
  reviews.forEach((r) => { const k = keyFn(r); m[k] = m[k] || { sum: 0, n: 0 }; m[k].sum += r.rating; m[k].n++; });
  return Object.entries(m).map(([k, v]) => ({ name: k, avg: +(v.sum / v.n).toFixed(2), n: v.n }));
}

function BreakdownCard({ title, rows }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-semibold mb-3">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-gray-400">No data.</p> : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.name} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-gray-700 capitalize truncate">{r.name}</span>
              <span className="flex items-center gap-1.5 shrink-0"><Stars value={r.avg} size={13} /><span className="text-xs text-gray-400">{r.avg} · {r.n}</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}