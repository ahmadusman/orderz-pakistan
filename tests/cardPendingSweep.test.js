// THE SAFETY RULE, tested through the REAL call site (the sweepCardPending
// handler, not the helper in isolation): an order is never cancelled on a
// failed Square lookup — the sweep only ever promotes to paid (Square says
// COMPLETED) or marks failed (Square says FAILED / has no payment). Square
// unreachable or in-flight → the order is left exactly as it is.
import { describe, it, expect, vi, afterEach } from 'vitest';
import handler from '../base44/functions/sweepCardPending/entry.ts';
import { makeDb, makeClient, post, stubFetch } from './support/fakeBase44.js';

const ADMIN = { id: 'u_admin', role: 'admin', email: 'admin@test' };
const VENDOR = 'v_1';
const SQUARE_HOST = 'connect.squareupsandbox.com';

const INTEGRATION = {
  id: 'tpi_1',
  vendor_id: VENDOR,
  integration_type: 'square_pos',
  status: 'connected',
  credentials: {
    access_token: 'tok_valid',
    location_id: 'LOC_1',
    token_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  },
};

// A card-pending Square order created 30 minutes ago — well past the 15 min
// staleness gate, inside the 14-day scan window.
const staleSquareOrder = (over = {}) => ({
  id: 'ord_1',
  vendor_id: VENDOR,
  order_number: '1001',
  customer_name: 'Ali',
  items: [],
  total_amount: 24.99,
  payment_status: 'pending',
  payment_method: 'square',
  status: 'pending',
  created_date: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  ...over,
});

function seed(...orders) {
  const db = makeDb({ Order: orders, ThirdPartyIntegration: [INTEGRATION] });
  globalThis.__testClient = makeClient(db, ADMIN);
  globalThis.__testSecrets = {
    SQUARE_CLIENT_ID: 'sandbox-sq0idb-test',
    SQUARE_CLIENT_SECRET: 's3cret',
  };
  return db;
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete globalThis.__testClient;
  delete globalThis.__testSecrets;
});

const noOrderCancelled = (db) =>
  db.tables.Order.every((o) => o.status !== 'cancelled');

describe('sweepCardPending (the real handler)', () => {
  it('1. Square says COMPLETED → order promoted to paid, never cancelled', async () => {
    const db = seed(staleSquareOrder());
    stubFetch({
      [`${SQUARE_HOST}/v2/payments`]: () => [
        200,
        { payments: [{ id: 'pay_1', status: 'COMPLETED', reference_id: '1001' }] },
      ],
    });
    const res = await handler(post({}));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.resolved[0].action).toBe('promote');
    const order = db.tables.Order[0];
    expect(order.payment_status).toBe('paid');
    expect(order.amount_paid).toBe(24.99);
    expect(order.payment_reference).toBe('pay_1');
    expect(noOrderCancelled(db)).toBe(true);
  });

  it('2. Square has no payment → failed with "checkout abandoned", status untouched', async () => {
    const db = seed(staleSquareOrder());
    stubFetch({ [`${SQUARE_HOST}/v2/payments`]: () => [200, { payments: [] }] });
    const res = await handler(post({}));
    const body = await res.json();
    expect(body.resolved[0].action).toBe('mark_failed');
    expect(body.resolved[0].reason).toBe('checkout abandoned');
    const order = db.tables.Order[0];
    expect(order.payment_status).toBe('failed');
    expect(order.status).toBe('pending'); // marked failed, NOT cancelled
    expect(noOrderCancelled(db)).toBe(true);
  });

  it('3. THE SAFETY RULE — Square unreachable → the order is left untouched', async () => {
    const db = seed(staleSquareOrder());
    // Square down: every fetch throws (network unreachable).
    stubFetch({ __never: () => { throw new Error('network unreachable'); } });
    const res = await handler(post({}));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.resolved[0].action).toBe('skip');
    expect(body.resolved[0].reason).toBe('square_unreachable');
    const order = db.tables.Order[0];
    expect(order.payment_status).toBe('pending'); // decided nothing
    expect(order.payment_failure_reason).toBeUndefined();
    expect(noOrderCancelled(db)).toBe(true);
  });

  it('4. Square still shows PENDING → skipped, the charge may still complete', async () => {
    const db = seed(staleSquareOrder());
    stubFetch({
      [`${SQUARE_HOST}/v2/payments`]: () => [
        200,
        { payments: [{ id: 'pay_2', status: 'PENDING', reference_id: '1001' }] },
      ],
    });
    const res = await handler(post({}));
    const body = await res.json();
    expect(body.resolved[0].action).toBe('skip');
    expect(db.tables.Order[0].payment_status).toBe('pending');
    expect(noOrderCancelled(db)).toBe(true);
  });

  it('5. Non-admin invocation is refused before anything is scanned', async () => {
    const db = seed(staleSquareOrder());
    globalThis.__testClient = makeClient(db, { id: 'u_v', role: 'user', email: 'v@test' });
    const res = await handler(post({}));
    expect(res.status).toBe(403);
    expect(db.tables.Order[0].payment_status).toBe('pending');
  });

  it('6. A paid order beyond page one is still found — no false "none" on a paged list', async () => {
    const db = seed(staleSquareOrder());
    let page = 0;
    stubFetch({
      [`${SQUARE_HOST}/v2/payments`]: () => {
        page += 1;
        if (page === 1) {
          // 100 payments that are NOT this order, plus a cursor.
          const others = Array.from({ length: 100 }, (_, i) => ({
            id: `pay_other_${i}`, status: 'COMPLETED', reference_id: `9999_${i}`,
          }));
          return [200, { payments: others, cursor: 'CUR_2' }];
        }
        return [200, { payments: [{ id: 'pay_late', status: 'COMPLETED', reference_id: '1001' }] }];
      },
    });
    const res = await handler(post({}));
    const body = await res.json();
    expect(page).toBe(2); // the cursor was walked
    expect(body.resolved[0].action).toBe('promote');
    expect(db.tables.Order[0].payment_status).toBe('paid');
    expect(db.tables.Order[0].payment_reference).toBe('pay_late');
    expect(noOrderCancelled(db)).toBe(true);
  });

  it('7. A truncated search cannot prove "none" — the order is skipped, not failed', async () => {
    const db = seed(staleSquareOrder());
    let page = 0;
    stubFetch({
      [`${SQUARE_HOST}/v2/payments`]: () => {
        page += 1;
        // Every page holds 100 non-matching payments and ANOTHER cursor —
        // the search never resolves within the sweep's page cap.
        const others = Array.from({ length: 100 }, (_, i) => ({
          id: `pay_p${page}_${i}`, status: 'COMPLETED', reference_id: `9999_${page}_${i}`,
        }));
        return [200, { payments: others, cursor: `CUR_${page + 1}` }];
      },
    });
    const res = await handler(post({}));
    const body = await res.json();
    expect(page).toBe(5); // walked the full cap, then refused to conclude "none"
    expect(body.resolved[0].action).toBe('skip');
    const order = db.tables.Order[0];
    expect(order.payment_status).toBe('pending'); // decided nothing
    expect(order.payment_failure_reason).toBeUndefined();
    expect(noOrderCancelled(db)).toBe(true);
  });
});