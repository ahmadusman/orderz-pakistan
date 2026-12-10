// LOYALTY RECONCILIATION — the cache must match the ledger, and repairing a
// drifted cache must move it to the LEDGER's number, never the other way.
//
// Every test drives the REAL admin handler (the call site an admin hits), not a
// helper, so the admin guard, the vendor filter and the guarded repair write are
// all under test.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import loyaltyReconciliation from '../base44/functions/loyaltyReconciliation/entry.ts';

const VENDOR = 'v_recon';
const PHONE = '5550100';
const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Admin' };
const VENDOR_USER = { id: VENDOR, role: 'user', full_name: 'Vendor' };

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, customer_name: 'A Customer',
  total_points: 0, lifetime_points: 0, points_redeemed: 0, ...over,
});

const tx = (id, type, change, over = {}) => ({
  id, vendor_id: VENDOR, customer_phone: PHONE, transaction_type: type, points_change: change, ...over,
});

let db;

function seed({ wallets = [], ledger = [], user = ADMIN } = {}) {
  db = makeDb({ CustomerLoyalty: wallets, LoyaltyTransaction: ledger });
  globalThis.__testClient = makeClient(db, user);
  return db;
}

const run = (body = {}) => loyaltyReconciliation(post(body));
const w = () => (db.tables.CustomerLoyalty || [])[0];

describe('loyaltyReconciliation — report', () => {
  it('flags a drifted wallet with its cached balance, ledger sum and delta', async () => {
    // Cache says 175, the ledger only ever moved 150 (100 bonus + 50 earned).
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'bonus', 100), tx('t2', 'earned', 50)] });

    const res = await run();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.summary).toMatchObject({ wallets: 1, consistent: 0, drifted: 1, total_abs_delta: 25 });
    expect(json.drift).toHaveLength(1);
    expect(json.drift[0]).toMatchObject({
      wallet_id: 'w1',
      customer_phone: PHONE,
      cached_balance: 175,
      ledger_sum: 150,
      delta: 25,
    });
  });

  it('reports zero drift for a wallet whose cache matches the ledger', async () => {
    // 100 bonus + 50 earned − 30 redeemed = 120 spendable, exactly what is cached.
    seed({
      wallets: [wallet({ total_points: 120 })],
      ledger: [tx('t1', 'bonus', 100), tx('t2', 'earned', 50), tx('t3', 'redeemed', -30)],
    });

    const json = await (await run()).json();

    expect(json.summary).toMatchObject({ wallets: 1, consistent: 1, drifted: 0, total_abs_delta: 0 });
    expect(json.drift).toEqual([]);
    expect(json.repair).toBeNull();
  });

  it('a report never writes', async () => {
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'earned', 150)] });

    await run({ mode: 'report' });

    expect(w().total_points).toBe(175);
  });

  it('scopes the scan to one vendor when asked', async () => {
    seed({
      wallets: [
        wallet({ id: 'w1', total_points: 175 }),
        wallet({ id: 'w2', vendor_id: 'v_other', total_points: 999 }),
      ],
      ledger: [tx('t1', 'earned', 150)],
    });

    const json = await (await run({ vendor_id: VENDOR })).json();

    expect(json.scanned.wallets).toBe(1);
    expect(json.drift).toHaveLength(1);
    expect(json.drift[0].wallet_id).toBe('w1');
  });
});

describe('loyaltyReconciliation — repair (opt-in)', () => {
  it('sets the cached balance to the ledger sum and logs the change', async () => {
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'bonus', 100), tx('t2', 'earned', 50)] });

    const json = await (await run({ mode: 'repair' })).json();

    expect(json.repair.repaired).toBe(1);
    expect(json.repair.changes[0]).toMatchObject({ wallet_id: 'w1', before: 175, after: 150, delta: 25 });
    expect(w().total_points).toBe(150);

    // And it is now consistent: a second report finds nothing.
    const after = await (await run()).json();
    expect(after.summary.drifted).toBe(0);
  });

  it('moves a cache that sits below the ledger back up to the ledger sum', async () => {
    // Historical short-credit: the ledger earned 150, the cache holds 100.
    seed({ wallets: [wallet({ total_points: 100 })], ledger: [tx('t1', 'earned', 150)] });

    await run({ mode: 'repair' });

    expect(w().total_points).toBe(150);
  });

  it('leaves a wallet alone when its balance moved while the audit ran', async () => {
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'earned', 150)] });

    // A live credit landing between the scan and the repair makes the guarded
    // write match nothing — the run must report it as skipped, not overwrite it.
    const real = globalThis.__testClient;
    const walletEntity = real.asServiceRole.entities.CustomerLoyalty;
    const guarded = { ...walletEntity, updateMany: async () => ({ success: true, updated: 0 }) };
    globalThis.__testClient = {
      auth: real.auth,
      entities: real.entities,
      asServiceRole: {
        entities: new Proxy({}, {
          get: (_, name) => (String(name) === 'CustomerLoyalty' ? guarded : real.asServiceRole.entities[name]),
        }),
      },
    };

    const json = await (await run({ mode: 'repair' })).json();

    expect(json.repair).toMatchObject({ repaired: 0, skipped: 1, failed: 0 });
    expect(w().total_points).toBe(175);
  });
});

describe('loyaltyReconciliation — access', () => {
  it('refuses a non-admin, and writes nothing', async () => {
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'earned', 150)], user: VENDOR_USER });

    const res = await run({ mode: 'repair' });

    expect(res.status).toBe(403);
    expect(w().total_points).toBe(175);
  });

  it('refuses an unauthenticated caller', async () => {
    seed({ wallets: [wallet({ total_points: 175 })], ledger: [tx('t1', 'earned', 150)], user: null });

    expect((await run()).status).toBe(401);
  });
});