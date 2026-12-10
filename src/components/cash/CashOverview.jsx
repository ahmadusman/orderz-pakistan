import React from 'react';
import { formatMoney } from '@/lib/cashCompute';
import { Wallet, Users, Layers, AlertTriangle } from 'lucide-react';

// Compact headline for the Cash Management page: cash on hand split into
// drawer balances and rider floats outstanding, plus counts. Pure numbers come
// from the overview (computed in the backend from movements + orders).
export default function CashOverview({ overview, currency }) {
  const onHand = overview?.cashOnHand || { tillCash: 0, riderCash: 0, total: 0 };
  const openSessions = overview?.openSessions || [];
  const riders = overview?.riders || [];
  const holdingOvernight = riders.filter((r) => r.heldFromPreviousDays).length;

  const cards = [
    { label: 'Cash on hand', value: formatMoney(currency, onHand.total), icon: Wallet, sub: 'Drawer + rider floats' },
    { label: 'In tills', value: formatMoney(currency, onHand.tillCash), icon: Layers, sub: `${openSessions.length} open session${openSessions.length === 1 ? '' : 's'}` },
    { label: 'Rider floats', value: formatMoney(currency, onHand.riderCash), icon: Users, sub: `${riders.length} rider${riders.length === 1 ? '' : 's'}` },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{c.label}</p>
            <c.icon className="w-4 h-4 text-gray-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{c.value}</p>
          <p className="text-xs text-gray-500 mt-1">{c.sub}</p>
        </div>
      ))}
      {holdingOvernight > 0 && (
        <div className="md:col-span-3 flex items-center gap-2 px-4 py-2.5 rounded-xl border-l-4 border-l-amber-500 bg-amber-50/40 text-sm text-gray-700">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          {holdingOvernight} rider{holdingOvernight === 1 ? '' : 's'} holding cash from a previous business day.
        </div>
      )}
    </div>
  );
}