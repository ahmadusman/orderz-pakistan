// Pure render-conditions for the expanded order panel. THE RULE: the panel
// shows what the vendor can DO on THIS order — anything impossible for the
// order's state does not render as a disabled section with an explanation;
// it does not render at all. Every predicate here is the single source of
// truth the panel renders from, and tests/orderPanelVisibility.test.js
// asserts the behaviour against real rendered output.

import { isDeliveryFulfilment } from './fulfilment';

export const isDeliveryOrder = (order) => isDeliveryFulfilment(order);

export const isAggregatorOrder = (order) => order?.source === 'aggregator';

// The Delivery column exists only for own-rider delivery orders. Aggregator
// orders (platform-owned delivery) and every non-delivery order omit the
// column entirely — no empty box, no explanation.
export const showDeliveryColumn = (order) =>
  isDeliveryOrder(order) && !isAggregatorOrder(order);

// Cancellable: not already cancelled, and not delivered (a delivered order
// is refunded, never cancelled). When false the cancel action is absent
// from the toolbar overflow — not shown disabled in red.
export const showCancel = (order) =>
  !!order && !['cancelled', 'delivered'].includes(order.status);

// Refundable: money was collected (fully or partially) or already partially
// refunded. On an order where nothing was collected nothing at all renders —
// no "refunds are for paid orders" explanation card.
export const showRefund = (order) =>
  ['paid', 'partial'].includes(order?.payment_status) || Number(order?.refund_total) > 0;

// Record-a-payment: there IS a balance due on a live order.
export const showRecordPayment = (order, due) =>
  due > 0 && order?.status !== 'cancelled';

// COD rider collection is genuinely available only when the rider flow can
// accept it: a COD delivery with a balance due, currently out with an active
// in-house dispatch record. Otherwise nothing renders — the vendor still
// reaches the cash through "Record a payment" whenever a balance is due.
export const showCodCollection = ({ order, due, inHouseDispatch }) =>
  isDeliveryOrder(order)
  && ['cash', 'cod'].includes((order?.payment_method || 'cash').toString().toLowerCase())
  && due > 0
  && order?.status !== 'cancelled'
  && order?.status === 'out_for_delivery'
  && !!inHouseDispatch;

// An item's modifiers as one flat display list: addons + customizations.
// Rendered as a wrapped list under the item, never a full-width comma run.
export const modifiersOf = (item) => [
  ...(item?.addons || []),
  ...(item?.customizations || []).map((c) => `${c.group}: ${c.option}`),
];