// WHO HAS THE ORDER — browser mirror of base44/shared/riderMirror.ts.
//
// An in-house DeliveryDispatch (partner 'in_house', active status) is the
// record of which rider holds an order; Order.delivery_rider_* is a read-only
// mirror of it. Every surface that SHOWS the rider reads the dispatch first and
// falls back to the order field only for rows the backfill has not reached yet.
// tests/riderFieldConsistency.test.js keeps this list in step with the server
// copy — edit both or neither.

export const IN_HOUSE_ACTIVE_STATUSES = [
  'quote_requested',
  'quote_received',
  'dispatched',
  'driver_assigned',
  'picked_up',
  'in_transit',
];

export const DISPATCH_DEAD_STATUSES = ['delivered', 'cancelled', 'failed'];

export function isInHouseDispatch(dispatch) {
  return !!dispatch && dispatch.partner === 'in_house';
}

export function isActiveDispatch(dispatch) {
  return !!dispatch && !DISPATCH_DEAD_STATUSES.includes(dispatch.status);
}

export function isActiveInHouseDispatch(dispatch) {
  return isInHouseDispatch(dispatch) && isActiveDispatch(dispatch);
}

// The live in-house dispatch among `dispatches` (newest first), or null.
export function activeInHouseDispatch(dispatches) {
  return (dispatches || [])
    .filter(isActiveInHouseDispatch)
    .sort((a, b) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime())[0] || null;
}

// The rider an order is with, as the UI should show them: the dispatch wins,
// the order's mirror is the fallback (legacy rows), the roster fills the phone.
// Returns null when nobody is assigned.
export function assignedRiderOf(order, dispatches, riders) {
  if (!order) return null;
  const live = activeInHouseDispatch(
    (dispatches || []).filter((d) => d?.order_id === order.id)
  );
  const id = live?.rider_id || order.delivery_rider_id || null;
  if (!id) return null;
  const rider = (riders || []).find((r) => r.id === id) || null;
  return {
    id,
    name: live?.rider_name || order.delivery_rider_name || rider?.name || '',
    phone: rider?.phone || order.delivery_rider_phone || '',
    dispatchId: live?.id || null,
  };
}