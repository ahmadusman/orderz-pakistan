// Orders awaiting an ONLINE gateway payment are not sales yet. They are
// created in the `awaiting_payment` state: invisible to the vendor's active
// board, silent to the alert path, excluded from revenue — until the payment
// capture completes, which promotes them to a real order and fires everything
// then (alert, WhatsApp prompt, revenue).
//
// The capture-flow gateways themselves (Stripe / PayPal) have been removed;
// Square charges existing orders directly and never uses this state. The
// machinery is kept for the two things that still need it:
//   1. squareCheckout's charge path (awaitingTransition / boardStatusAfterCapture);
//   2. updateOrderStatus's guard for HISTORICAL orders already sitting in
//      awaiting_payment from before the removal — they can only be cancelled.
//
// THE CASH BOUNDARY: cash, card-on-delivery and bank-transfer orders are
// legitimately unpaid and MUST appear on the board immediately. Only
// capture-flow gateways hide an order. Never widen this set to a method that
// is settled outside a capture call.
export const AWAITING_STATUS = "awaiting_payment";

// No customer-facing gateway creates orders in the awaiting state anymore.
// Square is deliberately NOT here: its checkout charges an already-created
// order and is settled inside that same capture call.
export const GATEWAY_PAYMENT_METHODS: string[] = [];

export function isGatewayPaymentMethod(pm: any): boolean {
  return GATEWAY_PAYMENT_METHODS.includes(String(pm || "").toLowerCase());
}

// The board status a captured order becomes: a scheduled order returns to
// scheduled (its activation flow runs as normal), everything else to pending.
export function boardStatusAfterCapture(order: any): string {
  return order?.is_scheduled ? "scheduled" : "pending";
}

export interface AwaitingTransition {
  toStatus: string;
  shouldAlert: boolean;
}

// Pure decision block for the capture path (tested without network):
//   null                      → no transition (already on the board; no alert —
//                               a capture retry must never re-fire it)
//   { cancelled: true }       → the order was auto-cancelled; refuse the capture
//   { toStatus, shouldAlert } → promote to a real order and fire the alert once
export function awaitingTransition(order: any): AwaitingTransition | { cancelled: true } | null {
  if (!order) return null;
  if (order.status === "cancelled") return { cancelled: true };
  if (order.status !== AWAITING_STATUS) return null;
  return { toStatus: boardStatusAfterCapture(order), shouldAlert: true };
}

// Status-gate rule for an order in awaiting_payment, enforced by the canonical
// updateOrderStatus set_status. Returns null when the transition is allowed,
// otherwise { code, error }. The ONLY staff transition out of awaiting_payment
// is → cancelled, and only when:
//   1. no money was collected (amount_paid 0, payment_status not paid/refunded)
//      — a paid order is refunded, never cancelled;
//   2. a cancellation reason is supplied, so the frozen cancellation record is
//      written in the SAME update as the status.
// Promotion to pending/scheduled stays owned by the capture path
// (promoteOrderPaid), which writes amount_paid in the same write — set_status
// can never put an unpaid online order on the board.
export function awaitingPaymentStatusGate(order: any, target: string, cancellationReason?: string): { code: string; error: string } | null {
  if (!order || order.status !== AWAITING_STATUS) return null;
  if (target !== "cancelled") {
    return {
      code: "awaiting_payment_promotion_reserved",
      error: "This order is waiting for its online payment. It moves to the board only when the payment is captured; it can otherwise only be cancelled.",
    };
  }
  if (Number(order.amount_paid) > 0 || order.payment_status === "paid" || order.payment_status === "refunded") {
    return { code: "paid_refund_instead", error: "This order has money collected — refund it instead of cancelling." };
  }
  if (!String(cancellationReason || "").trim()) {
    return { code: "cancellation_reason_required", error: "A cancellation reason is required to cancel an order awaiting payment." };
  }
  return null;
}