import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Check, X, Paperclip, Loader2, Clock } from 'lucide-react';
import { manualMethodLabel } from '@/lib/manualPayments';
import { toast } from '@/components/ui/use-toast';
import PaymentProofDialog from '@/components/pendingPayments/PaymentProofDialog';
import RejectPaymentDialog from '@/components/pendingPayments/RejectPaymentDialog';

// One order waiting for a bank / wallet transfer to be checked. The vendor
// reads the transfer on their own statement, then confirms or rejects it here.
function formatWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function PendingPaymentRow({ order, currency, onDone }) {
  const [busy, setBusy] = useState(false);
  const [proofOpen, setProofOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  const total = Number(order.total_amount) || 0;
  const hasProof = !!order.payment_proof?.file_uri;

  const markPaid = async () => {
    setBusy(true);
    try {
      const res = await base44.functions.invoke('verifyManualPayment', {
        order_id: order.id,
        action: 'mark_paid',
      });
      if (res?.data?.error) throw new Error(res.data.error);
      toast({ title: `Order #${order.order_number} marked paid`, description: 'It is now in your normal order flow.' });
      onDone?.();
    } catch (e) {
      toast({
        title: 'Could not confirm',
        description: e?.response?.data?.error || e?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-vd-card border border-vd-line bg-vd-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-vd-ink">Order #{order.order_number}</p>
          <p className="text-xs text-vd-meta mt-0.5">
            {manualMethodLabel(order.payment_method)} · {order.customer_name || 'Customer'}
            {order.customer_phone ? ` · ${order.customer_phone}` : ''}
          </p>
          <p className="text-xs text-vd-meta mt-0.5 flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {order.payment_submitted_at
              ? `Customer says they paid · ${formatWhen(order.payment_submitted_at)}`
              : `Placed ${formatWhen(order.created_date)} · customer has not marked it sent yet`}
          </p>
        </div>
        <p className="text-base font-bold text-vd-ink whitespace-nowrap">
          {currency} {total.toFixed(2)}
        </p>
      </div>

      {order.payment_proof?.note && (
        <p className="text-xs text-vd-meta">Note: {order.payment_proof.note}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={markPaid} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          Mark as paid
        </Button>
        <Button size="sm" variant="outline" onClick={() => setRejectOpen(true)} disabled={busy}>
          <X className="h-3.5 w-3.5" />
          Reject
        </Button>
        {hasProof && (
          <Button size="sm" variant="ghost" onClick={() => setProofOpen(true)}>
            <Paperclip className="h-3.5 w-3.5" />
            View receipt
          </Button>
        )}
      </div>

      <PaymentProofDialog
        open={proofOpen}
        onClose={() => setProofOpen(false)}
        proof={order.payment_proof}
        orderNumber={order.order_number}
      />
      <RejectPaymentDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        order={order}
        onDone={onDone}
      />
    </div>
  );
}