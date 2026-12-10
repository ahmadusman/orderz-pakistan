import React from 'react';
import { formatMoney } from '@/lib/cashCompute';
import { Banknote, CreditCard, Globe, HelpCircle } from 'lucide-react';

// Headline "Cash in today" = money PHYSICALLY handed over today (till cash +
// COD cash, less cash still out with riders) — the same figure Day End's cash
// line computes. Card, online and other settles are shown separately below so
// the vendor sees the day's whole take without any of it inflating "cash".
export default function CashTodayCard({ cashToday, currency }) {
  const t = cashToday || { expected: 0, cash: 0, card: 0, online: 0, other: 0 };
  const parts = [
    { label: 'Cash', value: t.cash, icon: Banknote, tone: 'text-gray-900 font-semibold' },
    { label: 'Card', value: t.card, icon: CreditCard, tone: 'text-gray-600' },
    { label: 'Online', value: t.online, icon: Globe, tone: 'text-gray-600' },
  ];
  if ((t.other || 0) > 0) {
    parts.push({ label: 'Other', value: t.other, icon: HelpCircle, tone: 'text-gray-500' });
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Cash in today</p>
        <Banknote className="w-4 h-4 text-gray-400" />
      </div>
      <p className="mt-2 text-3xl font-bold text-gray-900">{formatMoney(currency, t.expected)}</p>
      <p className="text-xs text-gray-500 mt-1">Money physically handed over — till cash and rider COD, less cash still out with riders.</p>
      <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map((p) => (
          <span key={p.label} className={`inline-flex items-center gap-1.5 ${p.tone}`}>
            <p.icon className="w-3.5 h-3.5 text-gray-400" />
            {p.label} {formatMoney(currency, p.value)}
          </span>
        ))}
      </div>
    </div>
  );
}