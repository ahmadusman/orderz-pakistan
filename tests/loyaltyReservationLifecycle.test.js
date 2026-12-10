// PHASE 3 — reserve → commit → release, tested through the REAL call sites
// (the redeemLoyaltyPoints handler that reserves/releases, and the createOrder
// handler that commits):
//   - apply then remove (the × chip) leaves the balance untouched;
//   - apply then abandon (hold times out) leaves the balance untouched and
//     frees the hold, so the customer can spend those points again;
//   - apply then place deducts exactly once, at commit, and writes the redeemed
//     LoyaltyTransaction with the order's id;
//   - a reservation can never be committed twice (one order per hold).
// Take the deduction back out of commitReservation (or drop the guarded
// reserved → committing claim) and the matching test below fails.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import redeemHandler from '../base44/functions/redeemLoyaltyPoints/entry.ts';
import createOrderHandler from '../base44/functions/createOrder/entry.ts';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

const VENDOR = 'v_loyalty';
const CUSTOMER = { id: 'cust-1', role: 'user', email: 'customer@test' };

const ALL_DAYS = {
  monday: { open: '00:00', close: '23:59' },
  tuesday: { open: '00:00', close: '23:59' },
  wednesday: { open: '00:00', close: '23:59' },
  thursday: { open: '00:00', close: '23:59' },
  friday: { open: '00:00', close: '23:59' },
  saturday: { open: '00:00', close: '23:59' },
  sunday: { open: '00:00', close: '23:59' },
};

const PROFILE = {
  id: 'p1', vendor_id: VENDOR, vendor_currency: 'CAD', vendor_timezone: 'America/Toronto',
  vendor_tax: { name: 'HST', percentage: 13 },
  vendor_delivery_config: { type: 'fixed', fixed_amount: 5 },
  vendor_operating_hours: ALL_DAYS,
};

const MENU = [{
  id: 'item-burger', vendor_id: VENDOR, category_id: 'cat-mains',
  name: 'Burger', base_price: 12.0, is_available: true,
}];
const CATEGORIES = [{ id: 'cat-mains', vendor_id: VENDOR, is_active: true }];

// $5 off for 40 points.
const REWARD = {
  id: 'rw-5off', vendor_id: VENDOR, reward_name: '$5 off',
  reward_type: 'discount_fixed', reward_value: 5, points_required: 40, is_active: true,
};

let db;

function seed({ points = 100, reserved = 0 } = {}) {
  db = makeDb({
    PublicVendorProfile: [PROFILE],
    MenuItem: MENU,
    Category: CATEGORIES,
    AvailabilitySchedule: [],
    Coupon: [],
    DeliveryZone: [],
    PlatformSettings: [{ setting_key: 'main' }],
    LoyaltyReward: [REWARD],
    CustomerLoyalty: [{
      id: 'cl-1', vendor_id: VENDOR, customer_user_id: CUSTOMER.id,
      customer_phone: '5550001', total_points: points, reserved_points: reserved,
      points_redeemed: 0,
    }],
    LoyaltyTransaction: [],
    LoyaltyReservation: [],
  });
  globalThis.__testClient = makeClient(db, CUSTOMER);
}

beforeEach(() => seed());
afterEach(() => {
  delete globalThis.__testClient;
});

// The cart, not an amount: the server prices these items itself (12.00).
const ITEMS = [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }];
const apply = (payload = {}) => redeemHandler(post({
  vendor_id: VENDOR, reward_id: REWARD.id, items: ITEMS, idempotency_key: 'k1', ...payload,
}));
const applyJson = async (payload) => (await apply(payload)).json();

const release = (reservationId) => redeemHandler(post({
  action: 'release', vendor_id: VENDOR, reservation_id: reservationId,
}));

const placeOrder = (reservationId, extra = {}) => createOrderHandler(post({
  vendor_id: VENDOR,
  items: [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }],
  customer_name: 'Ali', customer_phone: '5550001',
  delivery_type: 'pickup', payment_method: 'cash',
  loyalty_reward_id: REWARD.id,
  loyalty_discount_amount: 5,
  loyalty_reservation_id: reservationId,
  ...extra,
}));

const wallet = () => db.tables.CustomerLoyalty[0];
const ledgerRows = () => db.tables.LoyaltyTransaction || [];
const reservations = () => db.tables.LoyaltyReservation || [];

