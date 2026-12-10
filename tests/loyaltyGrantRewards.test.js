// GRANT REWARDS — a reward that gives something instead of money off.
//
//   free_item      → the reward's menu item added as ONE zero-priced line
//   free_delivery  → the order's delivery fee zeroed (not also discounted)
//
// Both are priced by the SERVER from stored data, at both call sites, through
// the real handlers:
//   - redeemLoyaltyPoints (apply / hold): base44/functions/redeemLoyaltyPoints/entry.ts
//     → loadServerPricing() + checkRewardEligibility() + reserveReward()
//   - createOrder (commit / deduction): base44/functions/createOrder/entry.ts
//     → checkRewardEligibility() then the grant branch that rewrites orderItems
//       or deliveryFee
//
// The protections these tests pin down:
//   1. a free item's line is appended by the server, once, at price 0 — the
//      cart never supplies it and no money comes off the bill;
//   2. a free delivery reward zeroes the fee and is NOT also taken off as a
//      discount (the customer is not "paid" for their own delivery fee);
//   3. free delivery is refused on an order that carries no fee (pickup);
//   4. a free item that is off the menu cannot be granted;
//   5. the grant is still spent exactly once — a replayed place-order reuses
//      nothing and adds no second free line.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import redeemHandler from '../base44/functions/redeemLoyaltyPoints/entry.ts';
import createOrderHandler from '../base44/functions/createOrder/entry.ts';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

const VENDOR = 'v_grant';
const CUSTOMER = { id: 'cust-grant', role: 'user', email: 'grant@test' };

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
  id: 'p-grant', vendor_id: VENDOR, vendor_currency: 'CAD', vendor_timezone: 'America/Toronto',
  vendor_tax: { name: 'HST', percentage: 13 },
  vendor_delivery_config: { type: 'fixed', fixed_amount: 5 },
  vendor_operating_hours: ALL_DAYS,
};

const MENU = [
  {
    id: 'item-burger', vendor_id: VENDOR, category_id: 'cat-mains',
    name: 'Burger', base_price: 12.0, is_available: true,
  },
  {
    id: 'item-fries', vendor_id: VENDOR, category_id: 'cat-mains',
    name: 'Fries', base_price: 4.5, is_available: true,
  },
];
const CATEGORIES = [{ id: 'cat-mains', vendor_id: VENDOR, is_active: true }];

const PROGRAM = {
  id: 'lp-grant', vendor_id: VENDOR, is_active: true, program_name: 'Grant Rewards',
  points_per_currency: 1, tier_system_enabled: false, tiers: [],
};

const FREE_ITEM = {
  id: 'rw-fries', vendor_id: VENDOR, reward_name: 'Free Fries',
  reward_type: 'free_item', free_item_id: 'item-fries', reward_value: 0,
  points_required: 50, is_active: true,
};

const FREE_DELIVERY = {
  id: 'rw-delivery', vendor_id: VENDOR, reward_name: 'Free Delivery',
  reward_type: 'free_delivery', reward_value: 0,
  points_required: 30, is_active: true,
};

// The cart the server prices: one 12.00 burger.
const ITEMS = [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }];

let db;

