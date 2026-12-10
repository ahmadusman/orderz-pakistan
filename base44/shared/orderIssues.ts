// Shared reason lists, refund-mode resolution and partial-refund math used by
// the manageOrderIssue backend function and the order-actions UI. Keeping this
// in one place guarantees the UI and the server agree on what "connected" vs
// "recorded" means and on how a partial refund is computed.

import { amountPaidOf } from './cashCompute.ts';

export const CANCEL_REASONS = [
  'item_unavailable',
  'kitchen_too_busy',
  'outside_delivery_area',
  'customer_unreachable',
  'customer_requested',
  'duplicate_order',
  'payment_failed',
  'other',
] as const;

export const REFUND_REASONS = [
  ...CANCEL_REASONS,
  'missing_item',
  'wrong_item',
  'food_quality',
  'late_delivery',
  'damaged_in_transit',
] as const;

export const ISSUE_TYPES = [
  'missing_item',
  'late',
  'wrong_item',
  'quality_complaint',
  'customer_complaint',
  'delivery_problem',
] as const;

export const REASON_LABELS: Record<string, string> = {
  item_unavailable: 'Item unavailable',
  kitchen_too_busy: 'Kitchen too busy',
  outside_delivery_area: 'Outside delivery area',
  customer_unreachable: 'Customer unreachable',
  customer_requested: 'Customer requested',
  duplicate_order: 'Duplicate order',
  payment_failed: 'Payment failed',
  missing_item: 'Missing item',
  wrong_item: 'Wrong item',
  food_quality: 'Food quality',
  late_delivery: 'Late delivery',
  damaged_in_transit: 'Damaged in transit',
  other: 'Other',
};

export const ISSUE_LABELS: Record<string, string> = {
  missing_item: 'Missing item',
  late: 'Late',
  wrong_item: 'Wrong item',
  quality_complaint: 'Quality complaint',
  customer_complaint: 'Customer complaint',
  delivery_problem: 'Delivery problem',
};

export const DESTINATION_LABELS: Record<string, string> = {
  card: 'Card',
  cash: 'Cash',
  paypal: 'PayPal',
  bank: 'Bank transfer',
};

// Determine the refund mode for an order given the vendor's payment config.
//
// CONNECTED — OrderFlow can call the provider's refund API on the vendor's
//   behalf using the vendor's OWN credentials. The money moves. Square is the
//   only connected provider (Stripe was removed as a gateway).
// RECORDED — for cash, bank, card, and historical Stripe / PayPal tenders.
//   The vendor performs the refund themselves; we only track it.
export function resolveRefundMode(order: any, vendor: any) {
  const pm = String(order?.payment_method || 'cash').toLowerCase();

  if (pm === 'card' || pm === 'stripe' || pm === 'credit_card') {
    return { mode: 'recorded', provider: 'none', destination: 'card' };
  }
  if (pm === 'paypal') {
    return { mode: 'recorded', provider: 'none', destination: 'paypal' };
  }
  if (pm === 'square') {
    // The vendor's own Square account was the original tender, so the refund
    // can be CONNECTED: manageOrderIssue resolves the OAuth token and calls
    // /v2/refunds. An unusable connection falls back to recorded there (with
    // the failure message), never silently.
    return { mode: 'connected', provider: 'square', destination: 'card' };
  }
  if (pm === 'bank_transfer' || pm === 'bank') {
    return { mode: 'recorded', provider: 'none', destination: 'bank' };
  }
  // cash / cod / anything else
  return { mode: 'recorded', provider: 'none', destination: 'cash' };
}

// Compute a partial-refund breakdown from selected item ids, or a custom amount.
// Returns the amount to refund plus the tax / delivery-fee portions so the UI
// can show the customer-facing breakdown before confirming.
// The refund cap is what was ACTUALLY COLLECTED (amount_paid; legacy paid
// orders fall back to the total) — never the order total. A short COD
// collection is refundable up to the cash that came in, and never more.
export function computePartialRefund(order: any, selectedItemIds: string[], customAmount?: number) {
  const subtotal = Number(order?.subtotal) || 0;
  const tax = Number(order?.tax_amount) || 0;
  const deliveryFee = Number(order?.delivery_fee) || 0;
  const total = Number(order?.total_amount) || 0;
  const alreadyRefunded = Number(order?.refund_total) || 0;
  const collected = Math.min(amountPaidOf(order), total);
  const maxRefundable = Math.max(0, Math.round((collected - alreadyRefunded) * 100) / 100);

  if (customAmount && customAmount > 0) {
    const amt = Math.min(Math.round(customAmount * 100) / 100, maxRefundable);
    return { amount: amt, itemRefund: amt, taxRefund: 0, deliveryFeeRefund: 0, isCustom: true, allSelected: false, maxRefundable };
  }

  const items = Array.isArray(order?.items) ? order.items : [];
  const idOf = (i: any) => i.menu_item_id || i.name;
  const selected = items.filter((i: any) => selectedItemIds.includes(idOf(i)));
  const itemRefund = selected.reduce(
    (s: number, i: any) => s + (Number(i.subtotal) || (Number(i.price) || 0) * (Number(i.quantity) || 0)),
    0
  );
  const ratio = subtotal > 0 ? itemRefund / subtotal : 0;
  const taxRefund = Math.round(tax * ratio * 100) / 100;
  const allSelected = selected.length > 0 && selected.length === items.length;
  const deliveryFeeRefund = allSelected ? deliveryFee : 0;
  const amount = Math.min(
    Math.round((itemRefund + taxRefund + deliveryFeeRefund) * 100) / 100,
    maxRefundable
  );
  return { amount, itemRefund, taxRefund, deliveryFeeRefund, isCustom: false, allSelected, maxRefundable, selectedItems: selected.map(idOf) };
}