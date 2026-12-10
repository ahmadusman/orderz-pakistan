// LOYALTY CLAWBACK is money in the other direction: reversing an order must
// take back EXACTLY what that order moved — no more (the wallet-level welcome
// bonus stays), no less (points the order spent come back), never twice, and
// never below zero.
//
// The last two tests drive the REAL handlers (manageOrderIssue 'cancel' and
// 'refund') — the exact call sites that invoke clawbackOrderPoints — so the
// wiring itself is under test, not just the helper.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { clawbackOrderPoints } from '../base44/shared/loyaltyClawback.ts';
import manageOrderIssue from '../base44/functions/manageOrderIssue/entry.ts';

const VENDOR = 'v_loyalty';
const PHONE = '5550001';
const VENDOR_USER = { id: VENDOR, role: 'user', full_name: 'Vendor' };

const order = (over = {}) => ({
  id: 'ord-1', vendor_id: VENDOR, order_number: 'O100', status: 'pending',
  payment_status: 'pending', payment_method: 'cash', customer_phone: PHONE,
  customer_name: 'A Customer', items: [], subtotal: 50, total_amount: 50,
  amount_paid: 0, refund_total: 0, tip_amount: 0, ...over,
});

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE,
  total_points: 150, lifetime_points: 50, points_redeemed: 0, ...over,
});

const earned = (over = {}) => ({
  id: 'tx-earned', vendor_id: VENDOR, customer_phone: PHONE,
  transaction_type: 'earned', points_change: 50, order_id: 'ord-1', ...over,
});

const welcome = {
  id: 'tx-bonus', vendor_id: VENDOR, customer_phone: PHONE,
  transaction_type: 'bonus', points_change: 100, order_id: 'ord-1',
};

const redeemed = {
  id: 'tx-redeemed', vendor_id: VENDOR, customer_phone: PHONE,
  transaction_type: 'redeemed', points_change: -100, order_id: 'ord-1',
};

let db;
let client;

function seed({ orders = [order()], wallets = [wallet()], ledger = [earned()] } = {}) {
  db = makeDb({ Order: orders, CustomerLoyalty: wallets, LoyaltyTransaction: ledger });
  client = makeClient(db);
}

const w = () => (db.tables.CustomerLoyalty || [])[0];
const txs = (type) => (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === type);
const clawback = (over = {}) => clawbackOrderPoints(client, { order_id: 'ord-1', order_number: 'O100', ...over });

describe('clawbackOrderPoints — cancel/refund reversal', () => {
  it('reverses exactly the earned points and leaves the welcome bonus alone', async () => {
    // 150 = 100 welcome bonus + 50 earned on this order; lifetime 50.
    seed({ ledger: [welcome, earned()] });

    const res = await clawback({ reason: 'cancelled' });

    expect(res.reversed).toBe(50);
    expect(w().total_points).toBe(100); // the 100 bonus is still there
    expect(w().lifetime_points).toBe(0); // only the order's earning left lifetime
    const adj = txs('adjusted');
    expect(adj).toHaveLength(1);
    expect(adj[0].points_change).toBe(-50);
    expect(adj[0].order_id).toBe('ord-1');
    expect(adj[0].balance_after).toBe(100);
  });

  it('claws back once, however many times a cancel or refund fires', async () => {
    seed();

    const first = await clawback({ reason: 'cancelled' });
    const second = await clawback({ reason: 'refunded' }); // re-fired path

    expect(first.reversed).toBe(50);
    expect(second).toBeNull();
    expect(w().total_points).toBe(100);
    expect(w().lifetime_points).toBe(0);
    expect(txs('adjusted')).toHaveLength(1);
  });

  it('two concurrent cancels of one order claw back once', async () => {
    // A cancel and a refund webhook landing together: both pass the ledger
    // check before either has written its adjusted row, so only the wallet
    // CLAIM can decide. Remove the claim and both deduct.
    seed();

    const [a, b] = await Promise.all([clawback(), clawback()]);

    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(w().total_points).toBe(100);
    expect(txs('adjusted')).toHaveLength(1);
  });

  it('restores the points the cancelled order had redeemed', async () => {
    // Wallet after redeem-then-earn: 200 − 100 + 50 = 150 spendable.
    seed({ wallets: [wallet({ total_points: 150, lifetime_points: 250, points_redeemed: 100 })], ledger: [welcome, redeemed, earned()] });

    const res = await clawback({ reason: 'cancelled' });

    expect(res.reversed).toBe(50);
    expect(res.restored).toBe(100);
    expect(w().total_points).toBe(200); // back to the pre-order balance
    expect(w().lifetime_points).toBe(200); // the order's 50 never really happened
    expect(w().points_redeemed).toBe(0); // the redemption never consumed anything
    expect(txs('adjusted')[0].points_change).toBe(50); // net move: −50 earned +100 restored
  });

  it('never drives a balance below zero when the points were already spent', async () => {
    seed({ wallets: [wallet({ total_points: 10, lifetime_points: 10 })] });

    const res = await clawback({ reason: 'cancelled' });

    expect(res.reversed).toBe(50);
    expect(w().total_points).toBe(0);
    expect(w().lifetime_points).toBe(0);
    expect(txs('adjusted')[0].points_change).toBe(-10); // only what was really there
    expect(txs('adjusted')[0].balance_after).toBe(0);
  });
});

describe('cancel/refund handlers — the call sites that reverse', () => {
  it('a cancelled order gives its points back once, through manageOrderIssue', async () => {
    seed();
    globalThis.__testClient = makeClient(db, VENDOR_USER);

    const first = await manageOrderIssue(post({ action: 'cancel', order_id: 'ord-1', reason: 'customer_requested' }));
    expect(first.status).toBe(200);

    expect(db.tables.Order[0].status).toBe('cancelled');
    expect(w().total_points).toBe(100);
    expect(txs('adjusted')).toHaveLength(1);

    // The vendor pressing cancel again cannot claw back a second time.
    const again = await manageOrderIssue(post({ action: 'cancel', order_id: 'ord-1', reason: 'customer_requested' }));
    expect(again.status).toBe(400);
    expect(w().total_points).toBe(100);
    expect(txs('adjusted')).toHaveLength(1);
  });

  it('a refund gives the points back, through manageOrderIssue', async () => {
    seed({
      orders: [order({ status: 'delivered', payment_status: 'paid', amount_paid: 50 })],
      ledger: [welcome, earned()],
    });
    globalThis.__testClient = makeClient(db, VENDOR_USER);

    const res = await manageOrderIssue(post({ action: 'refund', order_id: 'ord-1', kind: 'full' }));
    expect(res.status).toBe(200);

    expect(txs('adjusted')).toHaveLength(1);
    expect(w().total_points).toBe(100);
    expect(w().lifetime_points).toBe(0);
  });
});