import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest';
import { makeDb, makeClient, post, stubFetch } from './support/fakeBase44.js';
import squareCheckout from '../base44/functions/squareCheckout/entry.ts';

// The retry path of the online card charge, tested THROUGH ITS CALL SITE
// (squareCheckout 'charge') — this is what makes the failed-payment panel's
// "Try Again" safe:
//
//   1. An EVALUATED decline (Square answered, no money moved) records the
//      NEXT attempt number, so a retry mints a FRESH idempotency key —
//      replaying the original key would return Square's stored FAILED
//      payment forever and the customer could never pay.
//   2. A TRANSPORT error (connection drop, timeout — Square's state unknown)
//      records NOTHING, so the retry replays the SAME key: if the first
//      charge actually completed, Square answers with the ORIGINAL payment
//      and the order is reconciled to paid — never a second charge.
//   3. A COMPLETED payment that failed verification (amount mismatch) also
//      records NOTHING: the retry replays the same key and cannot double-
//      charge, whatever Square's real state.
//
// The customer-facing kinds the checkout panel renders: 'declined',
// 'unreachable', 'unclear'.

const V = 'vendor-r';
const PAYMENTS = 'https://connect.squareupsandbox.com/v2/payments';

let db;
let calls;
let squarePaymentReply;

const connected = (over = {}) => ({
  id: 'int-1', vendor_id: V, integration_type: 'square_pos', status: 'connected',
  credentials: { access_token: 'TOK', token_expires_at: '2099-01-01T00:00:00Z', location_id: 'LOC-1', ...over },
});
const unpaidOrder = (over = {}) => ({
  id: 'ord-1', vendor_id: V, order_number: 'O100', status: 'pending', payment_method: 'square',
  payment_status: 'pending', amount_paid: 0, total_amount: 25.5, items: [], ...over,
});

function seed(orders = [unpaidOrder()]) {
  db = makeDb({
    PublicVendorProfile: [{ id: 'p1', vendor_id: V, vendor_currency: 'CAD',
      vendor_payment_methods: { square: { enabled: true } } }],
    ThirdPartyIntegration: [connected()],
    Order: orders,
  });
}

async function call(body) {
  globalThis.__testClient = makeClient(db, null);
  const res = await squareCheckout(post(body));
  return { status: res.status, body: await res.json() };
}
const paymentCalls = () => calls.filter((c) => c.url === PAYMENTS);
const order = (id = 'ord-1') => db.tables.Order.find((o) => o.id === id);
const chargeBody = (token) => ({ action: 'charge', vendor_id: V, order_id: 'ord-1', token });

beforeAll(() => { globalThis.Deno = { env: { get: () => undefined } }; });
beforeEach(() => {
  globalThis.__testSecrets = { SQUARE_CLIENT_ID: 'sandbox-sq0idb-test', SQUARE_CLIENT_SECRET: 's' };
  squarePaymentReply = (b) => [200, { payment: { id: 'pay_1', status: 'COMPLETED', amount_money: b.amount_money } }];
  calls = stubFetch({
    '/v2/payments': (b) => squarePaymentReply(b),
    '/oauth2/token': () => [401, { error: 'invalid_grant' }],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('charge retries — one order, never two charges', () => {
  it('an evaluated decline records the NEXT attempt; the retry mints a FRESH key and can pay', async () => {
    seed();
    squarePaymentReply = () => [402, { errors: [{ code: 'CARD_DECLINED', detail: 'Card declined.' }] }];
    const first = await call(chargeBody('cnon:bad'));
    expect(first.status).toBe(400);
    expect(first.body.failure_kind).toBe('declined');
    expect(order()).toMatchObject({ payment_status: 'failed', amount_paid: 0 });
    expect(order().payment_failure_reason).toBe('card payment declined (attempt 2)');

    // The customer fixes their card and presses Try Again:
    squarePaymentReply = (b) => [200, { payment: { id: 'pay_2', status: 'COMPLETED', amount_money: b.amount_money } }];
    const second = await call(chargeBody('cnon:ok'));
    expect(second.status).toBe(200);
    const keys = paymentCalls().map((c) => c.body.idempotency_key);
    expect(keys).toEqual(['of-checkout-ord-1', 'of-checkout-ord-1-a2']);
    expect(order()).toMatchObject({ payment_status: 'paid', payment_reference: 'pay_2' });
    expect(order().payment_failure_reason).toBeNull();
  });

  it('a transport error records NOTHING: the retry replays the SAME key, so an already-completed first charge is reconciled — never charged twice', async () => {
    seed();
    // Square accepted and completed the charge, but the connection dropped
    // before the response reached OrderFlow:
    calls = stubFetch({
      '/v2/payments': () => { throw new Error('network down'); },
      '/oauth2/token': () => [401, { error: 'invalid_grant' }],
    });
    const first = await call(chargeBody('cnon:ok'));
    expect(first.status).toBe(400);
    expect(first.body.failure_kind).toBe('unreachable');
    // NOT marked failed — a failure record would mint a fresh key on retry.
    expect(order()).toMatchObject({ payment_status: 'pending', amount_paid: 0 });
    expect(order().payment_failure_reason).toBeUndefined();
    expect(paymentCalls()[0].body.idempotency_key).toBe('of-checkout-ord-1');

    // The customer presses Try Again — SAME key, Square returns the ORIGINAL
    // completed payment, the order is paid exactly once:
    calls = stubFetch({
      '/v2/payments': (b) => [200, { payment: { id: 'pay_1', status: 'COMPLETED', amount_money: b.amount_money } }],
      '/oauth2/token': () => [401, { error: 'invalid_grant' }],
    });
    const second = await call(chargeBody('cnon:ok'));
    expect(second.status).toBe(200);
    expect(paymentCalls()).toHaveLength(1); // no third charge attempt
    expect(paymentCalls()[0].body.idempotency_key).toBe('of-checkout-ord-1');
    expect(order()).toMatchObject({ payment_status: 'paid', payment_reference: 'pay_1' });
    expect(order().amount_paid).toBe(25.5);
  });

  it('a COMPLETED payment that fails verification records NOTHING — the retry replays the same key and cannot double-charge', async () => {
    seed();
    squarePaymentReply = () => [200, { payment: { id: 'pay_x', status: 'COMPLETED', amount_money: { amount: 100, currency: 'CAD' } } }];
    const first = await call(chargeBody('cnon:ok'));
    expect(first.status).toBe(400);
    // Square moved money but not for our total — never tell the customer it
    // is safe to retry; the panel says "we could not confirm your payment".
    expect(first.body.failure_kind).toBe('unclear');
    expect(order().payment_failure_reason).toBeUndefined();

    // A retry (same key — Square dedupes to the original payment):
    squarePaymentReply = (b) => [200, { payment: { id: 'pay_x', status: 'COMPLETED', amount_money: b.amount_money } }];
    const second = await call(chargeBody('cnon:ok'));
    expect(second.body.failure_kind).toBeUndefined();
    expect(paymentCalls()[1].body.idempotency_key).toBe('of-checkout-ord-1');
  });
});