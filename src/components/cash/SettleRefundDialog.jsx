import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMoney } from '@/lib/cashCompute';
import { REASON_LABELS, REFUND_REASONS, resolveRefundOutcome, refundOutcomeLine } from '@/lib/orderIssues';
import { cashKey, cashLogKey } from '@/hooks/useCashData';
import { toast } from '@/lib/dialogs';
import { Undo2 } from 'lucide-react';

// Settle a refund from Cash Management: pick an order with collected money
// still refundable, confirm the amount, and the canonical refund path runs
// (manageOrderIssue action:'refund') — order refund totals, the refunds log
// and (for cash refunds) the payout movement all happen server-side. This
// dialog never records a movement itself, so a cash refund can't be
// double-counted in the drawer.
export default function SettleRefundDialog({ open, vendorId, user, currency, onDone, onClose }) {
  const qc = useQueryClient();
  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('customer_requested');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data: vendorProfile } = useQuery({
    queryKey: ['settle-refund-vendor', vendorId],
    queryFn: async () => {
      const l = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return Array.isArray(l) ? l[0] : l;
    },
    enabled: !!vendorId && open,
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['settle-refund-orders', vendorId],
    queryFn: async () => {
      const l = await base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 200);
      return (l || []).filter((o) => {
        const total = Number(o.total_amount) || 0;
        const collected = Math.min(Number(o.amount_paid ?? (o.payment_status === 'paid' ? total : 0)) || 0, total);
        return collected > 0 && Math.round((collected - (Number(o.refund_total) || 0)) * 100) / 100 > 0;
      });
    },
    enabled: !!vendorId && open,
  });

  const order = useMemo(() => orders.find((o) => o.id === orderId), [orders, orderId]);

  const maxRefundable = useMemo(() => {
    if (!order) return 0;
    const total = Number(order.total_amount) || 0;
    const collected = Math.min(Number(order.amount_paid ?? (order.payment_status === 'paid' ? total : 0)) || 0, total);
    return Math.max(0, Math.round((collected - (Number(order.refund_total) || 0)) * 100) / 100);
  }, [order]);

  useEffect(() => {
    if (open) { setOrderId(''); setAmount(''); setReason('customer_requested'); setResult(null); }
  }, [open]);

  useEffect(() => {
    if (order) setAmount(String(maxRefundable.toFixed(2)));
  }, [order, maxRefundable]);

  const outcome = order ? resolveRefundOutcome(order, vendorProfile || user) : null;
  const amt = Number(amount) || 0;
  const valid = order && amt > 0 && amt <= maxRefundable + 0.005;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const kind = Math.round(amt * 100) >= Math.round(maxRefundable * 100) ? 'full' : 'partial';
    try {
      const res = await base44.functions.invoke('manageOrderIssue', {
        action: 'refund',
        order_id: order.id,
        kind,
        reason,
        ...(kind === 'partial' ? { customAmount: amt } : {}),
      }).then((r) => r.data);
      setResult(res);
      qc.invalidateQueries({ queryKey: cashKey(vendorId) });
      qc.invalidateQueries({ queryKey: cashLogKey(vendorId, {}) });
      qc.invalidateQueries({ queryKey: ['settle-refund-orders', vendorId] });
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || 'Could not settle refund');
    }
    setBusy(false);
  };

  const done = () => { onDone?.(); onClose(); };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Undo2 className="w-4 h-4" /> Settle refund</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-3 py-2">
            <p className="text-sm text-gray-900 font-medium">
              Refund of {formatMoney(currency, result.refund?.amount ?? amt)} recorded on order #{result.refund?.order_number || order?.order_number}.
            </p>
            <p className="text-sm text-gray-600">{refundOutcomeLine({ mode: result.mode, provider: result.provider, destination: result.destination, noReference: result.mode === 'recorded' && result.provider === 'none' }, result.refund?.amount ?? amt, currency)}</p>
            <div className="flex justify-end gap-2">
              {result.whatsappUrl && (
                <Button variant="outline" onClick={() => window.open(result.whatsappUrl, '_blank')}>Notify customer</Button>
              )}
              <Button onClick={done}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Order</Label>
              <Select value={orderId} onValueChange={setOrderId}>
                <SelectTrigger><SelectValue placeholder={isLoading ? 'Loading orders…' : 'Pick an order'} /></SelectTrigger>
                <SelectContent>
                  {orders.map((o) => {
                    const total = Number(o.total_amount) || 0;
                    const collected = Math.min(Number(o.amount_paid ?? (o.payment_status === 'paid' ? total : 0)) || 0, total);
                    const left = Math.round((collected - (Number(o.refund_total) || 0)) * 100) / 100;
                    return (
                      <SelectItem key={o.id} value={o.id}>
                        #{o.order_number} — {o.customer_name || 'Customer'} — {formatMoney(currency, left)} refundable
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {orders.length === 0 && !isLoading && <p className="text-xs text-gray-500">No orders with refundable money in the last 200.</p>}
            </div>

            {order && (
              <>
                <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-xs text-gray-600">
                  Collected {formatMoney(currency, Number(order.amount_paid) || 0)} · refunded so far {formatMoney(currency, Number(order.refund_total) || 0)} · max refundable <span className="font-semibold text-gray-900">{formatMoney(currency, maxRefundable)}</span>
                </div>
                <div className="space-y-1.5">
                  <Label>Amount ({currency})</Label>
                  <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} min="0" step="0.01" />
                </div>
                <div className="space-y-1.5">
                  <Label>Reason</Label>
                  <Select value={reason} onValueChange={setReason}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {REFUND_REASONS.map((r) => <SelectItem key={r} value={r}>{REASON_LABELS[r] || r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-xs text-gray-500">{refundOutcomeLine(outcome, amt, currency)}</p>
              </>
            )}
          </div>
        )}

        {!result && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={submit} disabled={!valid || busy}>Settle refund</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}