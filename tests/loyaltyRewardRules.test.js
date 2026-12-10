// PHASE 3 — THE REWARD'S OWN RULES ARE SERVER-SIDE.
//
// Every rule a vendor configures on a reward is enforced from the STORED reward
// and the wallet, through the REAL call sites (redeemLoyaltyPoints for the hold,
// createOrder for the deduction):
//   - the discount is computed on the SERVER subtotal (the cart is re-priced
//     from the menu; a client-supplied subtotal is ignored), and the client
//     never supplies an amount at all;
//   - usage_limit can't be exceeded — rejected at apply, and the counter is
//     incremented exactly once per committed redemption, atomically;
//   - tier_required is checked against the customer's current tier at apply AND
//     at commit;
//   - valid_until and minimum_order_amount use stored/server data.
// Remove any single check in base44/shared/loyaltyRewardRules.ts (or the guarded
// $inc in commitReservation) and the matching test below fails.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import redeemHandler from '../base44/functions/redeemLoyaltyPoints/entry.ts';
import createOrderHandler from '../base44/functions/createOrder/entry.ts';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

const VENDOR = 'v_rules';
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

// Bronze < Silver < Gold, as the vendor defined them.
const PROGRAM = {
  id: 'lp1', vendor_id: VENDOR, is_active: true, program_name: 'Rules Rewards',
  points_per_currency: 1, tier_system_enabled: true,
  tiers: [
    { name: 'Bronze', min_points: 0, points_multiplier: 1 },
    { name: 'Silver', min_points: 500, points_multiplier: 1.1 },
    { name: 'Gold', min_points: 2000, points_multiplier: 1.25 },
  ],
};

const baseReward = {
  vendor_id: VENDOR, reward_name: '$5 off',
  reward_type: 'discount_fixed', reward_value: 5, points_required: 40, is_active: true,
};

// The cart the server prices: one 12.00 burger. A client "subtotal" is supplied
// in several tests below and must never matter.
const ITEMS = [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }];

let db;

function seed({ rewards = [], wallet: over = {}, reservations = [] } = {}) {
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
      id: 'cl-1', vendor_id: VENDOR, customer_user_id: CUSTOMER.id,
      customer_phone: '5550001', total_points: 400, reserved_points: 0,
      points_redeemed: 0, current_tier: 'Bronze',
      ...over,
    }],
    LoyaltyTransaction: [],
    LoyaltyReservation: reservations,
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

const placeOrder = (reservationId, rewardId, amount, extra = {}) => createOrderHandler(post({
  vendor_id: VENDOR,
  items: [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }],
  customer_name: 'Ali', customer_phone: '5550001',
  delivery_type: 'pickup', payment_method: 'cash',
  loyalty_reward_id: rewardId,
  loyalty_discount_amount: amount,
  loyalty_reservation_id: reservationId,
  ...extra,
}));

const wallet = () => db.tables.CustomerLoyalty[0];
const rewards = () => db.tables.LoyaltyReward;
const reservations = () => db.tables.LoyaltyReservation || [];
const ledgerRows = () => db.tables.LoyaltyTransaction || [];

describe('usage_limit', () => {
  it('a reward already at its usage limit cannot be reserved', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-used', usage_limit: 3, usage_count: 3 }],
    });

    const res = await apply('rw-used');
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/redemption limit/i);
    // No hold, no reservation row, nothing moved.
    expect(wallet().reserved_points).toBe(0);
    expect(wallet().total_points).toBe(400);
    expect(reservations()).toHaveLength(0);
  });

  it('a reward with one use left can still be reserved', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-last', usage_limit: 3, usage_count: 2 }],
    });

    const res = await apply('rw-last');

    expect(res.status).toBe(200);
    // Still not counted — only a committed redemption spends a use.
    expect(rewards()[0].usage_count).toBe(2);
  });

  it('usage_count increments once per committed redemption', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-cap', usage_limit: 5, usage_count: 0 }],
    });

    const held = await (await apply('rw-cap')).json();
    expect(held.ok).toBe(true);
    expect(rewards()[0].usage_count).toBe(0); // held ≠ used

    const placed = await placeOrder(held.reservation_id, 'rw-cap', 5);
    const placedBody = await placed.json();

    expect(placed.status).toBe(200);
    expect(placedBody.order.discount_amount).toBe(5);
    expect(rewards()[0].usage_count).toBe(1);
    expect(reservations()[0].status).toBe('committed');
    // And the points were spent, once, with the order id on the ledger.
    // 400 − 40 spent = 360, plus the 12 the order itself earned back
    // (points_per_currency 1 × the 12.00 subtotal).
    expect(wallet().total_points).toBe(372);
    expect(wallet().points_redeemed).toBe(40);
    expect(ledgerRows().filter((t) => t.transaction_type === 'redeemed')).toHaveLength(1);
    const redeemed = ledgerRows().find((t) => t.transaction_type === 'redeemed');
    expect(redeemed.order_id).toBe(placedBody.order.id);
    const pointsAfter = wallet().total_points;

    // A second order on the same hold is refused, so the counter cannot tick twice.
    const again = await placeOrder(held.reservation_id, 'rw-cap', 5, { client_order_id: 'second' });
    expect(again.status).toBe(409);
    expect(rewards()[0].usage_count).toBe(1);
    expect(wallet().total_points).toBe(pointsAfter);
    expect(ledgerRows().filter((t) => t.transaction_type === 'redeemed')).toHaveLength(1);
  });

  it('a reward that used its last use can no longer be reserved', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-final', usage_limit: 1, usage_count: 0 }],
    });

    // One customer spends the single use.
    const held = await (await apply('rw-final')).json();
    const placed = await placeOrder(held.reservation_id, 'rw-final', 5);
    expect(placed.status).toBe(200);
    expect(rewards()[0].usage_count).toBe(1);

    // A fresh apply now finds the cap reached and takes no hold.
    const blocked = await apply('rw-final', { idempotency_key: 'second-customer' });

    expect(blocked.status).toBe(400);
    expect((await blocked.json()).error).toMatch(/redemption limit/i);
    expect(reservations()).toHaveLength(1); // only the committed one
    expect(wallet().reserved_points).toBe(0);
  });
});

