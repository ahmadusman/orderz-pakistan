// Assign an in-house rider to a delivery order.
//
// The same rules the dashboard's Delivery Management applies (rider belongs to
// the store, is active and free, the order is at a dispatchable stage), and the
// same full rider stamp — id + name + phone — because receipts and the rider
// app read the NAME, so an id-only write renders as "no rider"
// (tests/riderFieldConsistency.test.js enforces that across every Order write).
//
// It lives here so the POS till can dispatch without a vendor session, and so
// the stamp exists in exactly one place for that caller. The status change goes
// through the canonical writer, so the rider assignment is audited and the
// transition rules are unchanged.

import { setOrderStatus } from './orderStatusWriter.ts';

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

  if (!['confirmed', 'preparing', 'ready'].includes(order.status)) {
    return {
      ok: false,
      status: 400,
      error: `Order must be confirmed, preparing or ready to dispatch. Current: ${order.status}`,
    };
  }

  const existing = await client.entities.DeliveryDispatch.filter({ order_id: order.id, vendor_id: vendorId });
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
  const dispatch = existing.length > 0
    ? await client.entities.DeliveryDispatch.update(existing[0].id, dispatchData)
    : await client.entities.DeliveryDispatch.create(dispatchData);

  // Rider identity is stamped in FULL — id, name and phone — in the same write
  // that moves the order to out_for_delivery.
  await setOrderStatus({
    base44: client,
    order,
    toStatus: 'out_for_delivery',
    patch: {
      delivery_rider_id: rider.id,
      delivery_rider_name: rider.name,
      delivery_rider_phone: rider.phone,
    },
    actor: { id: actor.id, name: actor.name, type: 'pos' },
    reason: 'rider assigned',
    force: true,
  });

  await client.entities.DeliveryRider.update(rider.id, { current_status: 'on_delivery' }).catch(() => {});

  return { ok: true, dispatch, rider };
}