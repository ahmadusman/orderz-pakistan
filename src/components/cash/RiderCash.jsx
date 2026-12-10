import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/cashCompute';
import { toast } from '@/lib/dialogs';
import EmptyState from '@/components/dashboard/EmptyState';
import { Bike, AlertTriangle } from 'lucide-react';
import RiderSettleDialog from './RiderSettleDialog';

// Rider cash settlement panel. Each rider shows expected (from COD orders),
// returned, outstanding and a status. Shortfalls are never auto-written-off;
// the vendor settles partial or full and can write off a remainder only with a
// reason. Riders holding cash from a previous business day are flagged.
export default function RiderCash({ overview, currency, mutations }) {
  const [settle, setSettle] = useState(null);
  const riders = overview?.riders || [];
  const openSessions = overview?.openSessions || [];

  const handleSettle = async (payload) => {
    try {
      const res = await mutations.settleRider.mutateAsync(payload);
      toast.success(`Settled ${formatMoney(currency, payload.amount_returned)} from ${res.rider.name}`);
      setSettle(null);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not settle rider'); }
  };

  return (
    <div className="space-y-4">
      {riders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <EmptyState icon={Bike} title="No rider cash yet" description="Assign COD delivery orders to riders to start tracking rider floats." />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Rider</th>
                <th className="text-right px-4 py-2">Deliveries</th>
                <th className="text-right px-4 py-2">Expected</th>
                <th className="text-right px-4 py-2">Returned</th>
                <th className="text-right px-4 py-2">Outstanding</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {riders.map((r) => {
                const outstandingTone = r.outstanding > 0.01 ? 'text-gray-900 font-semibold' : 'text-gray-500';
                const overLimit = r.overLimit;
                const overnight = r.heldFromPreviousDays;
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2">
                      <p className="font-medium text-gray-900">{r.name}</p>
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {overnight && <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded"><AlertTriangle className="w-3 h-3" /> overnight cash</span>}
                        {overLimit && <span className="text-[11px] text-red-700 bg-red-50 px-1.5 py-0.5 rounded">over float limit</span>}
                      </div>
                    </td>
                    <td className="text-right px-4 py-2 text-gray-600">{r.deliveries}</td>
                    <td className="text-right px-4 py-2">{formatMoney(currency, r.expected)}</td>
                    <td className="text-right px-4 py-2">{formatMoney(currency, r.returned)}</td>
                    <td className={`text-right px-4 py-2 ${outstandingTone}`}>{formatMoney(currency, r.outstanding)}</td>
                    <td className="px-4 py-2 text-right">
                      <Button size="sm" variant="outline" disabled={r.outstanding <= 0.01} onClick={() => setSettle(r)}>Settle</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {settle && <RiderSettleDialog open rider={settle} openSessions={openSessions} currency={currency} onConfirm={handleSettle} onClose={() => setSettle(null)} />}
    </div>
  );
}