import React from 'react';
import { formatMoney, formatDayLabel, formatWindow } from '@/lib/businessDay';
import { varianceTone, formatClosedAt } from '@/lib/dayEndHistory';
import { ChevronRight, AlertTriangle } from 'lucide-react';

// Pass C row tinting: neutral within tolerance, amber above, red for a large
// discrepancy — so a repeated shortfall on the same shift is visible at a glance.
const TONE = {
  neutral: { dot: 'bg-gray-300', text: 'text-gray-700', row: '' },
  warning: { dot: 'bg-amber-400', text: 'text-amber-700', row: 'bg-amber-50/60' },
  danger: { dot: 'bg-red-500', text: 'text-red-700', row: 'bg-red-50/70' },
};

export default function DayEndHistoryList({ records, onOpen }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Business day</th>
              <th className="text-right px-4 py-3">Net revenue</th>
              <th className="text-right px-4 py-3">Orders</th>
              <th className="text-right px-4 py-3">Cash variance</th>
              <th className="text-left px-4 py-3">Closed by</th>
              <th className="text-left px-4 py-3">Closed at</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {records.map((r) => {
              const c = r.cash_reconciliation || {};
              const tone = TONE[varianceTone(c)];
              return (
                <tr key={r.id} className={`cursor-pointer hover:bg-gray-50 ${tone.row}`} onClick={() => onOpen(r)}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{formatDayLabel(r.business_day_start, r.timezone)}</p>
                    <p className="text-xs text-gray-400">{formatWindow(r.business_day_start, r.business_day_end, r.timezone)}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-900">{formatMoney(r.currency, r.summary?.headline?.totalRevenue)}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{r.summary?.headline?.totalOrders ?? 0}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${tone.text}`}>
                      <span className={`w-2 h-2 rounded-full ${tone.dot}`} />
                      {formatMoney(r.currency, c.variance)}
                      {c.over_short && c.over_short !== 'none' && <span className="text-xs">({c.over_short})</span>}
                      {!c.withinTolerance && <AlertTriangle className="w-3.5 h-3.5" />}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{r.closed_by_name || '—'}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatClosedAt(r)}</td>
                  <td className="px-4 py-3 text-right"><ChevronRight className="w-4 h-4 text-gray-300 inline" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}