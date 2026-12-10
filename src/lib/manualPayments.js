// Frontend twin of base44/shared/manualPayments.ts — the frontend cannot
// import base44/, so the method list, the labels and the workability rule are
// mirrored here. tests/manualPayments.test.js pins the two together so they
// cannot drift.
//
// A manual pay-by-transfer order is created in payment_status
// 'awaiting_verification': the customer has (or says they have) sent the money
// to the vendor's own bank account or wallet, and only the vendor can confirm
// it. Until then the order is never paid, never workable and never
// kitchen-visible.

export const AWAITING_VERIFICATION_STATUS = 'awaiting_verification';

export const MANUAL_TRANSFER_METHODS = ['bank_transfer', 'raast', 'jazzcash', 'easypaisa'];

export const MANUAL_METHOD_LABELS = {
  payfast: 'PayFast',
  bank_transfer: 'Bank Transfer / Interac',
  raast: 'Raast',
  jazzcash: 'JazzCash',
  easypaisa: 'EasyPaisa',
};

export function isManualTransferMethod(method) {
  return MANUAL_TRANSFER_METHODS.includes(String(method || '').toLowerCase());
}

export function manualMethodLabel(method) {
  return MANUAL_METHOD_LABELS[String(method || '').toLowerCase()] || 'Bank Transfer';
}

export function isAwaitingVerification(order) {
  return String(order?.payment_status || '') === AWAITING_VERIFICATION_STATUS;
}

// The fields the customer must copy, per method, read from the public-safe
// PublicVendorProfile.vendor_payment_methods.<method> object.
export const MANUAL_METHOD_FIELDS = {
  bank_transfer: [
    ['Bank name', 'bank_name'],
    ['Account title', 'account_title'],
    ['Account number', 'account_number'],
    ['IBAN', 'iban'],
    ['Interac e-Transfer', 'email_or_phone'],
  ],
  raast: [
    ['Account title', 'account_title'],
    ['Raast ID', 'raast_id'],
  ],
  jazzcash: [
    ['Account title', 'account_title'],
    ['Mobile number', 'mobile_number'],
  ],
  easypaisa: [
    ['Account title', 'account_title'],
    ['Mobile number', 'mobile_number'],
  ],
};

// Ordered [label, value] rows with empty fields dropped — what the transfer
// screen renders beside a copy button.
export function manualTransferRows(method, data) {
  const fields = MANUAL_METHOD_FIELDS[String(method || '').toLowerCase()] || [];
  return fields
    .map(([label, key]) => [label, String(data?.[key] || '').trim()])
    .filter(([, value]) => value);
}

// ── Workability (mirror of manualVerificationWorkGate) ────────────────────
export const WORK_FORWARD_STATUSES = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];

export function manualVerificationWorkGate(order, targetStatus) {
  if (!order || !isAwaitingVerification(order)) return null;
  if (!WORK_FORWARD_STATUSES.includes(targetStatus)) return null;
  return {
    code: 'payment_awaiting_verification',
    error:
      'This order is waiting for its bank / wallet transfer to be verified. Confirm the payment in Pending Payments first — it then moves into the normal flow.',
  };
}