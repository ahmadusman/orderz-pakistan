// LOYALTY EARNING is money: a double credit hands a customer points they can
// spend. These tests exercise the REAL engine (base44/shared/loyaltyEngine.ts,
// the module createOrder and creditLoyaltyOnCapture both call) and prove:
//   - crediting one order_id twice credits once (ledger check);
//   - two CONCURRENT credits of one order credit once (the atomic claim on
//     Order.loyalty_credited — the ledger check alone cannot do this);
//   - the balance moves once and the ledger row carries the post-increment
//     balance_after;
//   - the welcome bonus is granted exactly once per wallet, whether the card
//     was opened before the first order or not.
// Remove the ledger check, the claim, or the welcome-bonus claim and the
// matching test below fails.
import { describe, it, expect } from 'vitest';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';
import { makeDb, makeClient } from './support/fakeBase44.js';

const VENDOR = 'v_loyalty';
const PHONE = '5550001';
const SUBTOTAL = 50; // 1 point per currency → 50 points per order
const WELCOME = 100;

const PROGRAM = {
  id: 'lp-1', vendor_id: VENDOR, is_active: true,
  points_per_currency: 1, minimum_order_amount: 0,
  welcome_bonus_points: WELCOME, tier_system_enabled: false,
};

const order = (id) => ({
  id, vendor_id: VENDOR, order_number: id.toUpperCase(), customer_name: 'A Customer',
  items: [], total_amount: SUBTOTAL, customer_phone: PHONE,
});

let db;
let client;

function seed({ wallet = [], ledger = [], orders = [order('ord-1')] } = {}) {
  db = makeDb({ LoyaltyProgram: [PROGRAM], Order: orders, CustomerLoyalty: wallet, LoyaltyTransaction: ledger });
  client = makeClient(db);
}

const credit = (orderId) => creditOrderPoints(client, {
  vendor_id: VENDOR,
  customer_phone: PHONE,
  subtotal: SUBTOTAL,
  order_id: orderId,
  order_number: orderId.toUpperCase(),
});

const walletRow = () => (db.tables.CustomerLoyalty || [])[0];
const ledger = (type) => (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === type);

