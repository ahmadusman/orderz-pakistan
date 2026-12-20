// Card-pending payment rules shared by:
//   1. the Kitchen Display gate (mirrored client-side in src/lib/paymentBadge.js —
//      the frontend cannot import base44/, so keep the two in sync; a parity
//      test pins them together),
//   2. the POS terminal's get_online_orders (Incoming Online Orders), and
//   3. the stale card-pending sweep (sweepCardPending).
//
// THE GAP THIS CLOSES: Square is charge-after-create. The order is created
// first, then the browser tokenises and the server charges. If the browser
// dies in between, the order sits at payment_status 'pending' with a card
// payment method — indistinguishable from an unpaid cash order on the board,
// so the kitchen cooks it. Only an EVALUATED decline gets 'failed' (written
// by squareCheckout's charge handler); an abandoned in-flight charge does not.
//
// THE CASH BOUNDARY (same rule as paymentBadge / awaitingPayment): cash,
// card-on-delivery and the MANUAL pay-by-transfer methods (bank transfer,
// Raast, JazzCash, EasyPaisa) are legitimately unpaid — the customer pays the
// vendor directly — and MUST flow to the kitchen immediately. Never widen this
// set with a method that charges a card: an in-flight card charge would then
// reach the kitchen before it is paid.

import { AWAITING_VERIFICATION_STATUS } from "./manualPayments.ts";

export const CASH_FAMILY_METHODS = [
  "cash",
  "card_on_delivery",
  "bank_transfer",
  "raast",
  "jazzcash",
  "easypaisa",
  // UDHAAR (store credit): the vendor chose to carry the debt, so an unpaid
  // balance is legitimate — the food must be cooked. The receivable lives in
  // CustomerCreditLedger; this only keeps the order off the card-pending gate.
  "credit",
];

// Payment settled (or refunded money back) — always kitchen-visible.
export const SETTLED_PAYMENT_STATUSES = ["paid", "partial", "refunded"];

export function isCashFamily(paymentMethod: any): boolean {
  return CASH_FAMILY_METHODS.includes(String(paymentMethod || "").toLowerCase());
}

// "Card payment pending" — the blue badge state: an online card charge that
// has not completed. Cash-family orders at payment_status 'pending' are NOT
// card-pending; they are awaiting cash.
export function isCardPending(order: any): boolean {
  if (!order) return false;
  const ps = String(order.payment_status || "pending");
  return ps === "pending" && !isCashFamily(order.payment_method);
}

// Kitchen visibility rule — excludes EVERY case the kitchen must never cook on:
// an evaluated decline ('failed'), a card charge still in flight (card-pending)
// and a MANUAL pay-by-transfer order whose money the vendor has not yet
// confirmed ('awaiting_verification'). Returns true for settled payments of
// any method, and for unpaid cash-family orders — except a manual transfer,
// which is cash-family for revenue but not for cooking: nothing proves the
// customer sent it until the vendor says so.
export function kitchenPaymentVisible(order: any): boolean {
  if (!order) return false;
  const ps = String(order.payment_status || "pending");
  if (SETTLED_PAYMENT_STATUSES.includes(ps)) return true;
  if (ps === "failed") return false;
  if (ps === AWAITING_VERIFICATION_STATUS) return false;
  return isCashFamily(order.payment_method);
}

// Server-side query clause expressing kitchenPaymentVisible in one entity
// filter: settled of any method, or unpaid cash-family that is not awaiting
// transfer verification. 'failed' is excluded implicitly (it is neither
// settled nor unpaid-cash).
export function kitchenPaymentQueryClause() {
  return {
    $or: [
      {
        payment_method: { $in: CASH_FAMILY_METHODS },
        payment_status: { $ne: AWAITING_VERIFICATION_STATUS },
      },
      { payment_status: { $in: SETTLED_PAYMENT_STATUSES } },
    ],
  };
}

// ── THE WORK GATE (server mirror of workState in src/lib/paymentBadge.js) ──
// A payment-failed order may never be advanced to a forward status by ANY
// writer. Cancelling stays allowed. The acknowledgement flows (Order
// Management's "Cook anyway", the dashboard's "Accept anyway") clear
// payment_status to 'pending' FIRST, so they pass; every ungated surface
// hits this 409 instead of cooking an unpaid order.
export const WORK_FORWARD_STATUSES = ["confirmed", "preparing", "ready", "out_for_delivery", "delivered"];

export function failedPaymentWorkGate(
  order: any,
  targetStatus: string
): { code: string; error: string } | null {
  if (!order) return null;
  if (String(order.payment_status || "pending") !== "failed") return null;
  if (!WORK_FORWARD_STATUSES.includes(targetStatus)) return null;
  return {
    code: "payment_failed_ack_required",
    error: "Payment failed — acknowledge this order in Order Management before accepting it.",
  };
}

// ── The stale sweep ──────────────────────────────────────────────────────────

export const STALE_CARD_PENDING_MS = 15 * 60 * 1000;

// A candidate for reconciliation: a card charge that has been in flight
// longer than STALE_CARD_PENDING_MS and is not cancelled.
export function isStaleCardPending(order: any, nowMs: number): boolean {
  if (!order) return false;
  if (order.status === "cancelled") return false;
  if (!isCardPending(order)) return false;
  const created = Date.parse(order.created_date);
  if (!Number.isFinite(created)) return false;
  return nowMs - created >= STALE_CARD_PENDING_MS;
}

// Match a Square payment to an OrderFlow order: the charge request stored
// order.order_number || order.id in reference_id and "OrderFlow order <that
// same value>" in note. Both spellings of both fields are accepted, so a
// payment is never missed just because one of the two identifiers changed.
export function squarePaymentForOrder(payment: any, order: any): boolean {
  if (!payment || !order) return false;
  const ref = String(payment.reference_id || "");
  const note = String(payment.note || "");
  return (
    ref === String(order.order_number || "") ||
    ref === String(order.id || "") ||
    note.includes(`OrderFlow order ${order.order_number}`) ||
    note.includes(`OrderFlow order ${order.id}`)
  );
}

// "unreachable" is deliberately NOT a lookup value: Square being unreachable
// never reaches this table — the handler's catch decides skip directly, so a
// network failure can never be confused with a Square ANSWER of "no payment".
export type SquareLookup = "completed" | "declined" | "in_flight" | "none";

export interface SweepDecision {
  action: "promote" | "mark_failed" | "skip";
  reason?: string;
}

// THE SAFETY RULE: never mark an order failed without a real Square answer —
// only "completed" and "declined" and "none" come from Square's data itself.
// An unreachable Square never reaches this table (the handler's catch skips),
// and a payment still PENDING is also left alone (it may complete). "none"
// may only be concluded after the handler has page-walked Square's whole
// window; a truncated search is reported as "in_flight" and skipped.
export function sweepDecision(lookup: SquareLookup): SweepDecision {
  switch (lookup) {
    case "completed":
      return { action: "promote" };
    case "declined":
      return { action: "mark_failed", reason: "card declined (Square)" };
    case "none":
      return { action: "mark_failed", reason: "checkout abandoned" };
    case "in_flight":
    default:
      return { action: "skip" };
  }
}