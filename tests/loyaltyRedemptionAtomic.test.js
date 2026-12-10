// THE MONEY RULE for loyalty redemption, tested through the REAL call site
// (the redeemLoyaltyPoints handler, not a helper in isolation):
//   - a hold is ONE ATOMIC, guarded increment of reserved_points requiring
//     total_points − reserved_points ≥ points, so two concurrent applies on a
//     wallet that can only afford one can never both take a hold, and the
//     spendable balance can never go negative;
//   - total_points is NOT touched at apply — the deduction happens once, at
//     Place Order (proved end-to-end in loyaltyReservationLifecycle.test.js);
//   - a retried / double-invoked apply replays the same hold;
//   - an unaffordable apply is rejected and creates NO reservation.
// Remove the guard in holdPoints (or the key replay) and the matching test
// below fails.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import handler from '../base44/functions/redeemLoyaltyPoints/entry.ts';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

const VENDOR = 'v_loyalty';
const CUSTOMER = { id: 'cust-1', role: 'user', email: 'customer@test' };

const REWARD_A = {
  id: 'rw-a', vendor_id: VENDOR, reward_name: '$5 off',
  reward_type: 'discount_fixed', reward_value: 5, points_required: 40, is_active: true,
};
const REWARD_B = { ...REWARD_A, id: 'rw-b', reward_name: '$5 off (alt)' };

// The store the cart is priced against — the apply step recomputes the subtotal
// from these stored prices, so the fixtures have to exist.
const ALL_DAYS = {
  monday: { open: '00:00', close: '23:59' },
  tuesday: { open: '00:00', close: '23:59' },
  wednesday: { open: '00:00', close: '23:59' },
  thursday: { open: '00:00', close: '23:59' },
  friday: { open: '00:00', close: '23:59' },
  saturday: { open: '00:00', close: '23:59' },
  sunday: { open: '00:00', close: '23:59' },
};

const STORE = {
  PublicVendorProfile: [{
    id: 'p1', vendor_id: VENDOR, vendor_currency: 'CAD', vendor_timezone: 'America/Toronto',
    vendor_tax: { name: 'HST', percentage: 13 },
    vendor_delivery_config: { type: 'fixed', fixed_amount: 5 },
    vendor_operating_hours: ALL_DAYS,
  }],
  MenuItem: [{
    id: 'item-burger', vendor_id: VENDOR, category_id: 'cat-mains',
    name: 'Burger', base_price: 12.0, is_available: true,
  }],
  Category: [{ id: 'cat-mains', vendor_id: VENDOR, is_active: true }],
  AvailabilitySchedule: [],
  Coupon: [],
  DeliveryZone: [],
  PlatformSettings: [{ setting_key: 'main' }],
};

// One 12.00 burger — the server prices this itself.
const ITEMS = [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }];

let db;

function seed({ points = 40, rewards = [REWARD_A, REWARD_B], ledger = [] } = {}) {
  db = makeDb({
    ...STORE,
    LoyaltyReward: rewards,
    CustomerLoyalty: [{
      id: 'cl-1', vendor_id: VENDOR, customer_user_id: CUSTOMER.id,
      customer_phone: '5550001', total_points: points, reserved_points: 0,
      points_redeemed: 0,
    }],
    LoyaltyTransaction: ledger,
    LoyaltyReservation: [],
  });
  globalThis.__testClient = makeClient(db, CUSTOMER);
}

beforeEach(() => seed());
afterEach(() => {
  delete globalThis.__testClient;
});

const redeem = (payload = {}) => handler(post({ vendor_id: VENDOR, items: ITEMS, ...payload }));
const wallet = () => db.tables.CustomerLoyalty[0];
const ledgerRows = () => db.tables.LoyaltyTransaction || [];
const reservations = () => db.tables.LoyaltyReservation || [];

