import React, { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EmptyState from '@/components/dashboard/EmptyState';
import UberDirectPanel from '@/components/delivery/UberDirectPanel';
import PandagoConfigCard from '@/components/delivery/PandagoConfigCard';
import { confirmDialog } from '@/lib/dialogs';
import { orderFulfilment } from '@/lib/fulfilment';
import { assignedRiderOf } from '@/lib/riderAssignment';
import { Truck, Bike, Package, XCircle } from 'lucide-react';

// VIEW 2 — DELIVERY BOARD. Everything the old Delivery Management screen did,
// as a view of the SAME filtered order set the List shows: grouped by
// dispatch state, quick assign + bulk assign, mark delivered, the Uber Direct
// panel with its fees, and failure alerts. Board rows open the SAME detail
// panel as the list — one panel, two entry points, no duplicated actions.
export default function DeliveryBoardView({
  orders, riders, dispatches, user, currency,
  gateFor,
  onOpenPanel,           // (order) → the shared detail panel (sheet)
  onAssignRider,         // (orderId, riderId) → manageRiderDelivery assign_rider
  onMarkDelivered,       // (orderId) → updateOrderStatus set_status delivered
  assignBusy,
}) {
  const [selected, setSelected] = useState([]);
  const [bulkRiderId, setBulkRiderId] = useState('');

  const dispatchByOrder = useMemo(() => {
    const map = {};
    for (const d of dispatches || []) {
      map[d.order_id] = map[d.order_id] || [];
      map[d.order_id].push(d);
    }
    return map;
  }, [dispatches]);

  const activeRiders = (riders || []).filter((r) => r.is_active !== false);

  // Groups, in dispatch-state order.
  const deliveryOrders = (orders || []).filter(
    (o) => orderFulfilment(o) === 'delivery' && o.source !== 'aggregator' && o.status !== 'cancelled'
  );
  const needsRider = deliveryOrders.filter(
    (o) => ['confirmed', 'preparing', 'ready'].includes(o.status) && gateFor(o)
  );
  const assignedIds = new Set(needsRider.map((o) => o.id));
  const outForDelivery = deliveryOrders.filter((o) => {
    if (assignedIds.has(o.id)) return false;
    if (o.status === 'out_for_delivery') return true;
    // A waiting order with an active courier dispatch is out with that courier.
    return ['confirmed', 'preparing', 'ready'].includes(o.status)
      && (dispatchByOrder[o.id] || []).some((d) => !['cancelled', 'failed', 'delivered'].includes(d.status));
  });
  const uberActive = (dispatches || []).filter(
    (d) => d.partner === 'uber_direct' && !['cancelled', 'failed', 'delivered'].includes(d.status)
  );
  const failed = (dispatches || []).filter(
    (d) => d.status === 'failed' && (!d.resolution || d.resolution === 'none')
  );

  const toggleSelect = (id) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const bulkAssign = async () => {
    if (!bulkRiderId || !selected.length) return;
    if (await confirmDialog({
      title: `Assign ${selected.length} order${selected.length > 1 ? 's' : ''}?`,
      body: 'Each order is assigned and moved to out for delivery.',
      tone: 'danger', confirmLabel: 'Assign', cancelLabel: 'Cancel',
    })) {
      for (const id of selected) await onAssignRider(id, bulkRiderId);
      setSelected([]);
      setBulkRiderId('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Group stats — the old Delivery Management cards, per dispatch state */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <GroupStat icon={Bike} label="Waiting for a rider" value={needsRider.length} />
        <GroupStat icon={Truck} label="Out for delivery" value={outForDelivery.length} />
        <GroupStat icon={Package} label="Uber couriers active" value={uberActive.length} />
        <GroupStat icon={XCircle} label="Failed dispatches" value={failed.length} danger={failed.length > 0} />
      </div>

      {/* Waiting for a rider — quick + bulk assign */}
      <Group title="Waiting for a rider" count={needsRider.length}>
        {needsRider.length === 0 ? (
          <EmptyState icon={Bike} title="Nothing waiting" description="Delivery orders that need a rider appear here." />
        ) : (
          <>
            {needsRider.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-vd-control border border-vd-divider p-3">
                <Checkbox checked={selected.includes(o.id)} onCheckedChange={() => toggleSelect(o.id)} aria-label={`Select ${o.order_number}`} />
                <button type="button" onClick={() => onOpenPanel(o)} className="min-w-0 flex-1 text-left">
                  <p className="font-semibold text-vd-text">#{o.order_number} <span className="ml-1 text-xs font-normal text-vd-meta">{o.customer_name}</span></p>
                  <p className="text-xs text-vd-meta">{o.customer_address}</p>
                  <p className="mt-0.5 text-xs text-vd-body">{currency} {Number(o.total_amount || 0).toFixed(2)}</p>
                </button>
                <RiderQuickAssign riders={activeRiders} disabled={assignBusy} onAssign={(riderId) => onAssignRider(o.id, riderId)} />
              </div>
            ))}
            {selected.length > 0 && activeRiders.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-vd-control border border-vd-accent bg-vd-accentSoft p-3">
                <span className="text-sm font-semibold text-vd-accentText">{selected.length} selected</span>
                <Select value={bulkRiderId} onValueChange={setBulkRiderId}>
                  <SelectTrigger className="min-w-[160px] flex-1 rounded-vd-control"><SelectValue placeholder="Choose rider…" /></SelectTrigger>
                  <SelectContent>
                    {activeRiders.map((r) => <SelectItem key={r.id} value={r.id}>{r.name} · {r.vehicle_type}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" disabled={!bulkRiderId || assignBusy} onClick={bulkAssign} className="bg-vd-accent text-white hover:opacity-90">
                  Assign selected
                </Button>
              </div>
            )}
          </>
        )}
      </Group>

      {/* Out for delivery — mark delivered */}
      <Group title="Out for delivery" count={outForDelivery.length}>
        {outForDelivery.length === 0 ? (
          <EmptyState icon={Truck} title="No active deliveries" description="Orders handed to a rider appear here." />
        ) : (
          outForDelivery.map((o) => {
            // The live in-house dispatch decides who has the order.
            const rider = assignedRiderOf(o, dispatchByOrder[o.id], riders);
            return (
              <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-vd-control border border-vd-divider p-3">
                <button type="button" onClick={() => onOpenPanel(o)} className="min-w-0 flex-1 text-left">
                  <p className="font-semibold text-vd-text">
                    #{o.order_number}
                    <Badge className="ml-1 border-0 bg-vd-muted text-xs text-vd-body">{o.status.replace(/_/g, ' ')}</Badge>
                  </p>
                  <p className="text-xs text-vd-meta">{o.customer_name} · {o.customer_address}</p>
                  <p className="mt-0.5 text-xs text-vd-body">
                    Rider: {rider?.name || '—'} · {currency} {Number(o.total_amount || 0).toFixed(2)}
                  </p>
                </button>
                {o.status === 'out_for_delivery' && (
                  <Button
                    size="sm" disabled={assignBusy}
                    onClick={async () => {
                      if (await confirmDialog({ title: 'Mark delivered?', body: 'Mark this order as delivered?', tone: 'danger', confirmLabel: 'Mark delivered', cancelLabel: 'Cancel' })) {
                        onMarkDelivered(o.id);
                      }
                    }}
                    className="bg-vd-accent text-white hover:opacity-90"
                  >
                    Mark delivered
                  </Button>
                )}
              </div>
            );
          })
        )}
      </Group>

      {/* Pandago — connection for the Pakistan market */}
      <div className="vd-card p-4">
        <h3 className="vd-h3 mb-3">Pandago</h3>
        <PandagoConfigCard vendorId={user?.id} />
      </div>

      {/* Uber Direct — connection, dispatch queue, tracking, partner fees */}
      <div className="vd-card p-4">
        <h3 className="vd-h3 mb-3">Uber Direct</h3>
        <UberDirectPanel user={user} />
      </div>
    </div>
  );
}

function Group({ title, count, children }) {
  return (
    <section className="vd-card p-4">
      <h3 className="vd-h3 mb-3 flex items-center gap-2">
        {title}
        <span className="rounded-vd-pill bg-vd-muted px-2 py-0.5 text-xs font-semibold text-vd-meta">{count}</span>
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function GroupStat({ icon: Icon, label, value, danger }) {
  return (
    <div className="vd-card flex items-center gap-3 p-3">
      <Icon className={`h-5 w-5 shrink-0 ${danger ? 'text-vd-danger' : 'text-vd-accent'}`} />
      <div className="min-w-0">
        <p className="truncate text-xs text-vd-meta">{label}</p>
        <p className="text-lg font-bold text-vd-text">{value}</p>
      </div>
    </div>
  );
}

function RiderQuickAssign({ riders, disabled, onAssign }) {
  const [riderId, setRiderId] = useState('');
  if (!riders.length) return <span className="text-xs text-vd-meta">No active riders — add one via Riders.</span>;
  return (
    <div className="flex shrink-0 gap-2">
      <Select value={riderId} onValueChange={setRiderId}>
        <SelectTrigger className="w-[150px] rounded-vd-control"><SelectValue placeholder="Assign rider" /></SelectTrigger>
        <SelectContent>
          {riders.map((r) => <SelectItem key={r.id} value={r.id}>{r.name} · {r.vehicle_type}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" disabled={!riderId || disabled} onClick={() => { onAssign(riderId); setRiderId(''); }} className="bg-vd-accent text-white hover:opacity-90">
        Assign
      </Button>
    </div>
  );
}