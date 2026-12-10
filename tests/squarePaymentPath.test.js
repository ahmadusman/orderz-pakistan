import { describe, it, expect, beforeEach, afterEach, beforeAll, vi } from 'vitest';
import { makeDb, makeClient, post, stubFetch } from './support/fakeBase44.js';
import squareCheckout from '../base44/functions/squareCheckout/entry.ts';
import squareOrderSync from '../base44/functions/squareOrderSync/entry.ts';
import manageOrderIssue from '../base44/functions/manageOrderIssue/entry.ts';

// Every guard on the Square payment path, tested THROUGH ITS CALL SITE:
//   squareCheckout "config"  ← VendorSquareCheckout (decides whether the card form shows)
//   squareCheckout "charge"  ← VendorSquareCheckout (takes the money)
//   squareOrderSync "enqueue"← "Square Order Push Enqueue" workflow (mirror guard)
//   manageOrderIssue "refund"← RefundSection (connected Square refund)

const V = 'vendor-sq';
const VENDOR_USER = { id: V, role: 'user', email: 'v@test' };
const PAYMENTS = 'https://connect.squareupsandbox.com/v2/payments';

let db;
let calls;
let squarePaymentReply;

const connected = (over = {}) => ({
  id: 'int-1', vendor_id: V, integration_type: 'square_pos', status: 'connected',
  credentials: { access_token: 'TOK', token_expires_at: '2099-01-01T00:00:00Z', location_id: 'LOC-1', ...over },
});
const awaitingOrder = (over = {}) => ({
  id: 'ord-1', vendor_id: V, order_number: 'O100', status: 'awaiting_payment', payment_method: 'square',
  payment_status: 'pending', amount_paid: 0, total_amount: 25.5, items: [], ...over,
});

function seed({ squareOn = true, integration = connected(), orders = [awaitingOrder()] } = {}) {
  db = makeDb({
    PublicVendorProfile: [{ id: 'p1', vendor_id: V, vendor_currency: 'CAD',
      vendor_payment_methods: { square: { enabled: squareOn } } }],
    ThirdPartyIntegration: integration ? [integration] : [],
    Order: orders,
  });
}

async function call(fn, body, user = null) {
  globalThis.__testClient = makeClient(db, user);
  const res = await fn(post(body));
  return { status: res.status, body: await res.json() };
}
const paymentCalls = () => calls.filter(c => c.url === PAYMENTS);
const order = (id = 'ord-1') => db.tables.Order.find(o => o.id === id);

