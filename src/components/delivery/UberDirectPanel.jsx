import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import UberConfigCard from './UberConfigCard';
import UberFailedAlerts from './UberFailedAlerts';
import UberDispatchList from './UberDispatchList';
import { Truck, Send, Banknote, XCircle } from 'lucide-react';

// Uber Direct fulfilment panel: connection, dispatch, live tracking, failure
// resolution and what Uber bills the vendor (delivery fees + cancellation
// fees) — the fulfilment-channel cost report.
export default function UberDirectPanel({ user }) {
  const queryClient = useQueryClient();

  const { data: dispatches = [] } = useQuery({
    queryKey: ['uber-dispatches', user?.id],
    queryFn: () => base44.entities.DeliveryDispatch.filter({ vendor_id: user.id, partner: 'uber_direct' }, '-created_date', 100),
    enabled: !!user?.id,
  });
  const { data: configs = [] } = useQuery({
    queryKey: ['uber-config', user?.id],
    queryFn: () => base44.entities.DeliveryPartnerConfig.filter({ vendor_id: user.id, partner: 'uber_direct' }),
    enabled: !!user?.id,
  });
  const { data: deliveryOrders = [] } = useQuery({
    queryKey: ['uber-eligible-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user.id, delivery_type: 'delivery' }, '-created_date', 50),
    enabled: !!user?.id,
  });

  const config = configs[0];
  const connected = !!config?.is_active;
  const currency = user?.vendor_currency || '';

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['uber-dispatches'] });
    queryClient.invalidateQueries({ queryKey: ['uber-eligible-orders'] });
    queryClient.invalidateQueries({ queryKey: ['delivery-orders'] });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['recent-orders'] });
  };

  const act = useMutation({
    mutationFn: ({ action, payload }) => base44.functions.invoke('manageUberDelivery', { action, ...payload }).then((r) => r.data),
    onSuccess: (data, vars) => {
      if (!data?.ok) {
        toast.error(data?.error || 'Action failed');
        return;
      }
      if (vars.action === 'dispatch') {
        toast.success(
          `Dispatched to Uber — fee ${(data.fee ?? 0).toFixed(2)}`,
          {
            duration: 8000,
            ...(data.refunded_delta > 0 && { description: `Re-quote was lower: ${(data.refunded_delta).toFixed(2)} refunded to the customer automatically.` }),
            ...(data.absorbed_delta > 0 && { description: `Re-quote came in ${(data.absorbed_delta).toFixed(2)} higher — absorbed by you (customer was charged at confirmation).` }),
          }
        );
      } else if (vars.action === 'resolve_failure') {
        toast.success(
          data.resolution === 'fee_refund_pickup'
            ? 'Delivery fee refunded — order switched to pickup'
            : 'Order refunded and cancelled',
          {
            duration: 10000,
            ...(data.whatsappUrl && { action: { label: 'Send WhatsApp update', onClick: () => window.open(data.whatsappUrl, '_blank') } }),
          }
        );
      } else if (vars.action === 'cancel') {
        toast.success(
          data.cancellation_fee > 0
            ? `Uber delivery cancelled — Uber billed ${(data.cancellation_fee).toFixed(2)}`
            : 'Uber delivery cancelled'
        );
      } else {
        toast.success('Uber delivery updated');
      }
      invalidate();
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Action failed'),
  });

  const pending = act.isPending;

  const dispatchMutation = useMutation({
    mutationFn: (order_id) => base44.functions.invoke('manageUberDelivery', { action: 'dispatch', order_id }).then((r) => r.data),
    onSuccess: (data) => {
      if (!data?.ok) { toast.error(data?.error || 'Dispatch failed'); return; }
      toast.success(`Dispatched to Uber — fee ${(data.fee ?? 0).toFixed(2)}`);
      invalidate();
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Dispatch failed'),
  });

  // Failure alerts: failed dispatches not yet resolved.
  const failures = dispatches.filter((d) => d.status === 'failed' && (!d.resolution || d.resolution === 'none'));

  // Delivery orders that can be dispatched to Uber now.
  const activeDispatchOrderIds = new Set(
    dispatches.filter((d) => !['failed', 'cancelled', 'delivered'].includes(d.status)).map((d) => d.order_id)
  );
  const candidates = deliveryOrders.filter(
    (o) => ['confirmed', 'preparing', 'ready'].includes(o.status) && !activeDispatchOrderIds.has(o.id)
  );

  // What Uber has billed the vendor — the fulfilment-channel cost figures.
  const deliveredFees = dispatches.filter((d) => d.status === 'delivered').reduce((s, d) => s + (Number(d.partner_fee) || 0), 0);
  const cancellationFees = dispatches.reduce((s, d) => s + (Number(d.partner_cancellation_fee) || 0), 0);

  const handleDispatchCancel = async (d) => {
    if (await confirmDialog({
      title: 'Cancel Uber delivery?',
      body: d.pickup_deadline_note || 'Cancel this Uber delivery? Uber may bill a cancellation fee, which will be recorded in your costs.',
      tone: 'danger', confirmLabel: 'Cancel delivery', cancelLabel: 'Keep',
    })) {
      act.mutate({ action: 'cancel', payload: { dispatch_id: d.id, reason: 'vendor_requested' } });
    }
  };

  return (
    <div className="space-y-6">
      <UberConfigCard vendorId={user.id} />

      {connected && (
        <>
          {/* Uber cost report — delivery fees + cancellation fees the vendor pays */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Uber Delivery Fees Billed</CardTitle>
                <Banknote className="w-4 h-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{currency || 'CAD'} {deliveredFees.toFixed(2)}</div>
                <p className="text-xs text-gray-500 mt-1">Completed deliveries in this list</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Cancellation Fees Billed</CardTitle>
                <XCircle className="w-4 h-4 text-red-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{currency || 'CAD'} {cancellationFees.toFixed(2)}</div>
                <p className="text-xs text-gray-500 mt-1">Charged by Uber for cancelled dispatches</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Ready to Dispatch</CardTitle>
                <Truck className="w-4 h-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{candidates.length}</div>
                <p className="text-xs text-gray-500 mt-1">Delivery orders without an Uber courier</p>
              </CardContent>
            </Card>
          </div>

          <UberFailedAlerts
            failures={failures}
            currency={currency}
            pending={pending}
            onResolve={(d, resolution) => act.mutate({ action: 'resolve_failure', payload: { dispatch_id: d.id, resolution } })}
          />

          {/* Dispatch queue */}
          <Card>
            <CardHeader>
              <CardTitle>Dispatch to Uber</CardTitle>
              <CardDescription>Delivery orders with no courier yet — dispatching quotes Uber live before the delivery is created</CardDescription>
            </CardHeader>
            <CardContent>
              {candidates.length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">No delivery orders waiting for a courier.</p>
              ) : (
                <div className="space-y-3">
                  {candidates.map((o) => (
                    <div key={o.id} className="border rounded-lg p-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1 min-w-[220px]">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-sm">Order #{o.order_number}</span>
                          <Badge>{o.status}</Badge>
                        </div>
                        <p className="text-xs text-gray-500">{o.customer_name} · {o.customer_address}</p>
                        <p className="text-xs text-gray-600 mt-1">{currency} {Number(o.total_amount || 0).toFixed(2)} · delivery fee charged: {currency} {Number(o.delivery_fee || 0).toFixed(2)}</p>
                      </div>
                      <Button
                        size="sm"
                        disabled={dispatchMutation.isPending}
                        onClick={() => dispatchMutation.mutate(o.id)}
                      >
                        <Send className="w-3.5 h-3.5 mr-1.5" />
                        {dispatchMutation.isPending ? 'Dispatching…' : 'Dispatch'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <UberDispatchList
            dispatches={dispatches}
            currency={currency}
            pending={pending}
            onDispatchCancel={handleDispatchCancel}
            onSync={(d) => act.mutate({ action: 'sync', payload: { dispatch_id: d.id } })}
          />
        </>
      )}
    </div>
  );
}