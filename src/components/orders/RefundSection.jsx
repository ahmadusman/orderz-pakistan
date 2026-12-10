import React, { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { RotateCcw, ShieldAlert, Banknote, CreditCard, Wallet, Landmark } from 'lucide-react';
import {
  REFUND_REASONS, REASON_LABELS, DESTINATION_LABELS,
  resolveRefundOutcome, refundOutcomeLine, computePartialRefund,
} from '@/lib/orderIssues';
import { amountPaidOf } from '@/lib/cashCompute';

// The shared refund block for BOTH surfaces — the Ops panel's Money column
// and the OrderActionsDialog (including the standalone Orders app). One
// component, so the two surfaces can never drift.
//
// THE PRIMARY PATH — a full refund of a paid order: 2 clicks, 0 required
// decisions. One button ("Refund CAD 46.80"), then a one-line confirmation
// computed at click time from the REAL conditions (resolveRefundOutcome
// mirrors the server, including the connected→recorded downgrade when the
// order has no gateway payment reference). The reason defaults
// server-side to "customer request", so nothing blocks.
//
// "More options" keeps the full audit form — partial refund (custom amount /
// per-item), reason dropdown, note — for disputes and record-keeping.

const DESTINATION_ICON = { card: CreditCard, cash: Banknote, paypal: Wallet, bank: Landmark };

export default function RefundSection({ order, vendor, onAction, pending = false, currency }) {
  const cur = currency || vendor?.vendor_currency || '';
  const canRefund = ['paid', 'partial'].includes(order.payment_status) || Number(order.refund_total) > 0;

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const total = Number(order.total_amount) || 0;
  const alreadyRefunded = Number(order.refund_total) || 0;
  // The one-button refund returns what was ACTUALLY COLLECTED (amount_paid;
  // legacy paid orders fall back to the total) — never money that never came in.
  const amount = Math.max(0, Math.round((Math.min(amountPaidOf(order), total) - alreadyRefunded) * 100) / 100);

  if (!canRefund) {
    return (
      <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
        <h4 className="font-semibold flex items-center gap-2 text-gray-700"><RotateCcw className="w-4 h-4" />Refund</h4>
        <p className="text-xs text-gray-500 mt-1">Refunds are available once money was collected on the order.</p>
      </div>
    );
  }

  if (amount <= 0) {
    return (
      <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
        <h4 className="font-semibold flex items-center gap-2 text-gray-700"><RotateCcw className="w-4 h-4" />Refund</h4>
        <p className="text-xs text-gray-500 mt-1">This order is fully refunded.</p>
      </div>
    );
  }

  return (
    <div>
      {/* THE ONE BUTTON. No mode buttons, no badge, no explainer, no reason —
          the confirmation says what will actually happen. */}
      <Button
        size="sm" className="w-full"
        disabled={pending}
        onClick={() => setConfirmOpen(true)}
      >
        <RotateCcw className="w-4 h-4 mr-2" />Refund {cur} {amount.toFixed(2)}
      </Button>

      <button
        type="button"
        className="mt-2 w-full text-xs text-gray-500 hover:text-gray-700 hover:underline"
        onClick={() => setMoreOpen((v) => !v)}
      >
        {moreOpen ? 'Hide options' : 'More options — partial refund, reason, note'}
      </button>

      {moreOpen && (
        <RefundMoreOptions order={order} vendor={vendor} onAction={onAction} pending={pending} />
      )}

      <RefundConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        order={order}
        vendor={vendor}
        currency={cur}
        pending={pending}
        onConfirm={(payload) => { setConfirmOpen(false); onAction(payload); }}
      />
    </div>
  );
}

// The 2nd click. Exactly one line computed at click time from the real
// conditions (resolveRefundOutcome mirrors the server — including the
// connected→recorded downgrade when the order has no gateway payment
// reference), and exactly one confirm button.
export function RefundConfirmDialog({ order, vendor, currency, open, onOpenChange, onConfirm, pending = false }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" aria-label="Confirm refund">
        <RefundConfirmContent order={order} vendor={vendor} currency={currency} onConfirm={onConfirm} pending={pending} />
      </DialogContent>
    </Dialog>
  );
}

