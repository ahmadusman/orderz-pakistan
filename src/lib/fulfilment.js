// FULFILMENT — browser mirror of base44/shared/fulfilment.ts.
//
// Order.order_type is CANONICAL; Order.delivery_type is a DERIVED MIRROR
// written only from fulfilmentOf(order_type). Every frontend surface that
// buckets, filters or labels an order by how it is fulfilled calls
// orderFulfilment(order) / isDeliveryFulfilment(order) — never the mirror.
//
// The two copies are drift-guarded by tests/fulfilmentParity.test.js: change
// one, change the other.

export const FULFILMENT_VALUES = ['pickup', 'delivery', 'dine_in'];

// pickup, counter and kiosk are all collected in person; dine_in and delivery
// are themselves. Unknown/missing reads as pickup, never an invalid value.
export function fulfilmentOf(orderType) {
  const t = String(orderType || '').trim().toLowerCase().replace(/-/g, '_');
  if (t === 'delivery') return 'delivery';
  if (t === 'dine_in' || t === 'dinein') return 'dine_in';
  return 'pickup';
}

// Read the CANONICAL field; only a row that predates order_type falls back to
// the mirror.
export function orderFulfilment(order) {
  return fulfilmentOf(order?.order_type || order?.delivery_type || null);
}

export function isDeliveryFulfilment(order) {
  return orderFulfilment(order) === 'delivery';
}