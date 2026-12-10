import React from 'react';
import { formatMoney, formatWindow } from '@/lib/businessDay';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';

function Section({ title, children }) {
  return (
    <div className="border border-gray-200 rounded-lg p-4">
      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">{title}</h4>
      {children}
    </div>
  );
}

function Row({ label, value, sub, tone }) {
  const toneClass = tone === 'danger' ? 'text-red-600' : tone === 'warning' ? 'text-amber-600' : 'text-gray-900';
  return (
    <div className="flex items-baseline justify-between py-1.5 border-b border-gray-100 last:border-0">
      <div>
        <span className="text-sm text-gray-600">{label}</span>
        {sub && <span className="ml-2 text-xs text-gray-400">{sub}</span>}
      </div>
      <span className={`text-sm font-semibold ${toneClass}`}>{value}</span>
    </div>
  );
}

function Growth({ pct }) {
  if (pct === undefined) return <span className="text-xs text-gray-400">vs last week —</span>;
  const up = pct >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs ${up ? 'text-green-600' : 'text-red-600'}`}>
      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {up ? '+' : ''}{pct.toFixed(1)}% vs last week
    </span>
  );
}

export default function DayEndSummary({ data }) {
  const { summary: s, currency, timezone, businessDayStart, businessDayEnd } = data;
  const h = s.headline;
  return (
    <div className="space-y-4">
      <div className="bg-gray-50 rounded-lg p-4">
        <p className="text-xs text-gray-500 mb-1">Business day window ({timezone})</p>
        <p className="text-sm font-medium text-gray-800">{formatWindow(businessDayStart, businessDayEnd, timezone)}</p>
      </div>

      {/* Headline */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Total revenue</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{formatMoney(currency, h.totalRevenue)}</p>
          <div className="mt-1"><Growth pct={h.comparison.revenueGrowthPct} /></div>
        </div>
        <div className="border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Total orders</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{h.totalOrders}</p>
          <div className="mt-1"><Growth pct={h.comparison.ordersGrowthPct} /></div>
        </div>
        <div className="border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Avg order value</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{formatMoney(currency, h.avgOrderValue)}</p>
          <div className="mt-1"><Growth pct={h.comparison.avgGrowthPct} /></div>
        </div>
      </div>

      {/* Channels */}
      <Section title="Orders by channel">
        {s.channels.map((c) => (
          <Row key={c.key} label={`${c.label}${c.available ? '' : ' (not tracked)'}`} value={`${c.count} · ${formatMoney(currency, c.revenue)}`} sub={c.revenuePct ? `${c.revenuePct.toFixed(0)}%` : ''} />
        ))}
        <div className="mt-3 pt-3 border-t border-gray-200 text-sm text-gray-600">
          <strong>Direct revenue:</strong> {formatMoney(currency, s.directVsAggregator.directRevenue)}
          <span className="mx-2 text-gray-300">|</span>
          <strong>Commission saved on direct:</strong> {formatMoney(currency, s.directVsAggregator.commissionSaved)}
          <span className="block text-xs text-gray-400 mt-1">Computed vs a typical aggregator rate. Aggregator orders aren't separately tracked on the order record yet.</span>
        </div>
      </Section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Section title="Orders by fulfilment">
          <Row label="Delivery" value={s.fulfilment.delivery} />
          <Row label="Pickup" value={s.fulfilment.pickup} />
          <Row label="Dine-in" value={s.fulfilment.dine_in} />
        </Section>
        <Section title="Orders by status">
          <Row label="Completed" value={s.status.completed} />
          <Row label="Cancelled" value={s.status.cancelled} />
          <Row label="Refunded" value={s.status.refunded} />
          {s.status.inProgress > 0 && <Row label="In progress" value={s.status.inProgress} />}
        </Section>
      </div>

      {/* Cancelled / refunded detail */}
      {(s.status.cancelledList.length > 0 || s.status.refundedList.length > 0) && (
        <Section title="Cancelled & refunded orders">
          {s.status.cancelledList.map((o, i) => (
            <Row key={`c${i}`} label={`${o.order_number} · cancelled · ${o.customer_name}`} value={formatMoney(currency, o.amount)} sub={o.reason !== '—' ? o.reason : ''} tone="warning" />
          ))}
          {s.status.refundedList.map((o, i) => (
            <Row key={`r${i}`} label={`${o.order_number} · refunded · ${o.customer_name}`} value={formatMoney(currency, o.amount)} sub={o.reason !== '—' ? o.reason : ''} tone="danger" />
          ))}
        </Section>
      )}

      {/* Payments */}
      <Section title="Payments">
        {s.payments.map((p) => (
          <Row key={p.key} label={p.label} value={`${p.count} · ${formatMoney(currency, p.amount)}`} />
        ))}
        {Math.abs(s.paymentDiscrepancy) > 0.01 && (
          <div className="mt-3 flex items-center gap-2 bg-red-50 border border-red-200 rounded px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4" />
            Payments do not sum to revenue — off by {formatMoney(currency, s.paymentDiscrepancy)}.
          </div>
        )}
      </Section>

      {/* Deductions */}
      <Section title="Deductions">
        <Row label="Discounts" value={formatMoney(currency, s.deductions.discounts)} />
        <Row label="Refunds issued" value={formatMoney(currency, s.deductions.refundsIssued)} tone="danger" />
        <Row label="COD shortfalls (uncollected at delivery)" value={formatMoney(currency, s.deductions.codShortfalls || 0)} tone="warning" />
        <Row label="POS price overrides (value adjusted)" value={formatMoney(currency, s.deductions.overridesValue)} tone="warning" />
        <Row label="Delivery fees collected" value={formatMoney(currency, s.deductions.deliveryFees)} />
        <Row label="Taxes collected" value={formatMoney(currency, s.deductions.taxes)} />
        <Row label="Packaging fees" value={formatMoney(currency, s.deductions.packagingFees)} />
        <Row label="Other fees" value={formatMoney(currency, s.deductions.otherFees)} />
        <Row label="Tips collected (staff payout)" value={s.deductions.tips === null ? 'not tracked' : formatMoney(currency, s.deductions.tips)} />
        {s.deductions.couponCodes.length > 0 && (
          <div className="mt-2 text-xs text-gray-500">
            Coupons: {s.deductions.couponCodes.map((c) => `${c.code} (${formatMoney(currency, c.amount)})`).join(', ')}
          </div>
        )}
      </Section>

      {/* Top items */}
      <Section title="Top items by quantity">
        {s.topItems.length === 0 ? <p className="text-sm text-gray-400">No items sold.</p> :
          s.topItems.map((it, i) => (
            <Row key={i} label={`${i + 1}. ${it.name}`} value={`${it.qty} sold · ${formatMoney(currency, it.revenue)}`} />
          ))}
      </Section>

      {/* Unavailable items */}
      <Section title="Items unavailable at close">
        {s.unavailableItems.length === 0 ? <p className="text-sm text-gray-400">All items available.</p> :
          s.unavailableItems.map((it, i) => (
            <Row key={i} label={it.name} value={it.duration ? `${it.duration}` : 'marked off'} />
          ))}
        <p className="text-xs text-gray-400 mt-1">Snapshot of items switched off at close. Duration of out-of-stock is not yet tracked.</p>
      </Section>

      {/* Peak hours */}
      <Section title="Peak hours (orders per hour)">
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={s.peakHours.filter((h) => h.count > 0)}>
              <XAxis dataKey="hour" tick={{ fontSize: 10 }} tickFormatter={(h) => `${h}:00`} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#3B82F6" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>

      {/* Staff */}
      {s.staffRows.length > 0 && (
        <Section title="Staff">
          {s.staffRows.map((r, i) => (
            <Row key={i} label={`${r.name} (${r.role})`} value={`${r.orders} orders · ${formatMoney(currency, r.revenue)}`} sub={r.hours !== null ? `${r.hours}h scheduled` : ''} />
          ))}
        </Section>
      )}
    </div>
  );
}