function seed({ rewards = [], wallet: over = {} } = {}) {
  db = makeDb({
    PublicVendorProfile: [PROFILE],
    MenuItem: MENU,
    Category: CATEGORIES,
    AvailabilitySchedule: [],
    Coupon: [],
    DeliveryZone: [],
    PlatformSettings: [{ setting_key: 'main' }],
    LoyaltyProgram: [PROGRAM],
    LoyaltyReward: rewards,
    CustomerLoyalty: [{
      id: 'cl-grant', vendor_id: VENDOR, customer_user_id: CUSTOMER.id,
      customer_phone: '5550111', total_points: 300, reserved_points: 0,
      points_redeemed: 0, current_tier: 'Bronze',
      ...over,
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

const apply = (rewardId, extra = {}) => redeemHandler(post({
  vendor_id: VENDOR, reward_id: rewardId, items: ITEMS,
  idempotency_key: 'k1', ...extra,
}));

const placeOrder = (reservationId, rewardId, extra = {}) => createOrderHandler(post({
  vendor_id: VENDOR,
  items: [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }],
  customer_name: 'Ali', customer_phone: '5550111',
  delivery_type: 'pickup', payment_method: 'cash',
  customer_user_id: CUSTOMER.id,
  loyalty_reward_id: rewardId,
  loyalty_reservation_id: reservationId,
  ...extra,
}));

const wallet = () => db.tables.CustomerLoyalty[0];
const orders = () => db.tables.Order || [];
const ledgerRows = () => db.tables.LoyaltyTransaction || [];
const freeLines = (order) => (order.items || []).filter((l) => l.menu_item_id === 'item-fries');

describe('free_item', () => {
  it('holds points and carries the grant, taking nothing off the bill', async () => {
    seed({ rewards: [FREE_ITEM] });

    const res = await apply('rw-fries');
    const body = await res.json();

    expect(res.status).toBe(200);
    // The item is granted, not discounted: 0.00 off, but the item's stored
    // price travels on the grant so the checkout can label it.
    expect(body.discount_amount).toBe(0);
    expect(body.grant).toEqual({
      type: 'free_item', menu_item_id: 'item-fries', name: 'Fries', value: 4.5,
    });
    // HELD only — the wallet is untouched until the order is placed.
    expect(wallet().total_points).toBe(300);
    expect(wallet().reserved_points).toBe(50);
  });

  it('adds exactly one zero-priced line at place-order and deducts the points once', async () => {
    seed({ rewards: [FREE_ITEM] });

    const held = await (await apply('rw-fries')).json();
    const placed = await placeOrder(held.reservation_id, 'rw-fries');
    const placedBody = await placed.json();

    expect(placed.status).toBe(200);
    const order = placedBody.order;
    const lines = freeLines(order);
    expect(lines).toHaveLength(1);
    expect(lines[0].name).toBe('Fries');
    expect(lines[0].quantity).toBe(1);
    expect(lines[0].price).toBe(0);
    expect(lines[0].subtotal).toBe(0);
    // The free item does not change what the customer pays: 12.00 + 13% tax.
    expect(order.subtotal).toBe(12);
    expect(order.discount_amount).toBe(0);
    expect(order.total_amount).toBe(13.56);
    // Points spent once, with the order id on the ledger.
    expect(wallet().points_redeemed).toBe(50);
    expect(ledgerRows().filter((t) => t.transaction_type === 'redeemed')).toHaveLength(1);
  });

  it('ignores a client-supplied discount amount — a grant is never money', async () => {
    seed({ rewards: [FREE_ITEM] });

    const held = await (await apply('rw-fries', { discount_amount: 999 })).json();
    const placed = await placeOrder(held.reservation_id, 'rw-fries', {
      loyalty_discount_amount: 999,
    });
    const placedBody = await placed.json();

    expect(placed.status).toBe(200);
    expect(placedBody.order.discount_amount).toBe(0);
    expect(placedBody.order.total_amount).toBe(13.56);
  });

  it('cannot be granted when the item is no longer on sale', async () => {
    seed({ rewards: [FREE_ITEM] });
    db.tables.MenuItem.find((m) => m.id === 'item-fries').is_available = false;

    const res = await apply('rw-fries');
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/not available/i);
    expect(wallet().reserved_points).toBe(0);
    expect(db.tables.LoyaltyReservation).toHaveLength(0);
  });

  it('a replayed place-order adds no second free line and spends nothing twice', async () => {
    seed({ rewards: [FREE_ITEM] });

    const held = await (await apply('rw-fries')).json();
    const first = await placeOrder(held.reservation_id, 'rw-fries');
    expect(first.status).toBe(200);

    const again = await placeOrder(held.reservation_id, 'rw-fries', {
      client_order_id: 'second',
    });

    expect(again.status).toBe(409);
    expect(orders()).toHaveLength(1);
    expect(freeLines(orders()[0])).toHaveLength(1);
    expect(wallet().points_redeemed).toBe(50);
    expect(ledgerRows().filter((t) => t.transaction_type === 'redeemed')).toHaveLength(1);
  });
});

describe('free_delivery', () => {
  it('prices the grant at the server delivery fee and takes it off the total', async () => {
    seed({ rewards: [FREE_DELIVERY] });

    const res = await apply('rw-delivery', { delivery_type: 'delivery' });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.discount_amount).toBe(5);
    expect(body.grant).toEqual({ type: 'free_delivery', menu_item_id: '', name: '', value: 5 });
    // The fee the hold was priced against is frozen for the commit.
    expect(db.tables.LoyaltyReservation[0].delivery_fee_saved).toBe(5);
    expect(db.tables.LoyaltyReservation[0].grant_type).toBe('free_delivery');
  });

  it('zeroes the delivery fee on the order without also discounting it', async () => {
    seed({ rewards: [FREE_DELIVERY] });

    const held = await (await apply('rw-delivery', { delivery_type: 'delivery' })).json();
    const placed = await placeOrder(held.reservation_id, 'rw-delivery', {
      delivery_type: 'delivery',
    });
    const placedBody = await placed.json();

    expect(placed.status).toBe(200);
    const order = placedBody.order;
    expect(order.delivery_fee).toBe(0);
    expect(order.discount_amount).toBe(0);
    // 12.00 + 13% tax, no fee, and the fee is not taken off a second time.
    expect(order.total_amount).toBe(13.56);
    expect(wallet().points_redeemed).toBe(30);
    expect(ledgerRows().filter((t) => t.transaction_type === 'redeemed')).toHaveLength(1);
  });

  it('is refused on a pickup order that carries no delivery fee', async () => {
    seed({ rewards: [FREE_DELIVERY] });

    const res = await apply('rw-delivery', { delivery_type: 'pickup' });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/delivery order/i);
    expect(wallet().reserved_points).toBe(0);
    expect(db.tables.LoyaltyReservation).toHaveLength(0);
  });
});