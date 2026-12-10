import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, Copy, Upload, Loader2, ShieldCheck, ReceiptText } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { manualMethodLabel, manualTransferRows } from '@/lib/manualPayments';

// THE customer's "Pay by transfer" screen, shown right after a manual
// pay-by-transfer order is created (bank transfer / Raast / JazzCash /
// EasyPaisa). It exists because the money leaves the platform: the customer
// pays into the vendor's own account, and the order number is the ONLY thing
// that lets the restaurant match the transfer to the order.
//
// Nothing here marks the order paid. "I've sent the payment" records the claim
// and notifies the vendor; the restaurant then confirms the money in Pending
// Payments.
function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ title: 'Copy failed', description: `Please copy manually: ${value}` });
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
        <p className="text-sm font-semibold text-gray-900 break-all">{value}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export default function ManualTransferPayDialog({ open, onClose, order, profile }) {
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [orderNumberCopied, setOrderNumberCopied] = useState(false);

  const method = order?.payment_method || '';
  const details = profile?.vendor_payment_methods?.[method] || {};
  const rows = manualTransferRows(method, details);
  const currency = profile?.vendor_currency || order?.currency || '';
  const amount = Number(order?.total_amount) || 0;
  const orderNumber = order?.order_number || '';

  const reset = () => {
    setFile(null); setNote(''); setSent(false); setSending(false); setOrderNumberCopied(false);
  };

  const copyOrderNumber = async () => {
    try {
      await navigator.clipboard.writeText(orderNumber);
      setOrderNumberCopied(true);
      setTimeout(() => setOrderNumberCopied(false), 1600);
    } catch {
      toast({ title: 'Copy failed', description: `Your order number is #${orderNumber}` });
    }
  };

  const handleSubmit = async () => {
    if (!order?.id) return;
    setSending(true);
    try {
      let file_uri = null;
      let file_name = null;
      if (file) {
        const up = await base44.integrations.Core.UploadPrivateFile({ file });
        file_uri = up?.file_uri || null;
        file_name = file.name;
      }
      const res = await base44.functions.invoke('submitManualPaymentProof', {
        order_id: order.id,
        file_uri,
        file_name,
        note: note.trim() || undefined,
        customer_phone: order.customer_phone,
      });
      if (res?.data?.error) throw new Error(res.data.error);
      setSent(true);
    } catch (e) {
      toast({
        title: 'Could not send',
        description: e?.response?.data?.error || e?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleClose = () => {
    reset();
    onClose?.();
  };

  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="shrink-0 px-5 py-4 border-b border-gray-200 bg-white">
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-gray-700" />
            Pay by transfer
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500 mt-0.5">
            Send {currency} {amount.toFixed(2)} with {manualMethodLabel(method)}
          </DialogDescription>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {sent ? (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-green-900">
                <ShieldCheck className="h-4 w-4" />
                Thanks — we let the restaurant know
              </p>
              <p className="text-sm text-green-900">
                Your order #{orderNumber} is confirmed as soon as the restaurant verifies your
                payment. You can close this screen.
              </p>
            </div>
          ) : (
            <>
              {/* The reference step is the whole point of this screen. */}
              <div className="rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-4 space-y-2">
                <p className="text-sm font-semibold text-amber-900">
                  Enter your order number in the payment reference / notes
                </p>
                <p className="text-xs text-amber-900">
                  This is how the restaurant matches your payment to your order.
                </p>
                <button
                  type="button"
                  onClick={copyOrderNumber}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-white border border-amber-300 px-3 py-2"
                >
                  <span className="text-xl font-extrabold tracking-wide text-gray-900">#{orderNumber}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-900">
                    {orderNumberCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {orderNumberCopied ? 'Copied' : 'Copy'}
                  </span>
                </button>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-gray-600">Amount to send</span>
                  <span className="text-lg font-bold text-gray-900">{currency} {amount.toFixed(2)}</span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Send exactly this amount — a different amount delays verification.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-gray-900">
                  {manualMethodLabel(method)} details
                </p>
                {rows.length ? (
                  rows.map(([label, value]) => <CopyRow key={label} label={label} value={value} />)
                ) : (
                  <p className="text-sm text-gray-600">
                    The restaurant has not saved their transfer details yet. Please contact them
                    directly to complete this payment.
                  </p>
                )}
                {details?.instructions && (
                  <p className="text-xs text-gray-600">{details.instructions}</p>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-sm font-semibold text-gray-900">Receipt (optional)</p>
                <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 cursor-pointer hover:bg-gray-50">
                  <Upload className="h-4 w-4" />
                  <span className="truncate">{file ? file.name : 'Attach a screenshot'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Transaction ID or note (optional)"
                />
                <p className="text-[11px] text-gray-500">
                  Your receipt is stored privately — only the restaurant can open it.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-gray-200 px-5 py-3 bg-white">
          {sent ? (
            <Button className="w-full" onClick={handleClose}>Done</Button>
          ) : (
            <div className="space-y-2">
              <Button className="w-full" onClick={handleSubmit} disabled={sending}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                I've sent the payment
              </Button>
              <p className="text-[11px] text-center text-gray-500">
                Your order is confirmed once the restaurant verifies the payment.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="w-full text-xs text-gray-500 underline"
              >
                I'll pay later
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}