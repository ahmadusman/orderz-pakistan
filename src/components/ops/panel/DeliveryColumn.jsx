import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { activeRidersOf } from '@/lib/riderRoster';
import { Truck, ExternalLink, RefreshCw, Store, XCircle, UserPlus, ChevronDown } from 'lucide-react';

// COLUMN 2 — DELIVERY (own-rider delivery orders only; the column is not
// rendered at all otherwise). Rider assignment is action-first: an assigned
// rider reads "Name · phone" with a small Change button — the select only
// appears once Change is clicked. No rider → the select shows directly.
// Dispatch state, tracking link and failure fallbacks stay where they apply.
export default function DeliveryColumn({
  order, currency, riders = [],
  assignedName, assignedPhone,
  activeDispatch, failedDispatch,
  onAssignRider, onOpenRoster, onUberAction,
}) {
  const [riderId, setRiderId] = useState('');
  const [changing, setChanging] = useState(false);
  const activeRiders = activeRidersOf(riders);
  const showSelect = !assignedName || changing;

  return (
    <section className="vd-card h-full p-4">
      <h4 className="vd-h3 mb-3 flex items-center gap-2"><Truck className="h-4 w-4 text-vd-accent" />Delivery</h4>

      {/* Rider — assigned summary, or the assign/change control */}
      {assignedName ? (
        <div className="rounded-vd-control border border-vd-divider bg-vd-muted p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm text-vd-body">
              <strong className="text-vd-text">{assignedName}</strong>{assignedPhone ? ` · ${assignedPhone}` : ''}
            </p>
            {activeRiders.length > 0 && (
              <Button
                size="sm" variant="outline"
                className="h-7 shrink-0 rounded-vd-control px-2 text-xs"
                onClick={() => { setChanging((v) => !v); setRiderId(''); }}
              >
                Change<ChevronDown className="h-3 w-3" />
              </Button>
            )}
          </div>
          {changing && activeRiders.length > 0 && (
            <RiderSelect
              riders={activeRiders} riderId={riderId} setRiderId={setRiderId}
              label="Change"
              onAssign={() => { onAssignRider(order.id, riderId); setRiderId(''); setChanging(false); }}
            />
          )}
        </div>
      ) : activeRiders.length > 0 ? (
        <RiderSelect
          riders={activeRiders} riderId={riderId} setRiderId={setRiderId}
          label="Assign"
          onAssign={() => { onAssignRider(order.id, riderId); setRiderId(''); }}
        />
      ) : (
        <Button size="sm" variant="outline" onClick={onOpenRoster} className="w-full rounded-vd-control">
          <UserPlus className="mr-1.5 h-3.5 w-3.5" />Add rider
        </Button>
      )}

      {/* Uber Direct dispatch offer — only while a dispatch could start */}
      {!activeDispatch && ['confirmed', 'preparing', 'ready'].includes(order?.status) && (
        <Button
          size="sm" variant="outline"
          className="mt-3 w-full rounded-vd-control"
          onClick={() => onUberAction('dispatch', { order_id: order.id })}
        >
          <Truck className="mr-1.5 h-3.5 w-3.5" />Dispatch to Uber Direct (live quote)
        </Button>
      )}

      {/* Dispatch + tracking state */}
      {activeDispatch && (
        <div className="mt-3 rounded-vd-control border border-vd-divider p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-0 bg-vd-muted text-xs text-vd-body">{activeDispatch.partner === 'uber_direct' ? 'Uber Direct' : 'In-house'}</Badge>
            <span className="text-xs uppercase tracking-wide text-vd-meta">{activeDispatch.status.replace(/_/g, ' ')}</span>
          </div>
          {activeDispatch.driver_info?.name && (
            <p className="mt-1.5 text-vd-body">{activeDispatch.driver_info.name}{activeDispatch.driver_info.phone ? ` · ${activeDispatch.driver_info.phone}` : ''}</p>
          )}
          {activeDispatch.quote_amount != null && (
            <p className="mt-0.5 text-xs text-vd-meta">Delivery fee: {currency} {Number(activeDispatch.quote_amount).toFixed(2)}</p>
          )}
          {activeDispatch.tracking_url && (
            <a href={activeDispatch.tracking_url} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-vd-accent hover:underline">
              <ExternalLink className="h-3.5 w-3.5" />Customer tracking link
            </a>
          )}
        </div>
      )}

      {/* Dispatch-failure fallbacks (the existing resolution paths) */}
      {failedDispatch && (
        <div className="mt-3 rounded-vd-banner border border-vd-warnBorder bg-vd-warnBg p-3">
          <p className="text-sm font-semibold text-vd-warnText">Uber dispatch failed{failedDispatch.error_message ? ` — ${failedDispatch.error_message}` : ''}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => onUberAction('dispatch', { order_id: order.id })}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Retry
            </Button>
            <Button size="sm" variant="outline" onClick={() => onUberAction('resolve_failure', { dispatch_id: failedDispatch.id, resolution: 'fee_refund_pickup' })}>
              <Store className="mr-1.5 h-3.5 w-3.5" />Switch to pickup (fee refunded)
            </Button>
            <Button size="sm" variant="destructive" onClick={() => onUberAction('resolve_failure', { dispatch_id: failedDispatch.id, resolution: 'refunded_cancelled' })}>
              <XCircle className="mr-1.5 h-3.5 w-3.5" />Cancel with full refund
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function RiderSelect({ riders, riderId, setRiderId, label, onAssign }) {
  return (
    <div className="flex gap-2">
      <Select value={riderId} onValueChange={setRiderId}>
        <SelectTrigger className="flex-1 rounded-vd-control"><SelectValue placeholder="Choose rider…" /></SelectTrigger>
        <SelectContent>
          {riders.map((r) => <SelectItem key={r.id} value={r.id}>{r.name} · {r.vehicle_type}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" disabled={!riderId} onClick={onAssign} className="shrink-0 bg-vd-accent text-white hover:opacity-90">
        {label}
      </Button>
    </div>
  );
}