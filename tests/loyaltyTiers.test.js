// LOYALTY TIERS — the ladder is ordered by min_points, and a member's tier is
// re-derived from their CURRENT balance on every balance change, so it moves down
// as well as up.
//
// The balance changes are driven through the REAL call sites (the earning engine,
// the redemption commit, the expiry sweep and the vendor's threshold save), not
// against a helper in isolation, so a path that forgets to re-tier fails here.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { tierForPoints, tierLadder } from '../base44/shared/loyaltyTiers.ts';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';
import { commitReservation } from '../base44/shared/loyaltyReservation.ts';
import recalcLoyaltyTiers from '../base44/functions/recalcLoyaltyTiers/entry.ts';
import expireLoyaltyPoints from '../base44/functions/expireLoyaltyPoints/entry.ts';

const NOW = Date.parse('2026-11-18T12:00:00Z');
const DAY = 86400000;
const ago = (days) => new Date(NOW - days * DAY).toISOString();

const VENDOR = 'v_tiers';
const PHONE = '5550111';
const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Admin' };
const VENDOR_USER = { id: VENDOR, role: 'user', full_name: 'Vendor' };

// Deliberately saved OUT of order (Gold, Bronze, Silver): every test that reads a
// tier proves the ladder is ordered by min_points, never by array position.
const SCRAMBLED = [
  { name: 'Gold', min_points: 500, points_multiplier: 2, benefits: 'VIP access' },
  { name: 'Bronze', min_points: 0, points_multiplier: 1, benefits: 'Standard rewards' },
  { name: 'Silver', min_points: 100, points_multiplier: 1.5, benefits: '1.5x points' },
];

const program = (over = {}) => ({
  id: 'p1', vendor_id: VENDOR, is_active: true, tier_system_enabled: true,
  points_per_currency: 1, minimum_order_amount: 0, welcome_bonus_points: 0,
  points_expiry_days: 0, tiers: SCRAMBLED, ...over,
});

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, customer_name: 'A Member',
  total_points: 0, lifetime_points: 0, points_redeemed: 0, reserved_points: 0,
  current_tier: 'Bronze', ...over,
});

let db;

function seed(tables, user = ADMIN) {
  db = makeDb(tables);
  globalThis.__testClient = makeClient(db, user);
  return db;
}

const walletRow = () => (db.tables.CustomerLoyalty || [])[0];

describe('loyalty tiers — the ladder order', () => {
  it('sorts by min_points, not by the order the vendor saved', () => {
    expect(tierLadder(program()).map((t) => t.name)).toEqual(['Bronze', 'Silver', 'Gold']);
  });

  it('places a member on the highest rung their balance reaches', () => {
    const p = program();
    expect(tierForPoints(p, 0)).toMatchObject({ name: 'Bronze', multiplier: 1 });
    expect(tierForPoints(p, 99)).toMatchObject({ name: 'Bronze' });
    expect(tierForPoints(p, 100)).toMatchObject({ name: 'Silver', multiplier: 1.5 });
    expect(tierForPoints(p, 499)).toMatchObject({ name: 'Silver' });
    expect(tierForPoints(p, 500)).toMatchObject({ name: 'Gold', multiplier: 2 });
  });
});

describe('loyalty tiers — moving up', () => {
  it('earning past a threshold moves the member up', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 0, current_tier: 'Bronze' })],
      Order: [{ id: 'o1', vendor_id: VENDOR, order_number: 'O001', loyalty_credited: false }],
    });

    const res = await creditOrderPoints(makeClient(db, null), {
      vendor_id: VENDOR,
      customer_phone: PHONE,
      subtotal: 500, // 1 point per unit at 1x → 500 points → Gold
      order_id: 'o1',
      order_number: 'O001',
    });

    expect(res.earned).toBe(500);
    expect(walletRow().total_points).toBe(500);
    expect(walletRow().current_tier).toBe('Gold');
  });
});

