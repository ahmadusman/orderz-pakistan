// LOYALTY PLAN GATE + ADMIN TOOLS.
//
// Three things are under test, each through the REAL call site:
//   1. PLAN GATING — loyalty is Standard and above. A downgraded vendor's orders
//      must stop earning (creditOrderPoints), its customers must stop being able
//      to apply a reward (redeemLoyaltyPoints), and a till/kiosk must stop
//      offering or applying one (posLoyalty). Releasing an existing hold stays
//      allowed, or a downgrade would strand the customer's points.
//   2. THE MANUAL ADJUSTMENT — writes an 'adjusted' ledger row, moves the cached
//      balance with it, and the wallet still reconciles to its ledger afterwards.
//   3. THE CSV EXPORTS — real rows, correctly quoted, straight from the server.
import { describe, it, expect, beforeAll } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import manageLoyaltyAdmin from '../base44/functions/manageLoyaltyAdmin/entry.ts';
import redeemLoyaltyPoints from '../base44/functions/redeemLoyaltyPoints/entry.ts';
import loyaltyReconciliation from '../base44/functions/loyaltyReconciliation/entry.ts';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';

// posLoyalty calls Deno.serve(...) at import time — capture its handler so the
// till path is driven as the till drives it.
let posLoyaltyHandler;
globalThis.Deno = { serve: (h) => { posLoyaltyHandler = h; } };
beforeAll(async () => {
  await import('../base44/functions/posLoyalty/entry.ts');
});

const VENDOR = 'v_plan';
const PHONE = '5550100';
const OTHER_VENDOR = 'v_other';
const CUSTOMER = { id: 'u_cust', role: 'user', full_name: 'Cara Customer', customer_phone: PHONE };
const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Platform Admin' };
const TILL_TOKEN = 'TILL-PLAN-1';

const vendor = (pkg, over = {}) => ({
  id: VENDOR, role: 'user', full_name: 'Vendor Owner',
  subscription_package: pkg, is_claimed_listing: false, vendor_currency: 'CAD',
  ...over,
});

const program = (over = {}) => ({
  id: 'p1', vendor_id: VENDOR, is_active: true,
  points_per_currency: 1, minimum_order_amount: 0,
  welcome_bonus_points: 0, birthday_bonus_points: 0, referral_bonus_points: 0,
  tier_system_enabled: false,
  tiers: [{ name: 'Bronze', min_points: 0, points_multiplier: 1 }],
  ...over,
});

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, phone_normalized: PHONE,
  customer_user_id: CUSTOMER.id, customer_name: 'Alice, Buyer',
  member_code: '100000000001', current_tier: 'Bronze',
  total_points: 120, lifetime_points: 120, points_redeemed: 0, reserved_points: 0,
  total_orders: 2, total_spent: 250, ...over,
});

const reward = (over = {}) => ({
  id: 'r1', vendor_id: VENDOR, reward_name: '5 off', reward_type: 'discount_fixed',
  reward_value: 5, points_required: 100, is_active: true, minimum_order_amount: 0,
  ...over,
});

const order = (over = {}) => ({
  id: 'o1', vendor_id: VENDOR, order_number: 'ORD-1', loyalty_credited: false,
  total_amount: 100, ...over,
});

const terminal = {
  id: 't1', vendor_id: VENDOR, terminal_token: TILL_TOKEN,
  is_activated: true, is_active: true,
};

let db;
function seed(tables, user = null) {
  db = makeDb(tables);
  globalThis.__testClient = makeClient(db, user);
  return db;
}

const wallets = () => db.tables.CustomerLoyalty || [];
const ledger = () => db.tables.LoyaltyTransaction || [];
const runAdmin = (body) => manageLoyaltyAdmin(post(body));
const readOrder = () => (db.tables.Order || [])[0];

