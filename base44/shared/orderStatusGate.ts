// Rider gate — a self-fulfilled delivery order cannot go Out for Delivery or
// be Delivered without a rider on record. Enforced server-side by the
// updateOrderStatus function (block at out_for_delivery, backstop at
// delivered) with a backstop in manageRiderDelivery's complete-delivery path.
// Mirrored at src/lib/orderStatusGate.js for tests — keep the two in sync.
//
// "A rider on record" means a LIVE IN-HOUSE DISPATCH (DeliveryDispatch is the
// source of truth for who has an order). The order's delivery_rider_id is only
// a mirror: it passes the gate while it still resolves to an ACTIVE rider, so
// a rider who has since been deactivated can never carry an order out.

import { isDeliveryFulfilment } from "./fulfilment.ts";

export const GATED_STATUSES = ["out_for_delivery", "delivered"];

export function isDeliveryOrder(order: any): boolean {
  return isDeliveryFulfilment(order);
}

export function isAggregatorOrder(order: any): boolean {
  return order?.source === "aggregator";
}

// A live external-courier dispatch (Uber Direct / partner) fulfills the order —
// no in-house rider is required while one is active. Cancelled/failed ones don't.
export function hasActiveExternalDispatch(dispatches: any[]): boolean {
  return (dispatches || []).some(
    (d) => d && d.partner && d.partner !== "in_house" && !["cancelled", "failed"].includes(d.status)
  );
}

// The live in-house dispatch that actually has a rider on it.
export function activeInHouseDispatchWithRider(dispatches: any[]): any | null {
  return (dispatches || []).find(
    (d) => d && d.partner === "in_house" && d.rider_id && !["cancelled", "failed", "delivered"].includes(d.status)
  ) || null;
}

// Rider on record: a live in-house dispatch, or the order's mirror while it
// still resolves to an ACTIVE rider. `activeRiderIds` is the roster's active
// ids (server); when omitted — the client's advisory pre-flight — the field is
// trusted and the server makes the real call.
export function riderOnRecord(order: any, dispatches: any[], activeRiderIds?: Set<string> | null): boolean {
  if (activeInHouseDispatchWithRider(dispatches)) return true;
  const riderId = order?.delivery_rider_id;
  if (!riderId) return false;
  if (!activeRiderIds) return true;
  return activeRiderIds.has(riderId);
}

// The gate. Returns null when the transition is allowed; a reason object when
// the order is a self-fulfilled delivery with no rider on record.
export function riderGate(
  order: any,
  targetStatus: string,
  dispatches: any[],
  activeRiderIds?: Set<string> | null
) {
  if (!GATED_STATUSES.includes(targetStatus)) return null;
  if (!isDeliveryOrder(order)) return null; // pickup / dine-in / counter sales
  if (isAggregatorOrder(order)) return null; // platform orders are fulfilled by the platform
  if (hasActiveExternalDispatch(dispatches)) return null; // Uber / partner courier
  if (riderOnRecord(order, dispatches, activeRiderIds)) return null;
  return {
    code: "rider_required",
    targetStatus,
    orderId: order?.id,
    orderNumber: order?.order_number,
  };
}