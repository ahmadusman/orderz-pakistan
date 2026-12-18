import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Bike, UserPlus, Truck, Store, XCircle, Loader2 } from 'lucide-react';
import RiderFormDialog from '@/components/delivery/RiderFormDialog';

// Inline resolution for the rider gate. Shown when updateOrderStatus refuses a
// transition (409 rider_required): the order is a self-fulfilled delivery
// with no rider on record. Every option completes right here — assign a rider
// (and finish the blocked move), add a rider, hand off to an Uber Direct
// courier, switch to pickup (fee refunded via the central refund workflow when
// paid, removed otherwise), or cancel with a full refund.
//
// Self-contained: the 409 payload carries the rider roster, Uber availability
// and the order's fee/payment state, so no page needs to pre-fetch anything.
export default function RiderGateDialog({ gate, currency, onResolved, onClose }) {
  const [busy, setBusy] = useState(null); // 'assign' | 'uber' | 'pickup' | 'cancel'
  const [riderId, setRiderId] = useState('');
  const [showAddRider, setShowAddRider] = useState(false);
  const [localRiders, setLocalRiders] = useState(gate?.riders || []);

  // A fresh 409 payload (different order, or same order after roster changes)
  // must reset the in-dialog selection state.
  useEffect(() => {
    setLocalRiders(gate?.riders || []);
    setRiderId('');
    setShowAddRider(false);
  }, [gate]);

  if (!gate || !gate.order) return null;
  const { order, target_status: target } = gate;
  const fee = Number(order.delivery_fee) || 0;
  const paid = order.payment_status === 'paid';

  const invoke = async (fn, payload) => {
    const res = await base44.functions.invoke(fn, payload);
    return res.data;
  };

  const assignRider = async (rider) => {
    if (!rider) return;
    setBusy('assign');
    try {
      // The SERVER assign path owns the in-house dispatch (the source of truth)
      // and the order's rider mirror — the browser never writes rider fields.
      await invoke('manageRiderDelivery', { action: 'assign_rider', order_id: order.id, rider_id: rider.id });
      // A rider is now on record — the blocked transition passes the gate.
      await invoke('updateOrderStatus', { action: 'set_status', order_id: order.id, status: target });
      toast.success(`${rider.name} assigned — ${target === 'delivered' ? 'order marked delivered' : 'order is out for delivery'}`);
      onResolved?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || 'Could not assign rider');
    } finally {
      setBusy(null);
    }
  };

  const dispatchUber = async () => {
    setBusy('uber');
    try {
      await invoke('manageUberDelivery', { action: 'dispatch', order_id: order.id });
      toast.success('Uber Direct courier requested — track it under Delivery Management');
      onResolved?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || 'Could not dispatch Uber');
    } finally {
      setBusy(null);
    }
  };

  const switchToPickup = async () => {
    setBusy('pickup');
    try {
      if (paid && fee > 0) {
        // Money path first — the fee refund routes through the central refund
        // workflow so it reconciles at Day End like any other refund.
        await invoke('manageOrderIssue', {
          action: 'refund', order_id: order.id, kind: 'partial', customAmount: fee,
          reason: 'other', note: 'Delivery fee refunded — order switched to pickup (no rider available)',
        });
      }
      await invoke('updateOrderStatus', { action: 'switch_to_pickup', order_id: order.id });
      toast.success(
        paid && fee > 0
          ? `Switched to pickup — delivery fee ${currency} ${fee.toFixed(2)} refunded`
          : fee > 0
            ? `Switched to pickup — delivery fee ${currency} ${fee.toFixed(2)} removed`
            : 'Switched to pickup'
      );
      onResolved?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || 'Could not switch to pickup');
    } finally {
      setBusy(null);
    }
  };

  const cancelWithRefund = async () => {
    setBusy('cancel');
    try {
      const res = await invoke('manageOrderIssue', {
        action: 'cancel', order_id: order.id, reason: 'other',
        note: 'No rider available', share_reason_with_customer: false,
      });
      if (res?.requiresRefund) {
        await invoke('manageOrderIssue', {
          action: 'refund', order_id: order.id, kind: 'full',
          reason: 'other', note: 'Full refund — order cancelled (no rider available)',
        });
        toast.success('Order cancelled — full refund issued');
      } else {
        toast.success('Order cancelled');
      }
      onResolved?.();
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || 'Could not cancel order');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bike className="w-5 h-5 text-teal-600" />
            Rider required — #{order.order_number}
          </DialogTitle>
          <DialogDescription>
            This order is a self-fulfilled delivery with no rider on record. Choose how to get it to the customer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {/* 1 — Assign an existing rider */}
          <div className="border border-teal-200 rounded-xl p-4 bg-teal-50/40">
            <h4 className="font-semibold text-sm text-teal-800">Assign a rider</h4>
            {localRiders.length > 0 ? (
              <div className="flex gap-2 mt-2">
                <Select value={riderId} onValueChange={setRiderId}>
                  <SelectTrigger className="flex-1 bg-white">
                    <SelectValue placeholder="Choose rider…" />
                  </SelectTrigger>
                  <SelectContent>
                    {localRiders.map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.name} · {r.vehicle_type}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  className="bg-teal-600 hover:bg-teal-700"
                  disabled={!riderId || !!busy}
                  onClick={() => assignRider(localRiders.find((r) => r.id === riderId))}
                >
                  {busy === 'assign' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Assign'}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-gray-500 mt-1">
                No riders yet — add one now and assign in a single step.
              </p>
            )}
            <button
              onClick={() => setShowAddRider(true)}
              disabled={!!busy}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add rider
            </button>
            <RiderFormDialog
              open={showAddRider}
              onOpenChange={setShowAddRider}
              vendorId={order.vendor_id}
              onSaved={(rider) => {
                setLocalRiders((prev) => [...prev, rider]);
                assignRider(rider);
              }}
            />
          </div>

          {/* 2 — Hand off to Uber Direct */}
          {gate.uber_direct_available && (
            <button
              onClick={dispatchUber}
              disabled={!!busy}
              className="w-full border border-gray-200 rounded-xl p-4 flex items-center gap-3 text-left hover:bg-gray-50 transition disabled:opacity-50"
            >
              {busy === 'uber' ? <Loader2 className="w-5 h-5 animate-spin text-gray-500" /> : <Truck className="w-5 h-5 text-gray-600" />}
              <div>
                <p className="font-semibold text-sm text-gray-800">Dispatch Uber Direct</p>
                <p className="text-xs text-gray-500">A courier picks it up and delivers — no rider needed.</p>
              </div>
            </button>
          )}

          {/* 3 — Switch to pickup */}
          <button
            onClick={switchToPickup}
            disabled={!!busy}
            className="w-full border border-gray-200 rounded-xl p-4 flex items-center gap-3 text-left hover:bg-gray-50 transition disabled:opacity-50"
          >
            {busy === 'pickup' ? <Loader2 className="w-5 h-5 animate-spin text-gray-500" /> : <Store className="w-5 h-5 text-gray-600" />}
            <div>
              <p className="font-semibold text-sm text-gray-800">Switch to pickup</p>
              <p className="text-xs text-gray-500">
                {fee > 0
                  ? paid
                    ? `Customer picks up — the ${currency} ${fee.toFixed(2)} delivery fee is refunded.`
                    : `Customer picks up — the ${currency} ${fee.toFixed(2)} delivery fee is removed.`
                  : 'Customer picks up — this order has no delivery fee.'}
              </p>
            </div>
          </button>

          {/* 4 — Cancel with full refund */}
          <button
            onClick={cancelWithRefund}
            disabled={!!busy}
            className="w-full border border-red-200 rounded-xl p-4 flex items-center gap-3 text-left hover:bg-red-50 transition disabled:opacity-50"
          >
            {busy === 'cancel' ? <Loader2 className="w-5 h-5 animate-spin text-red-500" /> : <XCircle className="w-5 h-5 text-red-600" />}
            <div>
              <p className="font-semibold text-sm text-red-700">Cancel with full refund</p>
              <p className="text-xs text-red-500">
                {paid
                  ? `The full ${currency} ${Number(order.total_amount || 0).toFixed(2)} is refunded to the customer.`
                  : 'The order is cancelled — nothing was collected.'}
              </p>
            </div>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}