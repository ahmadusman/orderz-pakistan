// Public queue-display projection.
//
// TokenQueueDisplay is mounted on a wall/counter tablet and is visible to
// everyone in the room. The data it gets from getQueueDisplay must contain
// ONLY what the board needs to show — token number, status, source, table,
// and the created timestamp for ordering. It must NEVER include customer
// names, phone numbers, addresses, item detail, or totals.
//
// Extracting the projection into a shared module makes the field whitelist
// unit-testable independent of the network/DB layer.

export const QUEUE_STATUSES = ['pending', 'confirmed', 'preparing', 'ready'] as const;
// EVERY channel issues a token (counter "P", kiosk "K", table "T", online "O"),
// so the board carries no channel clause at all: an allowlist here could only
// ever risk hiding a token — which is exactly what happened to online pickup
// orders before. Channel labels are read through channelOf() at display time.

// Same payment visibility as the kitchen (base44/shared/cardPending.ts
// kitchenPaymentQueryClause) — inlined here because a shared module cannot
// import another one into getQueueDisplay's bundle. The exact arrays are
// pinned by tests/failedPaymentGate.test.js so the copies cannot drift.
export const QUEUE_PAYMENT_CLAUSE = {
  $or: [
    { payment_method: { $in: ['cash', 'card_on_delivery', 'bank_transfer'] } },
    { payment_status: { $in: ['paid', 'partial', 'refunded'] } },
  ],
} as const;

// Query passed to Order.filter — scopes strictly to the requested vendor and
// to the in-flight statuses the board cares about.
export function buildQueueFilter(vendorId: string) {
  return {
    vendor_id: vendorId,
    status: { $in: [...QUEUE_STATUSES] },
    // A payment-failed (or card-pending) order's token must not sit on the
    // lobby board as if it were waiting — same visibility rule as the kitchen.
    ...QUEUE_PAYMENT_CLAUSE,
  };
}

// The exhaustive allowlist of fields the public board may receive. Anything
// not listed here is dropped. Adding a field here is a deliberate, reviewed
// decision that the field is safe to show to everyone in the restaurant.
const ALLOWED_FIELDS = [
  'id',
  'order_token',
  'order_number',
  'status',
  'source',
  'table_number',
  'created_date',
] as const;

export function projectQueueToken(order: any) {
  const out: any = {};
  if (!order) return out;
  for (const key of ALLOWED_FIELDS) {
    if (order[key] !== undefined) out[key] = order[key];
  }
  return out;
}