import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import RefundSection from '@/components/orders/RefundSection';
import { showCodCollection, showRecordPayment, showRefund } from '@/lib/panelVisibility';
import { paymentBadge } from '@/lib/paymentBadge';
import { Banknote, CreditCard, Landmark } from 'lucide-react';

// COLUMN 3 — MONEY. Always: payment state as a compact definition list.
// Then only the actions available NOW: record-a-payment while money is due,
// COD collection while the rider flow can take it, refund once money was
// collected (fully OR partially). Impossible actions render nothing.
export default function MoneyColumn({
  order, vendor, currency,
  paid, refunded, due,
  inHouseDispatch,
  refunds = [],
  onRecordPayment, onCodCollected, onRefund,
  issuePending = false,
}) {
  const [payMethod, setPayMethod] = useState('cash');
  const [codAmount, setCodAmount] = useState('');
  const [shortfallReason, setShortfallReason] = useState('');
  const codDefault = due > 0 ? due.toFixed(2) : String(Number(order?.total_amount || 0).toFixed(2));

  const codAvailable = showCodCollection({ order, due, inHouseDispatch });
  // Collecting less than what is due is a SHORT collection: the server
  // requires a reason, and the gap is recorded against the customer's order.
  const codEntered = Number(codAmount || codDefault) || 0;
  const codShort = codAvailable && codEntered > 0 && codEntered < due - 0.005;
  const pay = paymentBadge(order);

  return (
    <section className="vd-card h-full p-4">
      <h4 className="vd-h3 mb-3">Money</h4>
      <dl className="space-y-1.5 text-[13px]">
        <div className="flex items-center justify-between gap-2 text-vd-body">
          <dt>Payment status</dt>
          <dd>
            <Badge className={`${paymentBadge.cls} border-0 text-xs`}>{paymentBadge.label}</Badge>
          </dd>
        </div>
        <div className="flex justify-between text-vd-body"><dt>Method</dt><dd className="capitalize">{order?.payment_method || 'cash'}</dd></div>
        <div className="flex justify-between text-vd-body"><dt>Amount paid</dt><dd className="tabular-nums">{currency} {paid.toFixed(2)}</dd></div>
        {refunded > 0 && <div className="flex justify-between text-vd-body"><dt>Refunded</dt><dd className="tabular-nums">-{currency} {refunded.toFixed(2)}</dd></div>}
        {Number(order?.cod_shortfall?.amount) > 0 && (
          <div className="flex justify-between text-vd-body">
            <dt>Shortfall ({order.cod_shortfall.reason})</dt>
            <dd className="tabular-nums text-vd-warnChipText">-{currency} {Number(order.cod_shortfall.amount).toFixed(2)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-vd-divider pt-1.5 font-semibold text-vd-text">
          <dt>Still due</dt><dd className="tabular-nums">{currency} {due.toFixed(2)}</dd>
        </div>
      </dl>

      {/* Record a payment — only while there IS a balance due */}
      {showRecordPayment(order, due) && (
        <div className="mt-3 rounded-vd-control border border-vd-divider bg-vd-muted p-3">
          <Label className="text-xs">Record a payment — {currency} {due.toFixed(2)} due</Label>
          <div className="mt-2 flex gap-2">
            <Select value={payMethod} onValueChange={setPayMethod}>
              <SelectTrigger className="flex-1 rounded-vd-control"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash"><span className="flex items-center gap-1.5"><Banknote className="h-3.5 w-3.5" />Cash</span></SelectItem>
                <SelectItem value="card"><span className="flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" />Card</span></SelectItem>
                <SelectItem value="bank_transfer"><span className="flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5" />Bank transfer</span></SelectItem>
              </SelectContent>
            </Select>
            <Button size="sm" onClick={() => onRecordPayment({ orderId: order.id, method: payMethod })} className="bg-vd-accent text-white hover:opacity-90">
              Mark paid
            </Button>
          </div>
        </div>
      )}

      {/* COD — only while the rider flow can genuinely record the collection */}
      {codAvailable && (
        <div className="mt-3 rounded-vd-control border border-vd-divider bg-vd-muted p-3">
          <Label className="text-xs">Cash on delivery — rider collected</Label>
          <div className="mt-2 flex gap-2">
            <Input
              type="number" min="0" step="0.01"
              value={codAmount || codDefault}
              onChange={(e) => setCodAmount(e.target.value)}
              className="rounded-vd-control"
            />
            <Button
              size="sm"
              disabled={codShort && !shortfallReason.trim()}
              onClick={() => onCodCollected({
                dispatchId: inHouseDispatch.id,
                amount: codEntered,
                ...(codShort ? { shortfallReason: shortfallReason.trim() } : {}),
              })}
              className="shrink-0 bg-vd-accent text-white hover:opacity-90"
            >
              <Banknote className="mr-1.5 h-3.5 w-3.5" />Collected
            </Button>
          </div>
          {codShort && (
            <div className="mt-2 space-y-1.5">
              <Label className="text-xs text-red-600">
                Short collection — {currency} {(due - codEntered).toFixed(2)} short. A reason is required.
              </Label>
              <Input
                value={shortfallReason}
                onChange={(e) => setShortfallReason(e.target.value)}
                placeholder="e.g. customer short of cash"
                className="rounded-vd-control"
              />
              <p className="text-[11px] text-gray-500">
                The gap is recorded against the customer's order — never against the rider.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Refund — once money was collected (fully or partially); unpaid renders nothing at all */}
      {showRefund(order) && (
        <div className="mt-3">
          <RefundSection order={order} vendor={vendor} currency={currency} onAction={onRefund} pending={issuePending} />
        </div>
      )}
    </section>
  );
}