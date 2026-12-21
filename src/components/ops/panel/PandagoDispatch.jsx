import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bike, ExternalLink, Loader2, RefreshCw } from 'lucide-react';

// pandago booking inside the order panel: quote → confirm the fee → book the
// courier. Everything goes through managePandago, which refuses to dispatch
// unless the store's connection passed Test connection, so this component
// simply renders nothing until that is true.
const invoke = (payload) =>
  base44.functions.invoke('managePandago', payload).then((r) => r.data);

const errText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

const STATUS_LABEL = {
  dispatched: 'Finding a courier',
  driver_assigned: 'Courier assigned',
  picked_up: 'Picked up',
  in_transit: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

export default function PandagoDispatch({ order, currency, dispatch, onChanged }) {
  const vendorId = order?.vendor_id;
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data: configRes } = useQuery({
    queryKey: ['pandago-config', vendorId],
    queryFn: () => invoke({ action: 'get_config', vendor_id: vendorId }),
    enabled: !!vendorId,
  });

  // Only a verified connection may book couriers.
  if (configRes?.config?.ready !== true) return null;

  const live = dispatch && !['cancelled', 'failed'].includes(dispatch.status) ? dispatch : null;

  const run = async (payload, onOk) => {
    setBusy(true);
    try {
      const data = await invoke(payload);
      if (data?.error) { toast.error(data.error); return; }
      onOk(data);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const getQuote = () => run({ action: 'quote', order_id: order.id, vendor_id: vendorId }, setQuote);

  const book = () => run(
    { action: 'dispatch', order_id: order.id, vendor_id: vendorId, quoted_fee: quote?.fee },
    (data) => {
      setQuote(null);
      toast.success(
        data?.fee != null ? `pandago courier booked — fee ${currency} ${Number(data.fee).toFixed(2)}` : 'pandago courier booked',
        data?.tracking_url ? { action: { label: 'Tracking link', onClick: () => window.open(data.tracking_url, '_blank') } } : undefined,
      );
      onChanged?.();
    },
  );

  const cancel = async () => {
    if (!(await confirmDialog({
      title: 'Cancel the pandago delivery?',
      body: 'pandago is told to cancel this booking. You can hand the order to your own rider afterwards.',
      tone: 'danger', confirmLabel: 'Cancel delivery', cancelLabel: 'Keep it',
    }))) return;
    run({ action: 'cancel', dispatch_id: live.id, reason: 'MISTAKE_ERROR', vendor_id: vendorId }, () => {
      toast.success('pandago delivery cancelled');
      onChanged?.();
    });
  };

  const refresh = () => run({ action: 'sync', dispatch_id: live.id, vendor_id: vendorId }, () => onChanged?.());

  // A booked delivery: status, courier, fee, tracking link, cancel.
  if (live) {
    return (
      <div className="mt-3 rounded-vd-control border border-vd-divider p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge className="border-0 bg-vd-muted text-xs text-vd-body">pandago</Badge>
            <span className="text-xs uppercase tracking-wide text-vd-meta">
              {STATUS_LABEL[live.status] || String(live.status || '').replace(/_/g, ' ')}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={busy} onClick={refresh} aria-label="Refresh status">
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            </Button>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-vd-danger" disabled={busy} onClick={cancel}>
              Cancel
            </Button>
          </div>
        </div>

        {live.driver_info?.name && (
          <p className="mt-1.5 text-vd-body">
            {live.driver_info.name}{live.driver_info.phone ? ` · ${live.driver_info.phone}` : ''}
          </p>
        )}
        {live.partner_fee != null && (
          <p className="mt-0.5 text-xs text-vd-meta">
            pandago fee: {currency} {Number(live.partner_fee).toFixed(2)}
          </p>
        )}
        {live.tracking_url && (
          <a
            href={live.tracking_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-vd-accent hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />Track with pandago
          </a>
        )}
      </div>
    );
  }

  // A quote waiting for the vendor to accept the fee.
  if (quote) {
    const eta = quote.estimated_delivery_time
      ? new Date(quote.estimated_delivery_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;
    return (
      <div className="mt-3 rounded-vd-control border border-vd-accent bg-vd-accentSoft p-3 text-sm">
        <p className="font-semibold text-vd-accentText">
          pandago fee: {quote.currency || currency} {Number(quote.fee || 0).toFixed(2)}
        </p>
        {eta && <p className="text-xs text-vd-body">Estimated delivery by {eta}</p>}
        <div className="mt-2 flex gap-2">
          <Button size="sm" disabled={busy} onClick={book} className="bg-vd-accent text-white hover:opacity-90">
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}Book courier
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setQuote(null)}>Dismiss</Button>
        </div>
      </div>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={getQuote}
      className="mt-3 w-full rounded-vd-control"
    >
      {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Bike className="mr-1.5 h-3.5 w-3.5" />}
      {busy ? 'Getting a quote…' : 'Dispatch to pandago'}
    </Button>
  );
}