describe('redeemLoyaltyPoints — atomic, guarded hold', () => {
  it('two concurrent applies on one wallet cannot both hold (never negative)', async () => {
    // Only ONE 40-point reward is affordable from a 40-point balance.
    seed({ points: 40 });

    const [first, second] = await Promise.all([
      redeem({ reward_id: REWARD_A.id, idempotency_key: 'attempt-a' }),
      redeem({ reward_id: REWARD_B.id, idempotency_key: 'attempt-b' }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 400]);
    // Exactly one hold, worth exactly the one affordable reward.
    expect(wallet().reserved_points).toBe(40);
    expect(wallet().reserved_points).toBeLessThanOrEqual(wallet().total_points);
    expect(reservations().filter((r) => r.status === 'reserved')).toHaveLength(1);
    // Nothing deducted, nothing written to the ledger — the order does that.
    expect(wallet().total_points).toBe(40);
    expect(wallet().points_redeemed).toBe(0);
    expect(ledgerRows()).toHaveLength(0);
  });

  it('many concurrent applies never hold more than the wallet can spend', async () => {
    seed({ points: 90 }); // exactly two 40-point holds are affordable

    const results = await Promise.all(
      ['k1', 'k2', 'k3', 'k4', 'k5'].map((key) =>
        redeem({ reward_id: REWARD_A.id, idempotency_key: key })
      )
    );

    const ok = results.filter((r) => r.status === 200).length;
    expect(ok).toBe(2);
    expect(wallet().reserved_points).toBe(80);
    expect(wallet().reserved_points).toBeLessThanOrEqual(wallet().total_points);
    expect(reservations().filter((r) => r.status === 'reserved')).toHaveLength(2);
    // Still whole: held, never deducted.
    expect(wallet().total_points).toBe(90);
    expect(ledgerRows()).toHaveLength(0);
  });

  it('a retried / double-invoked apply replays the same hold', async () => {
    seed({ points: 100 });

    const first = await redeem({ reward_id: REWARD_A.id, idempotency_key: 'retry-key' });
    const firstBody = await first.json();
    expect(first.status).toBe(200);
    expect(firstBody.replayed).toBe(false);
    expect(firstBody.reservation_id).toBeTruthy();
    // Spendable drops by the held points; the balance itself is untouched.
    expect(firstBody.available_points).toBe(60);
    expect(firstBody.new_balance).toBe(100);

    const retry = await redeem({ reward_id: REWARD_A.id, idempotency_key: 'retry-key' });
    const retryBody = await retry.json();
    expect(retry.status).toBe(200);
    expect(retryBody.replayed).toBe(true);
    expect(retryBody.reservation_id).toBe(firstBody.reservation_id);
    expect(retryBody.available_points).toBe(60);

    // Held once: one reservation, 40 held, four nothing deducted.
    expect(wallet().reserved_points).toBe(40);
    expect(wallet().total_points).toBe(100);
    expect(reservations()).toHaveLength(1);
    expect(ledgerRows()).toHaveLength(0);

    // The key is bound to the reward it reserved.
    const conflict = await redeem({ reward_id: REWARD_B.id, idempotency_key: 'retry-key' });
    expect(conflict.status).toBe(409);
    expect(wallet().reserved_points).toBe(40);
  });

  it('insufficient points is rejected and creates no reservation', async () => {
    seed({ points: 10 });

    const res = await redeem({ reward_id: REWARD_A.id, idempotency_key: 'too-poor' });

    expect(res.status).toBe(400);
    expect(wallet().total_points).toBe(10);
    expect(wallet().reserved_points).toBe(0);
    expect(reservations()).toHaveLength(0);
    expect(ledgerRows()).toHaveLength(0);
  });

  it('requires an idempotency key and holds nothing without one', async () => {
    seed({ points: 100 });

    const res = await redeem({ reward_id: REWARD_A.id });

    expect(res.status).toBe(400);
    expect(wallet().total_points).toBe(100);
    expect(wallet().reserved_points).toBe(0);
    expect(reservations()).toHaveLength(0);
    expect(ledgerRows()).toHaveLength(0);
  });
});