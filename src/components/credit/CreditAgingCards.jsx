import React from 'react';
import { Wallet, Clock, AlertTriangle, CalendarClock } from 'lucide-react';
import { formatMoney } from '@/lib/businessDay';

// Total receivables plus the aging split. The buckets come from the server
// (shared/customerCredit.ts) — this card only renders them, so the report and
// the statements can never disagree.
const BUCKETS = [
  { key: 'current', label: '0–30 days', tone: 'text-green-700', bg: 'bg-green-50 border-green-200', icon: Clock },
  { key: 'd30', label: '31–60 days', tone: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: CalendarClock },
  { key: 'd60', label: '61–90 days', tone: 'text-orange-700', bg: 'bg-orange-50 border-orange-200', icon: AlertTriangle },
  { key: 'd90', label: '90+ days', tone: 'text-red-700', bg: 'bg-red-50 border-red-200', icon: AlertTriangle },
];

export default function CreditAgingCards({ aging, totalCents, customersOwing, currency }) {
  const cents = (v) => formatMoney(currency, (Number(v) || 0) / 100);

  return (
    <div className="space-y-3">
      <div className="rounded-vd-card border border-vd-border bg-vd-surface p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-vd-meta">Total receivables</p>
          <p className="text-3xl font-bold text-vd-text mt-1">{cents(totalCents)}</p>
          <p className="text-xs text-vd-meta mt-1">
            {customersOwing || 0} {(customersOwing || 0) === 1 ? 'customer owes' : 'customers owe'} you money
          </p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
          <Wallet className="w-6 h-6 text-amber-700" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {BUCKETS.map((bucket) => {
          const Icon = bucket.icon;
          return (
            <div key={bucket.key} className={`rounded-vd-card border p-3 ${bucket.bg}`}>
              <div className="flex items-center gap-1.5">
                <Icon className={`w-3.5 h-3.5 ${bucket.tone}`} />
                <p className={`text-[11px] font-semibold ${bucket.tone}`}>{bucket.label}</p>
              </div>
              <p className={`text-lg font-bold mt-1 ${bucket.tone}`}>{cents(aging?.[bucket.key])}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}