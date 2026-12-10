// Pure decision + request-building core for Square ONLINE card payments
// (squareCheckout). Kept free of any runtime import so the vitest suite can
// exercise it directly — the function wires it to the vendor's OAuth token.
//
// AUTHORITY MODEL: the client supplies only the browser TOKENISED card
// ("cnon:…" from the Square Web Payments SDK). Card data never reaches
// OrderFlow. The amount is NEVER taken from the client — it is read from the
// stored order total, exactly like vendorPayment does for Stripe/PayPal.

// ISO-4217 minor-unit exponents (mirrors squareClient.ts's moneyExp, which
// cannot be imported here because it pulls in the base44:runtime secrets
// module that does not resolve under vitest).
const CURRENCY_EXPONENTS: Record<string, number> = {
  JPY: 0, KRW: 0, VND: 0, CLP: 0,
  BHD: 3, KWD: 3, OMR: 3,
};

export function toMinor(amount: number, currency: string): number {
  const exp = CURRENCY_EXPONENTS[String(currency || '').toUpperCase()] ?? 2;
  return Math.round((amount || 0) * Math.pow(10, exp));
}

// ── Charge guard (order-level preconditions, decided before any network call) ─
export type ChargeGuard =
  | { ok: 'charge' }
  | { ok: 'already_paid' }
  | { ok: 'cancelled' }
  | { ok: false; error: string };

export function chargeGuard(order: any): ChargeGuard {
  if (!order) return { ok: false, error: 'Order not found' };
  if (order.payment_status === 'paid') return { ok: 'already_paid' };
  if (order.status === 'cancelled') return { ok: 'cancelled' };
  if (!(Number(order.total_amount) > 0)) return { ok: false, error: 'Order total is invalid' };
  return { ok: 'charge' };
}

// ── Charge request (deterministic idempotency = the double-submit guard) ──────
//
// The idempotency key is DERIVED FROM THE ORDER ID — never from the attempt.
// A double-click, a network timeout + retry, or a second browser tab charging
// the same order all hit Square with the SAME key, and Square answers every
// repeat with the ORIGINAL payment instead of creating a second one. A double
// submit therefore cannot double-charge.
// Charge attempt number: 1 unless the order's payment_failure_reason records a
// previous evaluated failure ("attempt N"). A retried charge on an order whose
// card was already declined must get a FRESH Square idempotency key — replaying
// the original key returns Square's stored FAILED payment instead of
// evaluating the new card — while a plain double-submit (order merely unpaid,
// no failure recorded) keeps the SAME key and cannot double-charge.
export function chargeAttempt(order: any): number {
  const m = /attempt (\d+)/.exec(String(order?.payment_failure_reason || ""));
  return m ? Math.max(1, Number(m[1])) : 1;
}

export function buildChargeRequest(order: any, integration: any, currency: string, attempt = 1) {
  const creds = integration?.credentials || {};
  const amountMinor = toMinor(Number(order.total_amount), currency);
  return {
    idempotency_key: attempt > 1 ? `of-checkout-${order.id}-a${attempt}` : `of-checkout-${order.id}`,
    source_id: 'cnon:__TOKENIZED_IN_BROWSER__',
    amount_money: { amount: amountMinor, currency },
    location_id: creds.location_id,
    reference_id: order.order_number || order.id,
    note: `OrderFlow order ${order.order_number || order.id}`,
    autocomplete: true,
  };
}

// ── Charge verification (the response must prove the money moved at the
//    right amount before the order is released) ────────────────────────────────
export function verifySquareCharge(payment: any, expectedMinor: number):
  { ok: true; paymentId: string } | { ok: false; error: string } {
  const p = payment?.payment;
  if (!p) return { ok: false, error: 'Square did not return a payment record' };
  if (p.status !== 'COMPLETED') {
    return { ok: false, error: `Payment did not complete (Square status: ${p.status || 'unknown'})` };
  }
  const charged = p.amount_money?.amount;
  if (charged != null && Number(charged) !== Number(expectedMinor)) {
    return { ok: false, error: 'Charged amount does not match the order total' };
  }
  return { ok: true, paymentId: p.id };
}

// ── Mirror guard (item 6 — the no-double-counting rule) ──────────────────────
//
// A payment taken THROUGH Square already exists in the vendor's Square account
// as a real card payment. Mirroring it would create a second EXTERNAL payment
// record for the same sale — double-counting the vendor's Square reporting.
// Orders paid by every OTHER method (cash, Stripe, PayPal, card-on-delivery…)
// keep mirroring as before.
export function shouldMirrorPaidOrderToSquare(order: any): boolean {
  if (!order) return false;
  if (order.payment_status !== 'paid' || order.status === 'cancelled') return false;
  return String(order.payment_method || '').toLowerCase() !== 'square';
}

// ── Refund request ────────────────────────────────────────────────────────────
// Keyed by the order id + the refund position (what had been refunded BEFORE
// this attempt), so retries of the same attempt deduplicate while a second,
// different partial refund gets its own key.
export function buildSquareRefundRequest(order: any, amount: number, currency: string, alreadyRefunded = 0) {
  return {
    idempotency_key: `of-sq-refund-${order.id}-${Math.round((alreadyRefunded || 0) * 100)}`,
    payment_id: order.payment_reference,
    amount_money: { amount: toMinor(Number(amount), currency), currency },
    reason: `OrderFlow refund — order ${order.order_number || order.id}`,
  };
}

// ── Checkout availability (what the customer sees before Square is offered) ──
// The expired/revoked-connection rule lives in the function (it probes the
// token, which needs the runtime); the pure part is the connection shape.
export function squareCheckoutAvailability(integration: any): { available: boolean; reason?: string } {
  if (!integration || integration.status !== 'connected') return { available: false, reason: 'not_connected' };
  const creds = integration.credentials || {};
  if (!creds.access_token && !creds.refresh_token) return { available: false, reason: 'not_connected' };
  if (!creds.location_id) return { available: false, reason: 'no_location' };
  return { available: true };
}