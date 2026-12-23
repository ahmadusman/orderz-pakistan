// Assign an in-house rider to a delivery order — THE server assign path.
//
// DeliveryDispatch (in-house, active) is the source of truth for who has an
// order; Order.delivery_rider_* is a read-only mirror written by
// shared/riderMirror.ts. This file is the only place an in-house assignment is
// created, so the dashboard, the rider gate and the POS till all go through it
// (the till calls it directly, with no vendor session).
//
// Rules, unchanged: the rider belongs to the store, is active and free; the
// order is at a dispatchable stage. The status change still goes through the
// canonical writer, so it is audited and the transition rules are the same.
//
// Fixed here:
//   • The dispatch lookup is scoped to partner 'in_house' + a live status, so
//     an in-house assign can never overwrite a live Uber Direct dispatch (and
//     a cancelled/failed row is never revived).
//   • On reassign the PREVIOUS rider is released back to 'available' — before,
//     only the new rider flipped to on_delivery and the old one stayed stuck.

import { setOrderStatus } from './orderStatusWriter.ts';
import {
  IN_HOUSE_DISPATCH_QUERY,
  applyRiderMirror,
  releaseRiderIfIdle,
} from './riderMirror.ts';

export type AssignRiderResult =
  | { ok: true; dispatch: any; rider: any }
  | { ok: false; status: number; error: string };

export async function assignRiderToOrder({
  client,
  vendorId,
  order,
  riderId,
  actor,
}: {
  client: any;
  vendorId: string;
  order: any;
  riderId: string;
  actor: { id: string; name: string };
}): Promise<AssignRiderResult> {
  if (!riderId) return { ok: false, status: 400, error: 'Choose a rider to dispatch this order to.' };

  const riders = await client.entities.DeliveryRider.filter({ id: riderId, vendor_id: vendorId });
  if (!riders.length) return { ok: false, status: 404, error: 'Rider not found' };
  const rider = riders[0];
  if (!rider.is_active) return { ok: false, status: 400, error: 'Rider is not active' };
  if (rider.current_status === 'on_delivery') {
    return { ok: false, status: 400, error: 'Rider is already on a delivery' };
  }

  // A fresh dispatch moves the order out; a REASSIGN on an order that is
  // already out for delivery keeps it there (the status write below is then a
  // no-op transition). Both are the same operation to the vendor: pick a rider.
  const DISPATCHABLE = ['confirmed', 'preparing', 'ready', 'out_for_delivery'];
  if (!DISPATCHABLE.includes(order.status)) {
    return {
      ok: false,
      status: 400,
      error: `Order must be confirmed, preparing, ready or out for delivery to dispatch. Current: ${order.status}`,
    };
  }

  // Only the in-house lane — a live partner dispatch is never touched.
  const existing = await client.entities.DeliveryDispatch.filter({
    order_id: order.id,
    vendor_id: vendorId,
    ...IN_HOUSE_DISPATCH_QUERY,
  });
  const previous = existing[0] || null;

  const dispatchData = {
    vendor_id: vendorId,
    rider_id: rider.id,
    rider_name: rider.name,
    order_id: order.id,
    order_number: order.order_number,
    partner: 'in_house',
    status: 'driver_assigned',
    pickup_address: order.customer_address || '',
    dropoff_address: order.customer_address || '',
    customer_name: order.customer_name || '',
    customer_phone: order.customer_phone || '',
    estimated_pickup_time: new Date(Date.now() + 15 * 60000).toISOString(),
    estimated_delivery_time: new Date(Date.now() + 45 * 60000).toISOString(),
  };
  const dispatch = previous
    ? await client.entities.DeliveryDispatch.update(previous.id, dispatchData)
    : await client.entities.DeliveryDispatch.create(dispatchData);

  // Reassign: the rider this order is leaving goes back on the floor.
  if (previous?.rider_id && previous.rider_id !== rider.id) {
    await releaseRiderIfIdle(client, vendorId, previous.rider_id);
  }

  // The mirror follows the dispatch — id, name and phone in one write.
  await applyRiderMirror(client, order.id, dispatch);

  await setOrderStatus({
    base44: client,
    order,
    toStatus: 'out_for_delivery',
    actor: { id: actor.id, name: actor.name, type: 'pos' },
    reason: 'rider assigned',
    force: true,
  });

  await client.entities.DeliveryRider.update(rider.id, { current_status: 'on_delivery' }).catch(() => {});

  return { ok: true, dispatch, rider };
}