import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { formatMoney } from '@/lib/businessDay';
import CommissionRatesDialog from '@/components/ordersources/CommissionRatesDialog';

// Plain, auditable view of the savings arithmetic so a vendor can reproduce it
// against their own records. Every assumption (rate, subscription) is visible.
function Row({ label, value, action, strong }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-vd-body flex items-center">{label}{action}</span>
      <span className={strong ? 'font-bold text-vd-text text-base' : 'font-medium text-vd-text'}>{value}</span>
    </div>
  );
}

export default function CommissionSavingsBreakdown({ open, onOpenChange, user, savings, period }) {
  const [ratesOpen, setRatesOpen] = useState(false);
  if (!savings) return null;
  const currency = savings.currency;
  const periodNoun = period === 'month' ? 'this month' : period === 'year' ? 'this year' : 'all time';

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>How your commission saved is calculated</DialogTitle>
            <DialogDescription>
              {periodNoun.charAt(0).toUpperCase() + periodNoun.slice(1)} — derived from your direct orders only.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-0.5 text-sm">
            <Row label={`Direct orders ${periodNoun}`} value={savings.directOrders} />
            <Row label="Direct order value" value={formatMoney(currency, savings.directSubtotal)} />
            <Row
              label="Commission rate applied"
              value={`${savings.appliedRate}%`}
              action={
                <button onClick={() => setRatesOpen(true)} className="text-vd-accent hover:underline text-xs font-medium ml-2">
                  Change
                </button>
              }
            />
            <Row label="Commission you would have paid" value={formatMoney(currency, savings.commissionWouldHavePaid)} />
            <Row label="Your OrderFlow subscription" value={`− ${formatMoney(currency, savings.subscriptionCost)}`} />
            <div className="border-t border-vd-divider my-2" />
            <Row label="Estimated kept" value={formatMoney(currency, savings.kept)} strong />
          </div>

          <div className="mt-2">
            <p className="text-xs font-semibold text-vd-meta uppercase tracking-wide mb-1">Month by month</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-vd-meta border-b">
                    <th className="py-1.5 font-medium">Month</th>
                    <th className="py-1.5 font-medium text-right">Direct orders</th>
                    <th className="py-1.5 font-medium text-right">Direct value</th>
                    <th className="py-1.5 font-medium text-right">Commission saved</th>
                  </tr>
                </thead>
                <tbody>
                  {savings.monthly.map((m, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-1.5">{m.label}</td>
                      <td className="py-1.5 text-right">{m.orders}</td>
                      <td className="py-1.5 text-right">{formatMoney(currency, m.value)}</td>
                      <td className="py-1.5 text-right font-medium">{formatMoney(currency, m.commission)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-vd-meta mt-3">
            This is an estimate. Aggregator rates vary by agreement and may include additional fees not counted here.
          </p>
        </DialogContent>
      </Dialog>

      <CommissionRatesDialog open={ratesOpen} onOpenChange={setRatesOpen} user={user} />
    </>
  );
}