describe('tier_required', () => {
  it('a reward above the customer’s tier is rejected at apply', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-gold', tier_required: 'Gold' }],
      wallet: { current_tier: 'Silver' },
    });

    const res = await apply('rw-gold');
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error).toMatch(/Gold tier/i);
    expect(reservations()).toHaveLength(0);
    expect(wallet().reserved_points).toBe(0);
  });

  it('a reward at or below the customer’s tier is allowed', async () => {
    seed({
      rewards: [
        { ...baseReward, id: 'rw-gold', reward_name: 'Gold reward', tier_required: 'Gold' },
        { ...baseReward, id: 'rw-bronze', reward_name: 'Bronze reward', tier_required: 'Bronze' },
      ],
      wallet: { current_tier: 'Gold' },
    });

    expect((await apply('rw-gold', { idempotency_key: 'a' })).status).toBe(200);
    expect((await apply('rw-bronze', { idempotency_key: 'b' })).status).toBe(200);
  });

  it('a wallet with no tier counts as the lowest rung', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-silver', tier_required: 'Silver' }],
      wallet: { current_tier: null },
    });

    expect((await apply('rw-silver')).status).toBe(403);
  });

  it('the tier is re-checked at commit, so a downgrade hands out nothing', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-silver', tier_required: 'Silver', usage_limit: 5, usage_count: 0 }],
      wallet: { current_tier: 'Silver' },
    });

    const held = await (await apply('rw-silver')).json();
    expect(held.ok).toBe(true);

    // The customer drops a tier while the hold is open.
    db.tables.CustomerLoyalty[0].current_tier = 'Bronze';

    const res = await placeOrder(held.reservation_id, 'rw-silver', 5);

    expect(res.status).toBe(403);
    expect(db.tables.Order || []).toHaveLength(0); // refused before the order exists
    expect(wallet().total_points).toBe(400); // nothing deducted
    expect(wallet().reserved_points).toBe(40); // the hold is handed back
    expect(rewards()[0].usage_count).toBe(0); // and no use is spent
    expect(ledgerRows()).toHaveLength(0);
  });
});

describe('minimum_order_amount on the SERVER subtotal', () => {
  it('is enforced against the priced cart, not the client’s claimed subtotal', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-min50', minimum_order_amount: 50 }],
    });

    // The cart is worth 12.00. The client claims 999 — it must not help.
    const res = await apply('rw-min50', { subtotal: 999 });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/Minimum order of 50/i);
    expect(reservations()).toHaveLength(0);
  });

  it('lets a cart that really meets the minimum through', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-min10', minimum_order_amount: 10 }],
    });

    const res = await apply('rw-min10');
    const body = await res.json();

    expect(res.status).toBe(200);
    // 12.00 cart qualifies for a 10.00 minimum.
    expect(body.discount_amount).toBe(5);
  });

  it('an empty cart cannot be priced, so nothing can be applied', async () => {
    seed({ rewards: [{ ...baseReward, id: 'rw-any' }] });

    const res = await apply('rw-any', { items: [] });

    expect(res.status).toBe(400);
    expect(reservations()).toHaveLength(0);
  });
});

describe('valid_until', () => {
  it('an expired reward cannot be reserved', async () => {
    seed({
      rewards: [{ ...baseReward, id: 'rw-old', valid_until: '2020-01-01' }],
    });

    const res = await apply('rw-old');

    expect(res.status).toBe(400);
    expect(reservations()).toHaveLength(0);
  });
});

describe('the discount is server-computed', () => {
  it('a percentage reward is worked out on the server subtotal', async () => {
    seed({
      rewards: [{
        ...baseReward, id: 'rw-10pct', reward_name: '10% off',
        reward_type: 'discount_percentage', reward_value: 10, points_required: 40,
      }],
    });

    // Claims a 500.00 subtotal; the real cart is 12.00 → 10% is 1.20.
    const res = await apply('rw-10pct', { subtotal: 500 });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.discount_amount).toBe(1.2);
    expect(body.discount_type).toBe('percentage');
    // The frozen server subtotal travels with the hold for the commit.
    expect(reservations()[0].order_subtotal).toBe(12);
    expect(reservations()[0].discount_amount).toBe(1.2);
  });

  it('the client never supplies an amount — a tampered one is ignored', async () => {
    seed({ rewards: [{ ...baseReward, id: 'rw-5' }] });

    const res = await apply('rw-5', { discount_amount: 999, loyalty_discount_amount: 999 });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.discount_amount).toBe(5);
    expect(reservations()[0].discount_amount).toBe(5);
    // And the order stores the reward's own value too.
    const placed = await placeOrder(body.reservation_id, 'rw-5', 5);
    const placedBody = await placed.json();
    expect(placedBody.order.discount_amount).toBe(5);
  });
});