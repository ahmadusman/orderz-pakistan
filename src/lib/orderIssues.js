// Frontend mirror of base44/shared/orderIssues.ts. The UI and the
// manageOrderIssue backend function must agree on reason lists and on the
// connected-vs-recorded distinction, so this stays in sync with the shared
// module. Keep both updated together.

import { amountPaidOf } from './cashCompute';

export const CANCEL_REASONS = [
  'item_unavailable', 'kitchen_too_busy', 'outside_delivery_area',
  'customer_unreachable', 'customer_requested', 'duplicate_order',
  'payment_failed', 'other',
];

export const REFUND_REASONS = [
  ...CANCEL_REASONS,
  'missing_item', 'wrong_item', 'food_quality', 'late_delivery', 'damaged_in_transit',
];

export const ISSUE_TYPES = [
  'missing_item', 'late', 'wrong_item', 'quality_complaint',
  'customer_complaint', 'delivery_problem',
];

export const REASON_LABELS = {
  item_unavailable: 'Item unavailable', kitchen_too_busy: 'Kitchen too busy',
  outside_delivery_area: 'Outside delivery area', customer_unreachable: 'Customer unreachable',
  customer_requested: 'Customer requested', duplicate_order: 'Duplicate order',
  payment_failed: 'Payment failed', missing_item: 'Missing item', wrong_item: 'Wrong item',
  food_quality: 'Food quality', late_delivery: 'Late delivery', damaged_in_transit: 'Damaged in transit',
  other: 'Other',
};

export const ISSUE_LABELS = {
  missing_item: 'Missing item', late: 'Late', wrong_item: 'Wrong item',
  quality_complaint: 'Quality complaint', customer_complaint: 'Customer complaint',
  delivery_problem: 'Delivery problem',
};

export const DESTINATION_LABELS = { card: 'Card', cash: 'Cash', paypal: 'PayPal', bank: 'Bank transfer' };

// Resolve refund mode. Stripe was removed as a gateway, so card refunds are
// recorded (the vendor completes them in their own dashboard). Square stays
// the only connected refund provider. Historical Stripe/PayPal orders map to
// recorded destinations so old records keep resolving correctly.
export function resolveRefundMode(order, vendor) {
  const pm = String(order?.payment_method || 'cash').toLowerCase();
  if (pm === 'card' || pm === 'stripe' || pm === 'credit_card') {
    return { mode: 'recorded', provider: 'none', destination: 'card' };
  }
  if (pm === 'paypal') return { mode: 'recorded', provider: 'none', destination: 'paypal' };
  if (pm === 'square') return { mode: 'connected', provider: 'square', destination: 'card' };
  if (pm === 'bank_transfer' || pm === 'bank') return { mode: 'recorded', provider: 'none', destination: 'bank' };
  return { mode: 'recorded', provider: 'none', destination: 'cash' };
}

// Click-time refund outcome — mirrors the server's decision in
// manageOrderIssue doRefund. A connected refund silently downgrades to
// recorded when the order carries no gateway payment reference, so the
// confirmation must never promise a money movement that will not happen.
export function resolveRefundOutcome(order, vendor) {
  const mode = resolveRefundMode(order, vendor);
  if (mode.mode === 'connected' && !order?.payment_reference) {
    return { mode: 'recorded', provider: 'none', destination: 'card', noReference: true };
  }
  return { ...mode, noReference: false };
}

// The one-line refund confirmation, computed at click time from the real
// conditions. Never guesses optimistically: when money does not move, the
// line says so in plain words.
export function refundOutcomeLine(outcome, amount, currency) {
  const money = `${currency ? currency + ' ' : ''}${Number(amount).toFixed(2)}`;
  if (outcome.mode === 'connected') {
    const who = 'Square';
    return `${who} will return ${money} to the customer's card. Usually 3–10 business days.`;
  }
  if (outcome.destination === 'cash') {
    return `You hand back ${money} in cash. This records it and adjusts your till.`;
  }
  const where = outcome.destination === 'paypal' ? 'PayPal' : outcome.destination === 'bank' ? 'your bank transfer' : 'your payment provider';
  return `This records a ${money} refund only — no money moves. Complete the refund yourself in ${where}.`;
}

export function computePartialRefund(order, selectedItemIds, customAmount) {
  const subtotal = Number(order?.subtotal) || 0;
  const tax = Number(order?.tax_amount) || 0;
  const deliveryFee = Number(order?.delivery_fee) || 0;
  const total = Number(order?.total_amount) || 0;
  const alreadyRefunded = Number(order?.refund_total) || 0;
  // Refunds cap at what was ACTUALLY COLLECTED (amount_paid; legacy paid
  // orders fall back to the total) — never the order total.
  const collected = Math.min(amountPaidOf(order), total);
  const maxRefundable = Math.max(0, Math.round((collected - alreadyRefunded) * 100) / 100);

  if (customAmount && customAmount > 0) {
    const amt = Math.min(Math.round(customAmount * 100) / 100, maxRefundable);
    return { amount: amt, itemRefund: amt, taxRefund: 0, deliveryFeeRefund: 0, isCustom: true, allSelected: false, maxRefundable };
  }

  const items = Array.isArray(order?.items) ? order.items : [];
  const idOf = (i) => i.menu_item_id || i.name;
  const selected = items.filter((i) => selectedItemIds.includes(idOf(i)));
  const itemRefund = selected.reduce((s, i) => s + (Number(i.subtotal) || (Number(i.price) || 0) * (Number(i.quantity) || 0)), 0);
  const ratio = subtotal > 0 ? itemRefund / subtotal : 0;
  const taxRefund = Math.round(tax * ratio * 100) / 100;
  const allSelected = selected.length > 0 && selected.length === items.length;
  const deliveryFeeRefund = allSelected ? deliveryFee : 0;
  const amount = Math.min(Math.round((itemRefund + taxRefund + deliveryFeeRefund) * 100) / 100, maxRefundable);
  return { amount, itemRefund, taxRefund, deliveryFeeRefund, isCustom: false, allSelected, maxRefundable, selectedItems: selected.map(idOf) };
}