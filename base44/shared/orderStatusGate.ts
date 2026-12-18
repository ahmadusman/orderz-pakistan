// Rider gate — a self-fulfilled delivery order cannot go Out for Delivery or
// be Delivered without a rider on record. Enforced server-side by the
// updateOrderStatus function (block at out_for_delivery, backstop at
// delivered) with a backstop in manageRiderDelivery's complete-delivery path.
// Mirrored at src/lib/orderStatusGate.js for tests — keep the two in sync.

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

// Rider on record: the order's rider field, or a rider attached to an active
// in-house dispatch (orders assigned through the Rider Flow carry it there).
export function riderOnRecord(order: any, dispatches: any[]): boolean {
  if (order?.delivery_rider_id) return true;
  return (dispatches || []).some(
    (d) => d && d.partner === "in_house" && d.rider_id && !["cancelled", "failed"].includes(d.status)
  );
}

// The gate. Returns null when the transition is allowed; a reason object when
// the order is a self-fulfilled delivery with no rider on record.
export function riderGate(order: any, targetStatus: string, dispatches: any[]) {
  if (!GATED_STATUSES.includes(targetStatus)) return null;
  if (!isDeliveryOrder(order)) return null; // pickup / dine-in / counter sales
  if (isAggregatorOrder(order)) return null; // platform orders are fulfilled by the platform
  if (hasActiveExternalDispatch(dispatches)) return null; // Uber / partner courier
  if (riderOnRecord(order, dispatches)) return null;
  return {
    code: "rider_required",
    targetStatus,
    orderId: order?.id,
    orderNumber: order?.order_number,
  };
}