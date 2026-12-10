import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

// Rejecting means the money never arrived (or the wrong amount did). The order
// is NOT accepted: it is marked as a failed payment with this reason, so it
// stays off the kitchen and out of the flow until staff cancel or re-check it.
export default function RejectPaymentDialog({ open, onClose, order, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!reason.trim()) {
      toast({ title: 'Add a reason', description: 'Say why the payment was not found.' });
      return;
    }
    setBusy(true);
    try {
      const res = await base44.functions.invoke('verifyManualPayment', {
        order_id: order.id,
        action: 'reject',
        reason: reason.trim(),
      });
      if (res?.data?.error) throw new Error(res.data.error);
      toast({ title: `Order #${order.order_number} rejected`, description: 'The customer can see it was not confirmed.' });
      setReason('');
      onClose?.();
      onDone?.();
    } catch (e) {
      toast({
        title: 'Could not reject',
        description: e?.response?.data?.error || e?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose?.(); }}>
      <DialogContent className="max-w-md">
        <DialogTitle>Payment not received — #{order?.order_number}</DialogTitle>
        <DialogDescription className="text-xs">
          This marks the order as unpaid and keeps it out of your kitchen. Cancel the order if the
          customer is not paying.
        </DialogDescription>
        <div className="mt-3 space-y-3">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. No transfer with this order number in our account"
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button variant="destructive" onClick={submit} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Reject payment
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}