// The dialog's inner content — plain markup (no Radix primitives), exported so
// tests can render it without the dialog's portal context.
export function RefundConfirmContent({ order, vendor, currency, onConfirm, pending = false }) {
  const cur = currency || vendor?.vendor_currency || '';
  const total = Number(order?.total_amount) || 0;
  const alreadyRefunded = Number(order?.refund_total) || 0;
  const amount = Math.max(0, Math.round((total - alreadyRefunded) * 100) / 100);
  const outcome = resolveRefundOutcome(order, vendor);

  return (
    <>
      <div className="flex items-center gap-2 text-base font-semibold">
        <RotateCcw className="w-4 h-4" />Refund order {order?.order_number ? `#${order.order_number}` : ''}
      </div>
      {/* The one line — computed at click time from the real conditions. */}
      <p className="mt-2 text-sm text-gray-600">{refundOutcomeLine(outcome, amount, cur)}</p>
      <Button
        className="mt-4 w-full"
        disabled={pending || amount <= 0}
        onClick={() => onConfirm({ action: 'refund', order_id: order.id, kind: 'full' })}
      >
        {outcome.mode === 'connected' ? 'Issue refund' : 'Record refund'}
      </Button>
    </>
  );
}

// "More options" — the full audit form for partial refunds, disputes and
// notes. The reason is optional here too; the server defaults it.
function RefundMoreOptions({ order, vendor, onAction, pending }) {
  const mode = resolveRefundOutcome(order, vendor);
  const [kind, setKind] = useState('full');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [customAmount, setCustomAmount] = useState('');
  // Tip: a partial refund leaves it alone unless staff tick this box. A full
  // refund always returns it (server-enforced).
  const [refundTip, setRefundTip] = useState(false);
  const tipRemaining = Math.max(0, Math.round(((Number(order.tip_amount) || 0) - (Number(order.tip_refunded) || 0)) * 100) / 100);

  const breakdown = useMemo(() => {
    if (kind === 'full') return null;
    return computePartialRefund(order, selectedIds, Number(customAmount) || undefined);
  }, [order, kind, selectedIds, customAmount]);

  const total = Number(order.total_amount) || 0;
  const alreadyRefunded = Number(order.refund_total) || 0;
  // Cap mirrors the server: refunds never exceed what was actually collected.
  const maxRefundable = Math.max(0, Math.round((Math.min(amountPaidOf(order), total) - alreadyRefunded) * 100) / 100);
  const DestIcon = DESTINATION_ICON[mode.destination] || Wallet;

  const submit = () => {
    onAction({
      action: 'refund', order_id: order.id, kind, reason, note,
      selectedItemIds: kind === 'partial' ? selectedIds : [],
      customAmount: kind === 'partial' ? Number(customAmount) || undefined : undefined,
      refund_tip: kind === 'partial' && refundTip && tipRemaining > 0,
    });
  };

  return (
    <div className="mt-3 border border-amber-200 rounded-xl p-4 bg-amber-50/30">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold flex items-center gap-2 text-amber-700"><RotateCcw className="w-4 h-4" />Refund options</h4>
        <Badge variant="outline" className={`text-xs ${mode.mode === 'connected' ? 'text-green-700 border-green-300' : 'text-gray-600 border-gray-300'}`}>
          <DestIcon className="w-3 h-3 mr-1" />{mode.mode === 'connected' ? 'Connected · money moves' : 'Recorded · you complete it'}
        </Badge>
      </div>

      {mode.mode === 'connected' ? (
        <div className="mt-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg p-2 flex gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>OrderFlow will call Square using <strong>your own</strong> credentials. The money is returned to the customer's {DESTINATION_LABELS[mode.destination].toLowerCase()}.</span>
        </div>
      ) : (
        <div className="mt-2 text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-2 flex gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>OrderFlow cannot execute this refund. You must complete it yourself — in {mode.destination === 'cash' ? 'cash' : 'your payment provider'}. This records that the refund is owed/given; it does <strong>not</strong> move money.</span>
        </div>
      )}

      {alreadyRefunded > 0 && (
        <p className="text-xs text-amber-700 mt-2">Already refunded {alreadyRefunded.toFixed(2)} · max refundable now {maxRefundable.toFixed(2)}</p>
      )}

      <div className="grid grid-cols-2 gap-2 mt-3">
        <Button size="sm" variant={kind === 'full' ? 'default' : 'outline'} onClick={() => setKind('full')}>Full refund</Button>
        <Button size="sm" variant={kind === 'partial' ? 'default' : 'outline'} onClick={() => setKind('partial')}>Partial refund</Button>
      </div>

      {kind === 'partial' && (
        <div className="mt-3 space-y-3">
          <div className="flex gap-2 items-center">
            <Input type="number" placeholder="Custom amount" value={customAmount} onChange={(e) => setCustomAmount(e.target.value)} />
            <span className="text-xs text-gray-400">or pick items ↓</span>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {(order.items || []).map((it, idx) => {
              const id = it.menu_item_id || it.name || String(idx);
              const checked = selectedIds.includes(id);
              return (
                <label key={idx} className="flex items-center gap-2 text-sm bg-white rounded-lg px-2 py-1.5 border border-gray-100">
                  <Checkbox checked={checked} onCheckedChange={(c) => setSelectedIds((prev) => c ? [...prev, id] : prev.filter((x) => x !== id))} />
                  <span className="flex-1">{it.quantity}× {it.name}</span>
                  <span className="font-medium text-gray-700">{(Number(it.subtotal) || (Number(it.price) || 0) * (Number(it.quantity) || 0)).toFixed(2)}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {kind === 'partial' && tipRemaining > 0 && (
        <label className="mt-3 flex items-center gap-2 text-sm bg-white rounded-lg px-2 py-1.5 border border-gray-100">
          <Checkbox checked={refundTip} onCheckedChange={(c) => setRefundTip(!!c)} />
          <span className="flex-1">Also refund the tip</span>
          <span className="font-medium text-gray-700">{tipRemaining.toFixed(2)}</span>
        </label>
      )}

      {breakdown && (
        <div className="mt-3 bg-white rounded-lg border border-gray-200 p-3 text-xs space-y-1">
          <Row label="Items" value={breakdown.itemRefund} />
          {breakdown.taxRefund > 0 && <Row label="Tax (proportional)" value={breakdown.taxRefund} />}
          {breakdown.deliveryFeeRefund > 0 && <Row label="Delivery fee" value={breakdown.deliveryFeeRefund} />}
          {refundTip && tipRemaining > 0 && <Row label="Tip" value={tipRemaining} />}
          <div className="border-t pt-1 flex justify-between font-bold">
            <span>Refund amount</span><span>{(breakdown.amount + (refundTip && tipRemaining > 0 ? tipRemaining : 0)).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-gray-500">
            <span>Remaining after this</span><span>{Math.max(0, maxRefundable - breakdown.amount - (refundTip && tipRemaining > 0 ? tipRemaining : 0)).toFixed(2)}</span>
          </div>
        </div>
      )}
      {kind === 'full' && (
        <div className="mt-3 bg-white rounded-lg border border-gray-200 p-3 text-xs space-y-1">
          <Row label="Original total" value={total} />
          <Row label="Already refunded" value={-alreadyRefunded} />
          <div className="border-t pt-1 flex justify-between font-bold"><span>Refund amount</span><span>{maxRefundable.toFixed(2)}</span></div>
        </div>
      )}

      <div className="mt-3 space-y-2">
        <div>
          <Label className="text-xs">Reason (optional)</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Customer request (default)" /></SelectTrigger>
            <SelectContent>
              {REFUND_REASONS.map((r) => <SelectItem key={r} value={r}>{REASON_LABELS[r]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note (added to the customer message)" rows={2} />
      </div>

      <Button
        size="sm" className="mt-3 w-full"
        disabled={pending || (kind === 'partial' && !breakdown?.amount)}
        onClick={submit}
        variant={mode.mode === 'connected' ? 'default' : 'outline'}
      >
        <RotateCcw className="w-4 h-4 mr-2" />
        {mode.mode === 'connected' ? 'Issue refund' : 'Record refund'}
      </Button>
      {mode.destination === 'card' && (
        <p className="text-xs text-gray-500 mt-2 text-center">Card refunds take 3–10 business days to reach the customer, depending on their bank.</p>
      )}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-gray-600">
      <span>{label}</span>
      <span>{value < 0 ? '-' : ''}{Math.abs(value).toFixed(2)}</span>
    </div>
  );
}