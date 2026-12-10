import { describe, it, expect } from 'vitest';
import fs from 'fs';

// The customer-facing end of the failed-payment loop. A failed order's RED
// state is vendor-side; the CUSTOMER sees the same failure in their order
// history and can cancel the order themselves. The server gate
// (customerCancelFailedGate, called from updateOrderStatus's
// 'customer_cancel' action) is what makes that press safe:
//
//   1. ONLY the customer's own order (customer_user_id === user.id) — anyone
//      else gets a bare not-found, no existence leak.
//   2. ONLY a genuinely failed card payment (payment_status 'failed'). Cash,
//      card-on-delivery and bank-transfer orders NEVER cancel through this
//      path — the cash boundary from paymentBadge/cardPending holds here too.
//   3. ONLY unpaid money (amount_paid 0) — a paid order can only be refunded,
//      never vanished by a cancel.
//   4. NOT once the order is on its way or delivered.

import { customerCancelFailedGate } from '../base44/shared/customerCancelGate.ts';

const CUSTOMER = { id: 'cust-1', full_name: 'Ali' };
const failedOrder = {
  id: 'o1',
  customer_user_id: 'cust-1',
  status: 'pending',
  payment_status: 'failed',
  payment_method: 'square',
  amount_paid: 0,
};

describe('customerCancelFailedGate — what the customer may resolve', () => {
  it('allows the customer to cancel their own unpaid failed order', () => {
    expect(customerCancelFailedGate(failedOrder, CUSTOMER)).toBeNull();
  });

  it('refuses everyone who is not the order\'s own customer — no existence leak', () => {
    const g = customerCancelFailedGate(failedOrder, { id: 'stranger' });
    expect(g?.code).toBe('not_found');
    expect(g?.error).toBe('Order not found');
    expect(customerCancelFailedGate(failedOrder, null)?.code).toBe('not_found');
  });

  it('refuses an order whose payment is NOT failed — the cash boundary', () => {
    // An unpaid cash order is a normal live order; the customer cannot vanish it.
    expect(customerCancelFailedGate({ ...failedOrder, payment_status: 'pending', payment_method: 'cash' }, CUSTOMER)?.code).toBe('not_failed');
    expect(customerCancelFailedGate({ ...failedOrder, payment_status: 'pending', payment_method: 'card_on_delivery' }, CUSTOMER)?.code).toBe('not_failed');
    expect(customerCancelFailedGate({ ...failedOrder, payment_status: 'pending', payment_method: 'square' }, CUSTOMER)?.code).toBe('not_failed');
    expect(customerCancelFailedGate({ ...failedOrder, payment_status: 'paid' }, CUSTOMER)?.code).toBe('not_failed');
  });

  it('refuses when money was already collected — a paid order can only be refunded', () => {
    expect(customerCancelFailedGate({ ...failedOrder, amount_paid: 12.5 }, CUSTOMER)?.code).toBe('already_paid');
  });

  it('refuses once the order is on its way or handed over', () => {
    expect(customerCancelFailedGate({ ...failedOrder, status: 'out_for_delivery' }, CUSTOMER)?.code).toBe('too_late');
    expect(customerCancelFailedGate({ ...failedOrder, status: 'delivered' }, CUSTOMER)?.code).toBe('too_late');
  });
});

describe('customer_cancel — wired through the canonical status function', () => {
  const upd = fs.readFileSync('base44/functions/updateOrderStatus/entry.ts', 'utf8');

  it('the canonical status function serves the customer action', () => {
    expect(upd).toMatch(/customer_cancel/);
  });

  it('the customer action runs the gate at the call site', () => {
    expect(upd).toMatch(/customerCancelFailedGate\(order, user\)/);
  });

  it('a customer cancellation is stamped initiator "customer" and resolved server-side', () => {
    expect(upd).toMatch(/initiator: 'customer'/);
    expect(upd).toMatch(/status: 'cancelled'/);
  });

  it('an already-cancelled failed order resolves idempotently (no second record)', () => {
    expect(upd).toMatch(/unchanged/);
  });
});