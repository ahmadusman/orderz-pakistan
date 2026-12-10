import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import updateOrderStatus from '../base44/functions/updateOrderStatus/entry.ts';

// The customer's "Pay another way" action on the failed-payment panel,
// tested THROUGH ITS CALL SITE (updateOrderStatus 'switch_payment_method'):
//
//   1. ONLY the customer's own order (customer_user_id === user.id).
//   2. ONLY a genuinely failed card payment, with no money collected.
//   3. ONLY to a non-capture method the vendor has ENABLED — never 'square'.
//   4. The switch touches payment fields ONLY: amounts, items, status stay
//      exactly as they were, and the failure reason is cleared.

const CUSTOMER = { id: 'cust-1', role: 'user', full_name: 'Ali' };
const STRANGER = { id: 'stranger', role: 'user', full_name: 'Other' };
const VENDOR = 'vendor-sw';

const failedOrder = (over = {}) => ({
  id: 'ord-1', vendor_id: VENDOR, order_number: 'O100', customer_user_id: 'cust-1',
  status: 'pending', payment_method: 'square', payment_status: 'failed',
  payment_failure_reason: 'card payment declined (attempt 2)',
  amount_paid: 0, total_amount: 30, items: [], ...over,
});
const profile = (over = {}) => ({
  id: 'p1', vendor_id: VENDOR,
  vendor_payment_methods: {
    cash_on_delivery: { enabled: true },
    card_on_delivery: { enabled: false },
    bank_transfer: { enabled: true },
    square: { enabled: true },
  },
  ...over,
});

let db;
function seed(orders = [failedOrder()], profiles = [profile()]) {
  db = makeDb({ Order: orders, PublicVendorProfile: profiles });
}
async function call(body, user = CUSTOMER) {
  globalThis.__testClient = makeClient(db, user);
  const res = await updateOrderStatus(post(body));
  return { status: res.status, body: await res.json() };
}
const order = () => db.tables.Order.find((o) => o.id === 'ord-1');

describe('updateOrderStatus switch_payment_method — what the customer may switch', () => {
  it('switches the customer\'s own failed order to an enabled method and clears the failure', async () => {
    seed();
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'cash' });
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(order()).toMatchObject({
      payment_method: 'cash',
      payment_status: 'pending',
      payment_failure_reason: null,
      // Amounts and items are untouched:
      total_amount: 30, amount_paid: 0, status: 'pending',
    });
  });

  it('refuses everyone who is not the order\'s own customer — no existence leak', async () => {
    seed();
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'cash' }, STRANGER);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('not_found');
    expect(r.body.error).toBe('Order not found');
    expect(order().payment_method).toBe('square');
  });

  it('refuses an order whose payment is NOT failed — the cash boundary', async () => {
    seed([failedOrder({ payment_status: 'pending', payment_method: 'card_on_delivery' })]);
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'cash' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('not_failed');
  });

  it('refuses when money was already collected — a paid order can only be refunded', async () => {
    seed([failedOrder({ amount_paid: 30 })]);
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'cash' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('already_paid');
  });

  it('refuses a method the vendor has NOT enabled', async () => {
    seed();
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'card_on_delivery' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('unavailable');
  });

  it('refuses switching to Square — a fresh card charge is Try Again\'s job', async () => {
    seed();
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'square' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('bad_method');
  });

  it('refuses a cancelled order', async () => {
    seed([failedOrder({ status: 'cancelled' })]);
    const r = await call({ action: 'switch_payment_method', order_id: 'ord-1', payment_method: 'cash' });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('cancelled');
  });
});