// THE MONEY RULE, tested through the REAL call site (the createOrder handler,
// not a helper in isolation): a loyalty discount is never taken from the
// client.
//   - the discount is recomputed from the STORED reward;
//   - it is only applied when the caller's figure matches exactly — a tampered
//     loyalty_discount_amount (the whole subtotal, i.e. a free order) is
//     refused before any order row exists;
//   - the reward must be backed by a HOLD the signed-in customer made
//     (LoyaltyReservation) — a bare ledger row or a client-supplied amount is
//     not proof; and the hold is consumed exactly once.
// Remove the claim, the exact-match check, or the signed-in requirement and
// the matching test below fails.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import handler from '../base44/functions/createOrder/entry.ts';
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
  id: 'p1',
  vendor_id: VENDOR,
  vendor_currency: 'CAD',
  vendor_timezone: 'America/Toronto',
  vendor_tax: { name: 'HST', percentage: 13 },
  vendor_delivery_config: { type: 'fixed', fixed_amount: 5 },
  vendor_operating_hours: ALL_DAYS,
};

const MENU = [
  {
    id: 'item-burger', vendor_id: VENDOR, category_id: 'cat-mains',
    name: 'Burger', base_price: 12.0, is_available: true,
  },
];

const CATEGORIES = [{ id: 'cat-mains', vendor_id: VENDOR, is_active: true }];

// $5-off reward, 100 points.
const REWARD = {
  id: 'rw-5off', vendor_id: VENDOR, reward_name: '$5 off',
  reward_type: 'discount_fixed', reward_value: 5, points_required: 100, is_active: true,
};

// The customer applied the reward: the 100 points are HELD (reserved_points),
// not deducted — that is the server-side proof createOrder demands.
const LOYALTY = {
  id: 'cl-1', vendor_id: VENDOR, customer_user_id: CUSTOMER.id,
  customer_phone: '5550001', total_points: 400, reserved_points: 100,
  points_redeemed: 0,
};

const RESERVATION = {
  id: 'res-1', vendor_id: VENDOR, wallet_id: 'cl-1',
  customer_phone: '5550001', customer_user_id: CUSTOMER.id,
  reward_id: REWARD.id, reward_name: '$5 off',
  points_held: 100, discount_amount: 5, discount_type: 'fixed', discount_value: 5,
  status: 'reserved',
  expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  idempotency_key: 'apply-1',
};

const PAYLOAD = {
  vendor_id: VENDOR,
  items: [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }],
  customer_name: 'Ali',
  customer_phone: '5550001',
  delivery_type: 'pickup',
  payment_method: 'cash',
  loyalty_reward_id: REWARD.id,
  loyalty_reservation_id: RESERVATION.id,
};

let db;

function seed({ reservations = [RESERVATION] } = {}) {
  db = makeDb({
    PublicVendorProfile: [PROFILE],
    MenuItem: MENU,
    Category: CATEGORIES,
    AvailabilitySchedule: [],
    Coupon: [],
    DeliveryZone: [],
    PlatformSettings: [{ setting_key: 'main' }],
    LoyaltyReward: [REWARD],
    CustomerLoyalty: [{ ...LOYALTY }],
    LoyaltyTransaction: [],
    LoyaltyReservation: reservations.map((r) => ({ ...r })),
  });
  globalThis.__testClient = makeClient(db, CUSTOMER);
}

beforeEach(() => seed());

afterEach(() => {
  delete globalThis.__testClient;
});

const wallet = () => db.tables.CustomerLoyalty[0];
const reservation = () => db.tables.LoyaltyReservation[0];

describe('createOrder — loyalty discount is server-computed, never trusted', () => {
  it('rejects a tampered discount equal to the subtotal (free-order attempt)', async () => {
    const res = await handler(post({ ...PAYLOAD, loyalty_discount_amount: 12 }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/could not be verified/i);
    // Nothing was created and nothing was handed over.
    expect(db.tables.Order || []).toHaveLength(0);
    expect(wallet().total_points).toBe(400);
    expect(wallet().reserved_points).toBe(100);
    // The hold is handed back, so the customer can try again with the same one.
    expect(reservation().status).toBe('reserved');
    expect(reservation().order_id).toBeUndefined();
  });

  it('rejects any amount that does not match the reward value', async () => {
    const res = await handler(post({ ...PAYLOAD, loyalty_discount_amount: 5.5 }));

    expect(res.status).toBe(400);
    expect(db.tables.Order || []).toHaveLength(0);
    expect(reservation().status).toBe('reserved');
  });

  it('rejects a discount with no backing hold', async () => {
    seed({ reservations: [] });
    const res = await handler(post({ ...PAYLOAD, loyalty_discount_amount: 5 }));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body.error).toMatch(/re-apply/i);
    expect(db.tables.Order || []).toHaveLength(0);
    expect(wallet().total_points).toBe(400);
  });

  it('rejects a discount sent without a reservation id at all', async () => {
    const { loyalty_reservation_id, ...bare } = PAYLOAD;
    const res = await handler(post({ ...bare, loyalty_discount_amount: 5 }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toMatch(/re-apply/i);
    expect(db.tables.Order || []).toHaveLength(0);
  });

  it('applies the reward’s own value and commits the hold onto the order', async () => {
    const res = await handler(post({ ...PAYLOAD, loyalty_discount_amount: 5 }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.order.discount_amount).toBe(5);
    expect(body.order.subtotal).toBe(12);
    // 13% on the discounted base of 7 → 0.91, total 12 + 0.91 − 5.
    expect(body.order.tax_amount).toBe(0.91);
    expect(body.order.total_amount).toBe(7.91);

    // Deducted now — once — and the hold consumed by this order, not left held.
    expect(wallet().total_points).toBe(300);
    expect(wallet().points_redeemed).toBe(100);
    expect(wallet().reserved_points).toBe(0);
    expect(reservation().status).toBe('committed');
    expect(reservation().order_id).toBe(body.order.id);

    const ledger = db.tables.LoyaltyTransaction || [];
    expect(ledger).toHaveLength(1);
    expect(ledger[0].points_change).toBe(-100);
    expect(ledger[0].order_id).toBe(body.order.id);
  });

  it('requires a signed-in customer for a loyalty discount', async () => {
    globalThis.__testClient = makeClient(db, null);
    const res = await handler(post({ ...PAYLOAD, loyalty_discount_amount: 5 }));

    expect(res.status).toBe(401);
    expect(db.tables.Order || []).toHaveLength(0);
    expect(wallet().total_points).toBe(400);
  });
});