describe('loyalty redemption lifecycle — reserve → commit → release', () => {
  it('apply then remove (× chip) leaves the balance untouched', async () => {
    const held = await applyJson();

    expect(held.ok).toBe(true);
    expect(held.reservation_id).toBeTruthy();
    // Reserved, not deducted.
    expect(wallet().total_points).toBe(100);
    expect(wallet().reserved_points).toBe(40);
    expect(held.available_points).toBe(60);
    expect(ledgerRows()).toHaveLength(0);

    const released = await (await release(held.reservation_id)).json();

    expect(released.ok).toBe(true);
    expect(released.released).toBe(true);
    // Points are back in full — the × chip can never cost the customer anything.
    expect(wallet().total_points).toBe(100);
    expect(wallet().reserved_points).toBe(0);
    expect(ledgerRows()).toHaveLength(0);
    expect(reservations()[0].status).toBe('released');
  });

  it('releasing twice is a no-op (and never frees a second hold)', async () => {
    const held = await applyJson();

    await release(held.reservation_id);
    const again = await (await release(held.reservation_id)).json();

    expect(again.ok).toBe(true);
    expect(again.released).toBe(false);
    expect(wallet().total_points).toBe(100);
    expect(wallet().reserved_points).toBe(0);
  });

  it('apply then abandon (timeout) leaves the balance untouched and frees the hold', async () => {
    const held = await applyJson();
    expect(wallet().reserved_points).toBe(40);

    // Time passes: the hold lapses. Nothing was deducted, so the balance is
    // already whole — and the next apply sweeps the stale hold.
    db.tables.LoyaltyReservation[0].expires_at = new Date(Date.now() - 60_000).toISOString();

    expect(wallet().total_points).toBe(100);
    expect(ledgerRows()).toHaveLength(0);

    const next = await applyJson({ idempotency_key: 'k2' });

    expect(next.ok).toBe(true);
    expect(reservations()[0].status).toBe('expired');
    // The swept hold is gone and only the NEW one is held: 100 − 40 free = 60.
    expect(wallet().reserved_points).toBe(40);
    expect(next.available_points).toBe(60);
    expect(wallet().total_points).toBe(100);
  });

  it('apply then place deducts exactly once, at commit, with the order id', async () => {
    const held = await applyJson();

    const res = await placeOrder(held.reservation_id);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.order.discount_amount).toBe(5);
    // 13% on the discounted base of 7 → 0.91, total 12 + 0.91 − 5.
    expect(body.order.tax_amount).toBe(0.91);
    expect(body.order.total_amount).toBe(7.91);

    // Deducted now — once — and the hold consumed, not left standing.
    expect(wallet().total_points).toBe(60);
    expect(wallet().points_redeemed).toBe(40);
    expect(wallet().reserved_points).toBe(0);

    expect(ledgerRows()).toHaveLength(1);
    expect(ledgerRows()[0].points_change).toBe(-40);
    expect(ledgerRows()[0].order_id).toBe(body.order.id);
    expect(ledgerRows()[0].balance_after).toBe(60);

    const reservation = reservations()[0];
    expect(reservation.status).toBe('committed');
    expect(reservation.order_id).toBe(body.order.id);
  });

  it('a reservation can never be committed twice', async () => {
    const held = await applyJson();

    const first = await placeOrder(held.reservation_id);
    expect(first.status).toBe(200);

    const second = await placeOrder(held.reservation_id, { client_order_id: 'second-try' });

    expect(second.status).toBe(409);
    // Still one deduction, one ledger row, one order.
    expect(wallet().total_points).toBe(60);
    expect(wallet().points_redeemed).toBe(40);
    expect(ledgerRows()).toHaveLength(1);
    expect(db.tables.Order).toHaveLength(1);
  });

  it('two orders racing for one hold: one wins, one is refused', async () => {
    const held = await applyJson();

    const [a, b] = await Promise.all([
      placeOrder(held.reservation_id),
      placeOrder(held.reservation_id, { client_order_id: 'race-b' }),
    ]);

    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(wallet().total_points).toBe(60);
    expect(ledgerRows()).toHaveLength(1);
  });

  it('a released hold cannot be used to place an order', async () => {
    const held = await applyJson();
    await release(held.reservation_id);

    const res = await placeOrder(held.reservation_id);

    expect(res.status).toBe(409);
    expect(db.tables.Order || []).toHaveLength(0);
    expect(wallet().total_points).toBe(100);
    expect(ledgerRows()).toHaveLength(0);
  });

  it('a hold lapsed past its TTL cannot be committed, and is freed', async () => {
    const held = await applyJson();
    db.tables.LoyaltyReservation[0].expires_at = new Date(Date.now() - 60_000).toISOString();

    const res = await placeOrder(held.reservation_id);

    expect(res.status).toBe(409);
    expect(db.tables.Order || []).toHaveLength(0);
    expect(wallet().total_points).toBe(100);
    expect(wallet().reserved_points).toBe(0);
    expect(ledgerRows()).toHaveLength(0);
  });

  it('holds can never exceed what the wallet can spend', async () => {
    seed({ points: 40 });

    // Only ONE 40-point reward is affordable: the second apply must not hold it.
    const first = await applyJson({ idempotency_key: 'a' });
    const second = await apply({ idempotency_key: 'b' });

    expect(first.ok).toBe(true);
    expect(second.status).toBe(400);
    expect(wallet().total_points).toBe(40);
    expect(wallet().reserved_points).toBe(40);
    expect(reservations()).toHaveLength(1);
  });

  it('a retried apply replays the same hold instead of holding twice', async () => {
    const first = await applyJson();
    const retry = await applyJson();

    expect(retry.replayed).toBe(true);
    expect(retry.reservation_id).toBe(first.reservation_id);
    expect(wallet().reserved_points).toBe(40);
    expect(reservations()).toHaveLength(1);
  });
});