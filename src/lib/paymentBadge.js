// One honest payment state per order, in words — the label staff read on
// every order row and in the panel's Money tab. Single source of truth:
// OrderRow and MoneyColumn both render from this helper, so the wording and
// colours can never drift between surfaces.
//
// THE CASH BOUNDARY (mirrors base44/shared/awaitingPayment.ts): cash,
// card-on-delivery and bank-transfer orders are legitimately unpaid and MUST
// stay in the normal flow — they read "Awaiting cash", never as a failure.
// Every other unpaid order is an online card charge that has not completed.
//
// 'failed' (a declined Square charge, written by the gateway at charge time)
// is unmistakable: red, isFailed true — the kitchen never sees the order
// until staff acknowledge it deliberately in Order Management.
import { AWAITING_VERIFICATION_STATUS } from '@/lib/manualPayments';

export const CASH_FAMILY_METHODS = [
  'cash',
  'card_on_delivery',
  'bank_transfer',
  'raast',
  'jazzcash',
  'easypaisa',
];

// Udhaar (store credit) is legitimately unpaid too — the vendor carries the
// debt — so it must never read as a card-pending order or be held off the
// kitchen. It is NOT part of the cash family above: its badge is its own
// ("On udhaar"), so the two lists stay separate.
export const LEGITIMATELY_UNPAID_METHODS = [...CASH_FAMILY_METHODS, 'credit'];

export function paymentBadge(order) {
  const ps = String(order?.payment_status || 'pending');
  const pm = String(order?.payment_method || 'cash').toLowerCase();
  if (ps === 'paid') {
    return { label: 'Paid', cls: 'bg-vd-accentSoft text-vd-accentText', isFailed: false };
  }
  if (ps === 'partial') {
    return { label: 'Partially paid', cls: 'bg-vd-warnChip text-vd-warnChipText', isFailed: false };
  }
  if (ps === 'refunded') {
    return { label: 'Refunded', cls: 'bg-vd-muted text-vd-meta', isFailed: false };
  }
  if (ps === 'failed') {
    return { label: 'Payment failed', cls: 'bg-vd-dangerChip text-vd-dangerChipText', isFailed: true };
  }
  if (ps === AWAITING_VERIFICATION_STATUS) {
    return { label: 'Awaiting payment verification', cls: 'bg-vd-infoChip text-vd-infoChipText', isFailed: false };
  }
  if (pm === 'credit') {
    return { label: 'On udhaar', cls: 'bg-vd-warnChip text-vd-warnChipText', isFailed: false };
  }
  if (CASH_FAMILY_METHODS.includes(pm)) {
    return { label: 'Awaiting cash', cls: 'bg-vd-warnChip text-vd-warnChipText', isFailed: false };
  }
  return { label: 'Card payment pending', cls: 'bg-vd-infoChip text-vd-infoChipText', isFailed: false };
}

// ── Kitchen / prep-surface visibility (mirror of base44/shared/cardPending.ts) ─
// 'failed' AND 'card payment pending' (a Square charge still in flight — the
// browser died between order creation and the charge returning) never reach
// the Kitchen Display or the POS Incoming Online Orders list. Cash,
// card-on-delivery and bank transfer are legitimately unpaid and keep flowing.
// A parity test (tests/cardPendingSweep.test.js) pins this copy to the shared one.
export const SETTLED_PAYMENT_STATUSES = ['paid', 'partial', 'refunded'];

export function isCardPending(order) {
  const ps = String(order?.payment_status || 'pending');
  return ps === 'pending' && !LEGITIMATELY_UNPAID_METHODS.includes(String(order?.payment_method || 'cash').toLowerCase());
}

export function kitchenPaymentVisible(order) {
  const ps = String(order?.payment_status || 'pending');
  if (SETTLED_PAYMENT_STATUSES.includes(ps)) return true;
  if (ps === 'failed') return false;
  // A manual pay-by-transfer order whose money the vendor has not confirmed
  // never reaches a prep surface — nothing proves it was sent.
  if (ps === AWAITING_VERIFICATION_STATUS) return false;
  return LEGITIMATELY_UNPAID_METHODS.includes(String(order?.payment_method || 'cash').toLowerCase());
}

// Query clause expressing kitchenPaymentVisible in one entity filter:
// settled of any method, or unpaid cash-family that is not awaiting transfer
// verification. 'failed' is excluded implicitly (it is neither settled nor
// unpaid-cash).
export function kitchenPaymentQueryClause() {
  return {
    $or: [
      {
        payment_method: { $in: LEGITIMATELY_UNPAID_METHODS },
        payment_status: { $ne: AWAITING_VERIFICATION_STATUS },
      },
      { payment_status: { $in: SETTLED_PAYMENT_STATUSES } },
    ],
  };
}

// ── THE ONE workability decision (mirror of failedPaymentWorkGate in
// base44/shared/cardPending.ts — a parity test pins the two together) ──
// Every surface that can accept or advance an order asks THIS helper, never
// its own judgement: "can this order be worked on, and what should it say?".
// A failed card charge reads "Payment failed" and is NOT workable with one
// press — it needs the deliberate two-step acknowledgement. LiveOrdersStrip,
// OrderRow and the standalone orders card all route through this.
export const WORK_FORWARD_STATUSES = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];

export function workState(order) {
  const pay = paymentBadge(order);
  // A manual transfer nobody has confirmed cannot be accepted: the vendor would
  // be cooking an order it has no proof was paid for. Verify it in Pending
  // Payments (or cancel it) — never a one-press accept.
  if (String(order?.payment_status || '') === AWAITING_VERIFICATION_STATUS) {
    return {
      ...pay,
      workable: false,
      requiresAck: false,
      blockedReason: 'Payment awaiting verification — confirm it in Pending Payments first',
    };
  }
  if (pay.isFailed) {
    return {
      ...pay,
      workable: false,
      requiresAck: true,
      blockedReason: 'Payment failed — acknowledge this order before accepting it',
    };
  }
  return { ...pay, workable: true, requiresAck: false, blockedReason: null };
}