// ─────────────────────────────────────────────────────────────────────────────
describe('plan gate — a sub-Standard vendor stops EARNING', () => {
  it('credits nothing for a Starter vendor, and never claims the order', async () => {
    seed({
      User: [vendor('starter')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 120, lifetime_points: 120 })],
      Order: [order()],
    });

    const result = await creditOrderPoints(makeClient(db, null), {
      vendor_id: VENDOR,
      customer_phone: PHONE,
      customer_user_id: CUSTOMER.id,
      subtotal: 100,
      order_id: 'o1',
      order_number: 'ORD-1',
    });

    expect(result).toBeNull();
    expect(wallets()[0].total_points).toBe(120);
    expect(wallets()[0].lifetime_points).toBe(120);
    expect(ledger()).toHaveLength(0);
    // The order was not marked credited, so an upgrade can still earn it.
    expect(readOrder().loyalty_credited).toBeFalsy();
  });

  it('credits normally once the vendor is on Standard (control)', async () => {
    seed({
      User: [vendor('standard')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 0, lifetime_points: 0, total_orders: 0, total_spent: 0 })],
      Order: [order()],
    });

    const result = await creditOrderPoints(makeClient(db, null), {
      vendor_id: VENDOR,
      customer_phone: PHONE,
      customer_user_id: CUSTOMER.id,
      subtotal: 100,
      order_id: 'o1',
      order_number: 'ORD-1',
    });

    expect(result?.earned).toBe(100);
    expect(wallets()[0].total_points).toBe(100);
    expect(ledger().filter((t) => t.transaction_type === 'earned')).toHaveLength(1);
  });

  it('treats a claimed listing capped to Standard as still entitled', async () => {
    // A claimed listing is capped at Standard — which is exactly loyalty's tier.
    seed({
      User: [vendor('all_in_one', { is_claimed_listing: true })],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 0, lifetime_points: 0 })],
      Order: [order()],
    });

    const result = await creditOrderPoints(makeClient(db, null), {
      vendor_id: VENDOR,
      customer_phone: PHONE,
      customer_user_id: CUSTOMER.id,
      subtotal: 50,
      order_id: 'o1',
      order_number: 'ORD-1',
    });

    expect(result?.earned).toBe(50);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('plan gate — a sub-Standard vendor stops REDEEMING', () => {
  it('refuses the customer checkout apply with a 403 and holds nothing', async () => {
    seed({
      User: [vendor('starter')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet()],
      LoyaltyReward: [reward()],
    }, CUSTOMER);

    const res = await redeemLoyaltyPoints(post({
      vendor_id: VENDOR,
      reward_id: 'r1',
      idempotency_key: 'k-plan-1',
      items: [{ menu_item_id: 'mi1', quantity: 1 }],
    }));
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/plan does not include the loyalty program/i);
    expect(wallets()[0].reserved_points || 0).toBe(0);
    expect(db.tables.LoyaltyReservation || []).toHaveLength(0);
  });

  it('does not block the same apply on the plan error for a Standard vendor (control)', async () => {
    seed({
      User: [vendor('standard')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet()],
      LoyaltyReward: [reward()],
    }, CUSTOMER);

    const res = await redeemLoyaltyPoints(post({
      vendor_id: VENDOR,
      reward_id: 'r1',
      idempotency_key: 'k-plan-2',
      items: [],
    }));

    // Past the plan gate: it stops on the empty cart instead (400), never 403.
    expect(res.status).not.toBe(403);
  });

  it('refuses a till/kiosk apply with a 403 and holds nothing', async () => {
    seed({
      User: [vendor('starter')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet()],
      LoyaltyReward: [reward()],
      POSTerminal: [terminal],
      MenuItem: [{ id: 'mi1', vendor_id: VENDOR, name: 'Burger', base_price: 10 }],
    });

    // The scan surface itself is refused: a downgraded till must not even offer
    // rewards it cannot honour. This is the function's own gate (resolve has no
    // other one), so it fails if that gate is removed.
    const resolveRes = await posLoyaltyHandler(post({
      terminal_token: TILL_TOKEN,
      action: 'resolve',
      member_code: '100000000001',
      items: [{ menu_item_id: 'mi1', quantity: 1 }],
    }));
    expect(resolveRes.status).toBe(403);

    const res = await posLoyaltyHandler(post({
      terminal_token: TILL_TOKEN,
      action: 'apply',
      member_code: '100000000001',
      reward_id: 'r1',
      idempotency_key: 'k-pos-plan',
      items: [{ menu_item_id: 'mi1', quantity: 1 }],
    }));
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/plan does not include the loyalty program/i);
    expect(wallets()[0].reserved_points || 0).toBe(0);
  });

  it('still RELEASES an existing hold after a downgrade (points never stranded)', async () => {
    seed({
      User: [vendor('starter')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ reserved_points: 100 })],
      POSTerminal: [terminal],
      LoyaltyReservation: [{
        id: 'res1', vendor_id: VENDOR, wallet_id: 'w1', customer_phone: PHONE,
        points_held: 100, status: 'reserved',
        expires_at: new Date(Date.now() + 600000).toISOString(),
      }],
    });

    const res = await posLoyaltyHandler(post({
      terminal_token: TILL_TOKEN,
      action: 'release',
      reservation_id: 'res1',
      reason: 'pos_voided',
    }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.released).toBe(true);
    expect(wallets()[0].reserved_points).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('admin tools — manual points adjustment', () => {
  const consistentSeed = () => seed({
    User: [vendor('standard')],
    LoyaltyProgram: [program()],
    CustomerLoyalty: [wallet({ total_points: 120 })],
    LoyaltyTransaction: [{
      id: 't1', vendor_id: VENDOR, customer_phone: PHONE,
      transaction_type: 'earned', points_change: 120, balance_after: 120,
    }],
  }, vendor('standard'));

  it('writes an adjusted row, moves the balance, and still reconciles', async () => {
    consistentSeed();

    const res = await runAdmin({
      action: 'adjust',
      wallet_id: 'w1',
      points_change: 30,
      reason: 'Goodwill credit',
      note: 'late delivery',
    });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.balance_after).toBe(150);
    expect(wallets()[0].total_points).toBe(150);

    const adjusted = ledger().filter((t) => t.transaction_type === 'adjusted');
    expect(adjusted).toHaveLength(1);
    expect(adjusted[0]).toMatchObject({ points_change: 30, balance_after: 150 });
    // Logged with the reason AND who did it.
    expect(adjusted[0].description).toMatch(/Goodwill credit/);
    expect(adjusted[0].description).toMatch(/late delivery/);
    expect(adjusted[0].description).toMatch(/Vendor Owner/);

    // The cache must still equal the ledger it now shares.
    const recon = await (await runAdmin({ action: 'reconcile', mode: 'report' })).json();
    expect(recon.summary).toMatchObject({ wallets: 1, drifted: 0, consistent: 1 });
  });

  it('removes points and keeps the ledger signed correctly', async () => {
    consistentSeed();

    const json = await (await runAdmin({
      action: 'adjust', wallet_id: 'w1', points_change: -20, reason: 'Correct a mistaken redemption',
    })).json();

    expect(json.balance_after).toBe(100);
    const adjusted = ledger().filter((t) => t.transaction_type === 'adjusted');
    expect(adjusted[0].points_change).toBe(-20);
    expect(adjusted[0].balance_after).toBe(100);

    const recon = await (await runAdmin({ action: 'reconcile' })).json();
    expect(recon.summary.drifted).toBe(0);
  });

  it('refuses to remove more than the member has available', async () => {
    consistentSeed();

    const res = await runAdmin({
      action: 'adjust', wallet_id: 'w1', points_change: -999, reason: 'Goodwill credit',
    });

    expect(res.status).toBe(400);
    expect(wallets()[0].total_points).toBe(120);
    expect(ledger()).toHaveLength(1); // only the seeded earn
  });

  it('refuses an adjustment with no reason', async () => {
    consistentSeed();

    const res = await runAdmin({ action: 'adjust', wallet_id: 'w1', points_change: 10 });

    expect(res.status).toBe(400);
    expect(wallets()[0].total_points).toBe(120);
  });

  it("refuses another store's member", async () => {
    consistentSeed();

    const res = await runAdmin({
      action: 'adjust', vendor_id: OTHER_VENDOR, wallet_id: 'w1', points_change: 10, reason: 'Goodwill credit',
    });

    expect(res.status).toBe(403);
    expect(wallets()[0].total_points).toBe(120);
  });

  it('serves program totals from the server (counts and sums)', async () => {
    seed({
      User: [vendor('standard')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [
        wallet({ total_points: 120, lifetime_points: 120, points_redeemed: 30 }),
        wallet({ id: 'w2', customer_phone: '5550200', customer_user_id: null, total_points: 0, lifetime_points: 40, points_redeemed: 0 }),
      ],
    }, vendor('standard'));

    const json = await (await runAdmin({ action: 'stats' })).json();

    expect(json.stats).toMatchObject({
      total_members: 2,
      active_members: 1,
      points_issued: 160,
      points_redeemed: 30,
      average_points: 60,
    });
  });

  it('pages members and searches names case-insensitively', async () => {
    seed({
      User: [vendor('standard')],
      LoyaltyProgram: [program()],
      CustomerLoyalty: [
        wallet(),
        wallet({ id: 'w2', customer_name: 'Bob', customer_phone: '5550200', customer_user_id: null, total_points: 10 }),
      ],
    }, vendor('standard'));

    // Paging contract: an items array plus the cursor for the next page. (The
    // in-memory client returns a single complete page, so `limit` is exercised
    // against the real SDK, and the shape is what this asserts.)
    const all = await (await runAdmin({ action: 'members', limit: 1 })).json();
    expect(Array.isArray(all.items)).toBe(true);
    expect(all).toHaveProperty('next_cursor');
    expect(all).toHaveProperty('has_more');
    expect(all.items[0]).not.toHaveProperty('customer_email');

    const found = await (await runAdmin({ action: 'members', search: 'ALI' })).json();
    expect(found.items).toHaveLength(1);
    expect(found.items[0].customer_name).toBe('Alice, Buyer');

    const byPhone = await (await runAdmin({ action: 'members', search: '555 0200' })).json();
    expect(byPhone.items).toHaveLength(1);
    expect(byPhone.items[0].customer_phone).toBe('5550200');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('admin tools — CSV export', () => {
  const exportSeed = () => seed({
    User: [vendor('standard')],
    LoyaltyProgram: [program()],
    CustomerLoyalty: [
      wallet({ current_tier: 'Gold' }),
      wallet({ id: 'w2', customer_name: 'Bob', customer_phone: '5550200', customer_user_id: null, total_points: 0, lifetime_points: 0, total_orders: 0, total_spent: 0 }),
    ],
    LoyaltyTransaction: [{
      id: 't1', vendor_id: VENDOR, customer_phone: PHONE,
      transaction_type: 'earned', points_change: 120, balance_after: 120,
      description: 'Earned 120 points on order ORD-1', order_id: 'o1',
    }],
  }, vendor('standard'));

  it('exports one member row per wallet, with the name quoted', async () => {
    exportSeed();

    const json = await (await runAdmin({ action: 'export', kind: 'members' })).json();
    const lines = String(json.csv).split('\n');

    expect(json.rows).toBe(2);
    expect(lines[0]).toBe(
      'Member name,Phone,Member code,Tier,Points balance,Reserved points,Lifetime points,Points redeemed,Orders,Total spent,Birthday,Last order,Joined',
    );
    // "Alice, Buyer" contains a comma, so the cell must be quoted.
    expect(lines[1]).toContain('"Alice, Buyer",5550100,100000000001,Gold,120,0,120,0,2,250');
    expect(lines[2]).toContain('Bob,5550200');
  });

  it('exports the ledger with its signed movement and balance', async () => {
    exportSeed();

    const json = await (await runAdmin({ action: 'export', kind: 'ledger' })).json();
    const lines = String(json.csv).split('\n');

    expect(json.rows).toBe(1);
    expect(lines[0]).toBe('Date,Phone,Type,Points change,Balance after,Description,Order id,Reward id');
    expect(lines[1]).toContain(',5550100,earned,120,120,Earned 120 points on order ORD-1,o1,');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('platform admin reconciliation still works through the shared audit', () => {
  it('reports drift for an admin across vendors', async () => {
    seed({
      CustomerLoyalty: [
        wallet({ total_points: 175 }),
        wallet({ id: 'w2', vendor_id: OTHER_VENDOR, customer_phone: '5550300', total_points: 0 }),
      ],
      LoyaltyTransaction: [{
        id: 't1', vendor_id: VENDOR, customer_phone: PHONE,
        transaction_type: 'earned', points_change: 150, balance_after: 150,
      }],
    }, ADMIN);

    const json = await (await loyaltyReconciliation(post({ mode: 'report' }))).json();

    expect(json.summary).toMatchObject({ wallets: 2, drifted: 1, total_abs_delta: 25 });
    expect(json.drift[0]).toMatchObject({ wallet_id: 'w1', cached_balance: 175, ledger_sum: 150 });
  });
});