beforeAll(() => { globalThis.Deno = { env: { get: () => undefined } }; });
beforeEach(() => {
  globalThis.__testSecrets = { SQUARE_CLIENT_ID: 'sandbox-sq0idb-test', SQUARE_CLIENT_SECRET: 's' };
  squarePaymentReply = (b) => [200, { payment: { id: 'pay_1', status: 'COMPLETED', amount_money: b.amount_money } }];
  calls = stubFetch({
    '/v2/payments': (b) => squarePaymentReply(b),
    '/v2/refunds': (b) => [200, { refund: { id: 'ref_1', status: 'COMPLETED', amount_money: b.amount_money } }],
    '/oauth2/token': () => [401, { error: 'invalid_grant' }],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('checkout config — who is shown a Square card form', () => {
  it('offers Square only when the vendor enabled it AND the connection works', async () => {
    seed();
    const r = await call(squareCheckout, { action: 'config', vendor_id: V });
    expect(r.body).toMatchObject({ square_available: true, location_id: 'LOC-1', environment: 'sandbox' });
  });
  it('hides Square when the vendor has not enabled it (even if connected)', async () => {
    seed({ squareOn: false });
    const r = await call(squareCheckout, { action: 'config', vendor_id: V });
    expect(r.body.square_available).toBe(false);
  });
  it('hides Square when the connection is expired/revoked', async () => {
    seed({ integration: connected({ token_expires_at: '2000-01-01T00:00:00Z', refresh_token: 'revoked' }) });
    const r = await call(squareCheckout, { action: 'config', vendor_id: V });
    expect(r.body).toMatchObject({ square_available: false, reason: 'connection_expired' });
  });
});

describe('charge — taking the money', () => {
  it('charges the STORED order total (client amount ignored) and releases the order', async () => {
    seed();
    const r = await call(squareCheckout, { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:ok', amount: 0.01 });
    expect(r.status).toBe(200);
    const [p] = paymentCalls();
    expect(p.body).toMatchObject({
      amount_money: { amount: 2550, currency: 'CAD' }, location_id: 'LOC-1',
      source_id: 'cnon:ok', idempotency_key: 'of-checkout-ord-1',
    });
    expect(order()).toMatchObject({ payment_status: 'paid', payment_reference: 'pay_1', amount_paid: 25.5 });
    expect(order().status).not.toBe('awaiting_payment');
  });

  it('double submit cannot double-charge: every attempt carries the same idempotency key', async () => {
    seed();
    const body = { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:ok' };
    await Promise.all([call(squareCheckout, body), call(squareCheckout, body)]);
    const keys = new Set(paymentCalls().map(c => c.body.idempotency_key));
    expect(keys).toEqual(new Set(['of-checkout-ord-1']));
    const before = paymentCalls().length;
    const again = await call(squareCheckout, body);
    expect(again.body.already_paid).toBe(true);
    expect(paymentCalls().length).toBe(before); // paid order → Square not called again
  });

  it('declined card: order stays unpaid and is not released', async () => {
    seed();
    squarePaymentReply = () => [402, { errors: [{ code: 'CARD_DECLINED', detail: 'Card declined.' }] }];
    const r = await call(squareCheckout, { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:bad' });
    expect(r.status).toBe(400);
    // The evaluated decline is WRITTEN at charge time ('failed') so the kitchen
    // never cooks on it — the stale sweep never has to rescue it.
    expect(order()).toMatchObject({ payment_status: 'failed', status: 'awaiting_payment' });
    expect(order().amount_paid).toBe(0);
  });

  it('Square reports a different amount: order is NOT marked paid', async () => {
    seed();
    squarePaymentReply = () => [200, { payment: { id: 'pay_x', status: 'COMPLETED', amount_money: { amount: 100, currency: 'CAD' } } }];
    const r = await call(squareCheckout, { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:ok' });
    expect(r.status).toBe(400);
    // An amount mismatch is treated like a failed charge: not paid, not released.
    expect(order().payment_status).toBe('failed');
    expect(order().amount_paid).toBe(0);
  });

  it('vendor has Square switched off: refused before Square is contacted', async () => {
    seed({ squareOn: false });
    const r = await call(squareCheckout, { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:ok' });
    expect(r.status).toBe(400);
    expect(paymentCalls()).toHaveLength(0);
  });

  it('revoked connection: refused before Square is charged', async () => {
    seed({ integration: connected({ token_expires_at: '2000-01-01T00:00:00Z', refresh_token: 'revoked' }) });
    const r = await call(squareCheckout, { action: 'charge', vendor_id: V, order_id: 'ord-1', token: 'cnon:ok' });
    expect(r.status).toBe(400);
    expect(paymentCalls()).toHaveLength(0);
  });

  it("an order is only chargeable under its OWN vendor's id", async () => {
    seed();
    const r = await call(squareCheckout, { action: 'charge', vendor_id: 'someone-else', order_id: 'ord-1', token: 'cnon:ok' });
    expect([400, 404]).toContain(r.status);
    expect(paymentCalls()).toHaveLength(0);
  });
});

describe('mirror guard — Square sales are not copied back into Square', () => {
  it('a Square-paid order is NOT queued for mirroring; a Stripe-paid one is', async () => {
    seed({ orders: [
      awaitingOrder({ id: 'sq', status: 'pending', payment_status: 'paid', amount_paid: 25.5 }),
      awaitingOrder({ id: 'st', status: 'pending', payment_status: 'paid', amount_paid: 25.5, payment_method: 'stripe' }),
    ] });
    const a = await call(squareOrderSync, { action: 'enqueue', order_id: 'sq' });
    const b = await call(squareOrderSync, { action: 'enqueue', order_id: 'st' });
    expect(a.body.enqueued).toBe(false);
    expect(b.body.enqueued).toBe(true);
    expect((db.tables.SquareSyncJob || []).map(j => j.order_id)).toEqual(['st']);
  });
});

describe('refund — money goes back through Square', () => {
  const paidOrder = () => awaitingOrder({ status: 'delivered', payment_status: 'paid', amount_paid: 25.5, payment_reference: 'pay_1' });

  it('refunds the original Square payment and records it as connected', async () => {
    seed({ orders: [paidOrder()] });
    const r = await call(manageOrderIssue, { action: 'refund', order_id: 'ord-1', kind: 'full' }, VENDOR_USER);
    expect(r.status).toBe(200);
    const refundCall = calls.find(c => c.url.endsWith('/v2/refunds'));
    expect(refundCall.body).toMatchObject({ payment_id: 'pay_1', amount_money: { amount: 2550, currency: 'CAD' } });
    expect(db.tables.Refund[0]).toMatchObject({ provider: 'square', mode: 'connected', status: 'succeeded', provider_refund_id: 'ref_1' });
    expect(order().refund_status).toBe('full');
  });

  it('no usable connection: nothing sent to Square, recorded with an explicit manual-refund note', async () => {
    seed({ orders: [paidOrder()], integration: null });
    const r = await call(manageOrderIssue, { action: 'refund', order_id: 'ord-1', kind: 'full' }, VENDOR_USER);
    expect(r.status).toBe(200);
    expect(calls.find(c => c.url.endsWith('/v2/refunds'))).toBeUndefined();
    expect(db.tables.Refund[0]).toMatchObject({ mode: 'recorded', provider: 'none' });
    expect(db.tables.Refund[0].failure_message).toMatch(/Square/);
  });
});