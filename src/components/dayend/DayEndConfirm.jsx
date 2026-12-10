import React from 'react';
import { formatMoney, formatDayLabel } from '@/lib/businessDay';
import { Lock } from 'lucide-react';

// Step 3 — confirm and freeze. Shows a compact recap and the close action.
export default function DayEndConfirm({ data, values }) {
  const { currency, timezone, businessDayStart, summary: s, cash } = data;
  const expected = cash.expectedCash;
  const opening = Number(values.opening_float) || 0;
  const counted = Number(values.counted_cash) || 0;
  const variance = counted - (expected + opening);
  return (
    <div className="space-y-4">
      <div className="bg-gray-50 rounded-lg p-4 space-y-2">
        <p className="text-sm font-semibold text-gray-800">{formatDayLabel(businessDayStart, timezone)}</p>
        <div className="flex justify-between text-sm"><span className="text-gray-600">Total revenue</span><span className="font-medium">{formatMoney(currency, s.headline.totalRevenue)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-gray-600">Total orders</span><span className="font-medium">{s.headline.totalOrders}</span></div>
        <div className="flex justify-between text-sm"><span className="text-gray-600">Expected cash</span><span className="font-medium">{formatMoney(currency, expected)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-gray-600">Counted cash</span><span className="font-medium">{formatMoney(currency, counted)}</span></div>
        <div className="flex justify-between text-sm pt-2 border-t border-gray-200"><span className="text-gray-600">Variance</span><span className="font-bold">{formatMoney(currency, variance)}</span></div>
        {values.closing_float && <div className="flex justify-between text-sm"><span className="text-gray-600">Closing float</span><span className="font-medium">{formatMoney(currency, Number(values.closing_float))}</span></div>}
      </div>
      <div className="flex items-start gap-2 text-xs text-gray-500 bg-amber-50 border border-amber-200 rounded p-3">
        <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span>Closing freezes this record. It can't be edited afterwards — corrections require a separate adjustment entry. Orders placed after this belong to the next business day.</span>
      </div>
    </div>
  );
}