describe('loyalty tiers — moving down', () => {
  it('redeeming points drops the member a rung', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 600, reserved_points: 500, current_tier: 'Gold' })],
      LoyaltyReward: [{
        id: 'r1', vendor_id: VENDOR, reward_name: '5 off', is_active: true,
        reward_type: 'discount_fixed', reward_value: 5, usage_count: 0,
      }],
      LoyaltyReservation: [{
        id: 'res1', vendor_id: VENDOR, wallet_id: 'w1', customer_phone: PHONE,
        reward_id: 'r1', points_held: 500, status: 'committing', order_subtotal: 100,
      }],
    });

    const client = makeClient(db, null);
    const res = await commitReservation(client, {
      reservation: (db.tables.LoyaltyReservation || [])[0],
      order_id: 'o9',
    });

    expect(res.ok).toBe(true);
    expect(walletRow().total_points).toBe(100);
    expect(walletRow().current_tier).toBe('Silver');
  });

  it('expiring points drops the member a rung', async () => {
    seed({
      LoyaltyProgram: [program({ points_expiry_days: 30 })],
      CustomerLoyalty: [wallet({ total_points: 700, current_tier: 'Gold' })],
      LoyaltyTransaction: [
        { id: 't1', vendor_id: VENDOR, customer_phone: PHONE, transaction_type: 'earned', points_change: 600, created_date: ago(60) },
        { id: 't2', vendor_id: VENDOR, customer_phone: PHONE, transaction_type: 'earned', points_change: 100, created_date: ago(5) },
      ],
    });

    const res = await expireLoyaltyPoints(post({ now_ms: NOW }));
    expect(res.status).toBe(200);

    expect(walletRow().total_points).toBe(100);
    expect(walletRow().current_tier).toBe('Silver');
  });
});

describe('loyalty tiers — editing a threshold re-tiers members', () => {
  const run = (body = {}) => recalcLoyaltyTiers(post({ vendor_id: VENDOR, ...body }));

  it('applies a changed threshold to existing members, up and down', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 200, current_tier: 'Silver' })],
    }, VENDOR_USER);

    // 200 sits on Silver (min 100) as saved: nothing to change.
    const first = await (await run()).json();
    expect(first.changed).toBe(0);
    expect(walletRow().current_tier).toBe('Silver');

    // The vendor raises Silver to 300: 200 no longer reaches it.
    db.tables.LoyaltyProgram[0].tiers = [
      { name: 'Gold', min_points: 900, points_multiplier: 2 },
      { name: 'Silver', min_points: 300, points_multiplier: 1.5 },
      { name: 'Bronze', min_points: 0, points_multiplier: 1 },
    ];

    const raised = await (await run()).json();
    expect(raised.changed).toBe(1);
    expect(raised.by_tier).toMatchObject({ Bronze: 1 });
    expect(walletRow().current_tier).toBe('Bronze');

    // Lowering Gold to 150 moves the same member back up.
    db.tables.LoyaltyProgram[0].tiers = [
      { name: 'Gold', min_points: 150, points_multiplier: 2 },
      { name: 'Silver', min_points: 300, points_multiplier: 1.5 },
      { name: 'Bronze', min_points: 0, points_multiplier: 1 },
    ];

    const lowered = await (await run()).json();
    expect(lowered.changed).toBe(1);
    expect(walletRow().current_tier).toBe('Gold');
  });

  it('refuses a vendor re-tiering another store', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ total_points: 200, current_tier: 'Silver' })],
    }, VENDOR_USER);

    const res = await recalcLoyaltyTiers(post({ vendor_id: 'v_other' }));
    expect(res.status).toBe(403);
    expect(walletRow().current_tier).toBe('Silver');
  });

  it('refuses an unauthenticated caller', async () => {
    seed({ LoyaltyProgram: [program()], CustomerLoyalty: [wallet({ total_points: 200 })] }, null);
    expect((await recalcLoyaltyTiers(post({ vendor_id: VENDOR }))).status).toBe(401);
  });
});