describe('creditOrderPoints — idempotent, atomic earning', () => {
  it('crediting the same order_id twice credits exactly once', async () => {
    seed();

    const first = await credit('ord-1');
    const second = await credit('ord-1');

    expect(first.earned).toBe(SUBTOTAL);
    expect(second).toBeNull(); // already credited
    expect(walletRow().total_points).toBe(SUBTOTAL + WELCOME);
    expect(walletRow().lifetime_points).toBe(SUBTOTAL);
    expect(ledger('earned')).toHaveLength(1);
    expect(ledger('earned')[0].balance_after).toBe(SUBTOTAL + WELCOME);
  });

  it('two concurrent credits of one order credit exactly once', async () => {
    seed();

    // webhook + sweepCardPending + browser capture all reaching the same order
    const results = await Promise.all([credit('ord-1'), credit('ord-1'), credit('ord-1')]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(walletRow().total_points).toBe(SUBTOTAL + WELCOME);
    expect(walletRow().lifetime_points).toBe(SUBTOTAL);
    expect(walletRow().total_orders).toBe(1);
    expect(ledger('earned')).toHaveLength(1);
    expect(db.tables.Order[0].loyalty_credited).toBe(true);
  });

  it('a second, different order still earns normally', async () => {
    seed({ orders: [order('ord-1'), order('ord-2')] });

    await credit('ord-1');
    const second = await credit('ord-2');

    expect(second.earned).toBe(SUBTOTAL);
    expect(walletRow().total_points).toBe(SUBTOTAL * 2 + WELCOME);
    expect(walletRow().lifetime_points).toBe(SUBTOTAL * 2);
    expect(walletRow().total_orders).toBe(2);
    expect(ledger('earned')).toHaveLength(2);
  });

  it('welcome bonus is granted exactly once when the card was opened first', async () => {
    // getCustomerLoyaltyView creates the wallet at sign-up with no points and
    // no welcome bonus of its own (flag false).
    seed({
      wallet: [{ id: 'cl-1', vendor_id: VENDOR, customer_phone: PHONE, total_points: 0, lifetime_points: 0, total_orders: 0, total_spent: 0 }],
      orders: [order('ord-1'), order('ord-2')],
    });

    const first = await credit('ord-1');
    const second = await credit('ord-2');

    expect(first.welcome_bonus).toBe(WELCOME);
    expect(second.welcome_bonus).toBe(0); // never granted a second time
    expect(ledger('bonus')).toHaveLength(1);
    expect(walletRow().welcome_bonus_granted).toBe(true);
    expect(walletRow().total_points).toBe(WELCOME + SUBTOTAL * 2);
    // The bonus row states the balance between the bonus and that order's earn.
    expect(ledger('bonus')[0].balance_after).toBe(WELCOME);
    expect(ledger('earned').map((t) => t.balance_after)).toEqual([WELCOME + SUBTOTAL, WELCOME + SUBTOTAL * 2]);
  });

  it('a wallet already welcomed at sign-up never gets the bonus again', async () => {
    seed({
      wallet: [{
        id: 'cl-1', vendor_id: VENDOR, customer_phone: PHONE,
        total_points: WELCOME, lifetime_points: 0, total_orders: 0, total_spent: 0,
        welcome_bonus_granted: true,
      }],
    });

    const result = await credit('ord-1');

    expect(result.welcome_bonus).toBe(0);
    expect(ledger('bonus')).toHaveLength(0);
    expect(walletRow().total_points).toBe(WELCOME + SUBTOTAL);
  });

  it('two concurrent first orders on one wallet grant the welcome bonus once', async () => {
    // Both orders pass the ledger check and find no bonus row at the same
    // instant — only the atomic claim on welcome_bonus_granted decides.
    seed({
      wallet: [{ id: 'cl-1', vendor_id: VENDOR, customer_phone: PHONE, total_points: 0, lifetime_points: 0, total_orders: 0, total_spent: 0 }],
      orders: [order('ord-1'), order('ord-2')],
    });

    const [a, b] = await Promise.all([credit('ord-1'), credit('ord-2')]);

    expect(a.earned + b.earned).toBe(SUBTOTAL * 2);
    expect(a.welcome_bonus + b.welcome_bonus).toBe(WELCOME);
    expect(ledger('bonus')).toHaveLength(1);
    expect(walletRow().total_points).toBe(WELCOME + SUBTOTAL * 2);
    expect(walletRow().lifetime_points).toBe(SUBTOTAL * 2);
  });

  it('a legacy wallet that already received a welcome bonus is not granted another', async () => {
    seed({
      wallet: [{ id: 'cl-1', vendor_id: VENDOR, customer_phone: PHONE, total_points: WELCOME, lifetime_points: 0, total_orders: 0, total_spent: 0 }],
      ledger: [{
        id: 'lt-1', vendor_id: VENDOR, customer_phone: PHONE,
        transaction_type: 'bonus', points_change: WELCOME,
        description: 'Welcome bonus — joined the loyalty program', balance_after: WELCOME,
      }],
    });

    const result = await credit('ord-1');

    expect(result.welcome_bonus).toBe(0);
    expect(ledger('bonus')).toHaveLength(1); // the pre-existing row, untouched
    expect(walletRow().total_points).toBe(WELCOME + SUBTOTAL);
  });

  it('an order credited before the claim flag existed is not credited again', async () => {
    // Orders earned before this flag shipped carry no loyalty_credited value,
    // so only the ledger row knows they were already paid out.
    seed({
      wallet: [{ id: 'cl-1', vendor_id: VENDOR, customer_phone: PHONE, total_points: SUBTOTAL, lifetime_points: SUBTOTAL, total_orders: 1, total_spent: SUBTOTAL, welcome_bonus_granted: true }],
      ledger: [{
        id: 'lt-1', vendor_id: VENDOR, customer_phone: PHONE, transaction_type: 'earned',
        points_change: SUBTOTAL, order_id: 'ord-1', description: 'Earned 50 points on order ORD-1', balance_after: SUBTOTAL,
      }],
    });

    const result = await credit('ord-1');

    expect(result).toBeNull();
    expect(walletRow().total_points).toBe(SUBTOTAL);
    expect(ledger('earned')).toHaveLength(1);
  });

  it('an order that earns nothing is not marked as credited', async () => {
    seed({ ledger: [], orders: [{ ...order('ord-1'), loyalty_credited: false }] });
    // 0.001 × 50 floors to 0 points — nothing to credit for this order.
    db.tables.LoyaltyProgram[0].points_per_currency = 0.001;

    const result = await credit('ord-1');

    expect(result).toBeNull();
    expect(db.tables.CustomerLoyalty || []).toHaveLength(0);
    expect(db.tables.Order[0].loyalty_credited).toBe(false);
  });
});