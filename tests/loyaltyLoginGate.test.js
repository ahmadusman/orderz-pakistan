// PHASE 2 — THE CARD AND THE REDEEM ARE LOGIN-GATED.
//
// Balance view and redemption require a signed-in customer. A phone number in
// the request body is never identity, so an anonymous caller gets no personal
// data and cannot spend points. These tests drive the REAL handlers
// (getCustomerLoyaltyView, redeemLoyaltyPoints) — the call sites a browser
// reaches — not a helper in isolation.
//
// Also pinned here:
//   - a signed-in customer sees only their OWN wallet (an account binding beats
//     a matching phone number);
//   - signing in merges a guest (phone-only) wallet into the account;
//   - member_code is minted once and stays stable across card opens.
import { describe, it, expect, afterEach } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { normalizeWalletPhone } from '../base44/shared/loyaltyWallet.ts';
import getCustomerLoyaltyView from '../base44/functions/getCustomerLoyaltyView/entry.ts';
import redeemLoyaltyPoints from '../base44/functions/redeemLoyaltyPoints/entry.ts';

const VENDOR = 'v_card';
const PHONE = '+1 (555) 010-2030';
const NORM = normalizeWalletPhone(PHONE);
const CUSTOMER = {
  id: 'u_me', role: 'user', full_name: 'Amina', email: 'amina@example.com', customer_phone: PHONE,
};

const program = {
  id: 'lp1', vendor_id: VENDOR, is_active: true, program_name: 'Amina Rewards',
  points_per_currency: 1, welcome_bonus_points: 100, minimum_order_amount: 0,
};
const reward = {
  id: 'rw1', vendor_id: VENDOR, reward_name: '$5 off',
  reward_type: 'discount_fixed', reward_value: 5, points_required: 40, is_active: true,
};

// The store the cart is priced against — apply recomputes the subtotal from
// these stored prices rather than trusting the client's figure.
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

const ITEMS = [{ menu_item_id: 'item-burger', name: 'Burger', quantity: 1 }];

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, phone_normalized: NORM,
  total_points: 0, lifetime_points: 0, points_redeemed: 0, total_orders: 0, total_spent: 0,
  created_date: '2024-01-01T00:00:00.000Z',
  ...over,
});

// A visitor with no session: the platform's me() rejects with a 401.
const anonymousClient = (db) => ({
  ...makeClient(db, null),
  auth: {
    me: async () => {
      const err = new Error('Not authenticated');
      err.status = 401;
      throw err;
    },
  },
});

const view = () => getCustomerLoyaltyView(post({ vendor_id: VENDOR }));

const redeem = (payload = {}) =>
  redeemLoyaltyPoints(post({
    vendor_id: VENDOR, reward_id: reward.id, items: ITEMS, idempotency_key: 'k1', ...payload,
  }));

const wallets = (db) => db.tables.CustomerLoyalty;
const ledgerRows = (db) => db.tables.LoyaltyTransaction || [];

afterEach(() => {
  delete globalThis.__testClient;
});

describe('getCustomerLoyaltyView — unauthenticated callers get no balance', () => {
  it('returns the public program but no customer, and mints nothing', async () => {
    const db = makeDb({
      CustomerLoyalty: [wallet({ id: 'w1', customer_user_id: 'u_me', total_points: 500 })],
      LoyaltyProgram: [program],
      LoyaltyReward: [reward],
    });
    globalThis.__testClient = anonymousClient(db);

    const body = await (await view()).json();

    expect(body.requires_login).toBe(true);
    expect(body.authenticated).toBe(false);
    expect(body.customer).toBeNull();
    expect(body.transactions).toEqual([]);
    expect(body.program).not.toBeNull(); // the offer itself is public
    // Nothing was bound, minted or credited for an anonymous caller.
    expect(wallets(db)[0].customer_user_id).toBe('u_me');
    expect(wallets(db)[0].member_code).toBeUndefined();
    expect(ledgerRows(db)).toHaveLength(0);
  });

  it('a phone number in the body is NOT a way in', async () => {
    const db = makeDb({
      CustomerLoyalty: [wallet({ id: 'w1', total_points: 500 })],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = anonymousClient(db);

    const body = await (
      await getCustomerLoyaltyView(post({ vendor_id: VENDOR, customer_phone: PHONE }))
    ).json();

    expect(body.customer).toBeNull();
    expect(body.transactions).toEqual([]);
    expect(wallets(db)[0].customer_user_id).toBeUndefined();
  });
});

describe('redeemLoyaltyPoints — a session is required', () => {
  it('an anonymous caller is refused and no points leave the wallet', async () => {
    const db = makeDb({
      CustomerLoyalty: [wallet({ id: 'w1', customer_user_id: 'u_me', total_points: 100 })],
      LoyaltyProgram: [program],
      LoyaltyReward: [reward],
    });
    globalThis.__testClient = anonymousClient(db);

    const res = await redeem();

    expect(res.status).toBe(401);
    expect(wallets(db)[0].total_points).toBe(100);
    expect(ledgerRows(db)).toHaveLength(0);
  });
});

describe('a signed-in customer sees only their own wallet', () => {
  it('another customer\u2019s wallet is never returned', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_mine', customer_user_id: 'u_me', total_points: 100 }),
        wallet({
          id: 'w_theirs', customer_user_id: 'u_other',
          customer_phone: '+1 555 999 8888', phone_normalized: '15559998888',
          total_points: 900, created_date: '2023-01-01T00:00:00.000Z',
        }),
      ],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const body = await (await view()).json();

    expect(body.customer.id).toBe('w_mine');
    expect(body.customer.total_points).toBe(100);
    expect(JSON.stringify(body)).not.toContain('w_theirs');
  });

  it('a wallet bound to ANOTHER account is not theirs, even with the same phone', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_theirs', customer_user_id: 'u_other', total_points: 900 }),
      ],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const body = await (await view()).json();

    expect(body.customer).toBeNull();
    expect(body.transactions).toEqual([]);
  });

  it('redeeming from another account\u2019s wallet is refused', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_theirs', customer_user_id: 'u_other', total_points: 900 }),
      ],
      LoyaltyProgram: [program],
      LoyaltyReward: [reward],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const res = await redeem();

    expect(res.status).toBe(403);
    expect(wallets(db)[0].total_points).toBe(900);
    expect(ledgerRows(db)).toHaveLength(0);
  });
});

describe('logging in merges a matching guest wallet', () => {
  it('folds the phone-only guest wallet into the account on the first card open', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        // Guest wallet: earned by ordering with a phone, never bound to an account.
        wallet({ id: 'w_guest', total_points: 30, lifetime_points: 30, total_orders: 1 }),
        // The account's own wallet, earned under a different phone spelling.
        wallet({
          id: 'w_acct', customer_user_id: 'u_me',
          customer_phone: '+1 555 999 8888', phone_normalized: '15559998888',
          total_points: 70, lifetime_points: 70, total_orders: 2,
          created_date: '2024-03-01T00:00:00.000Z',
        }),
      ],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const body = await (await view()).json();

    expect(wallets(db)).toHaveLength(1);
    expect(body.customer.id).toBe('w_guest'); // earliest row survives
    expect(body.customer.total_points).toBe(100); // 30 + 70
    expect(body.customer.total_orders).toBe(3);
    expect(body.customer.customer_user_id).toBe('u_me');
  });

  it('the merged guest points are then spendable by the signed-in customer', async () => {
    const db = makeDb({
      ...STORE,
      CustomerLoyalty: [wallet({ id: 'w_guest', total_points: 100 })],
      LoyaltyProgram: [program],
      LoyaltyReward: [reward],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const res = await redeem();
    const body = await res.json();

    expect(res.status).toBe(200);
    // Applying HOLDS the points: the balance is untouched and only what is
    // still spendable drops (100 − 40 held). The deduction happens at Place
    // Order — proved in loyaltyReservationLifecycle.test.js.
    expect(body.new_balance).toBe(100);
    expect(body.available_points).toBe(60);
    expect(body.reservation_id).toBeTruthy();
    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].total_points).toBe(100);
    expect(wallets(db)[0].reserved_points).toBe(40);
    expect(wallets(db)[0].customer_user_id).toBe('u_me'); // bound on the way in
  });
});

describe('member_code is minted once and stays put', () => {
  it('is a stable ~12-digit code across every card open', async () => {
    const db = makeDb({ LoyaltyProgram: [program] });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const first = await (await view()).json();
    const code = first.customer.member_code;
    expect(code).toMatch(/^\d{12}$/);

    const second = await (await view()).json();

    expect(second.customer.member_code).toBe(code);
    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].member_code).toBe(code);
  });

  it('survives a merge with a guest wallet', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_guest', total_points: 10 }),
        wallet({
          id: 'w_acct', customer_user_id: 'u_me', member_code: '987654321098',
          customer_phone: '+1 555 999 8888', phone_normalized: '15559998888',
          created_date: '2024-03-01T00:00:00.000Z',
        }),
      ],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const body = await (await view()).json();

    expect(wallets(db)).toHaveLength(1);
    expect(body.customer.member_code).toBe('987654321098');
  });
});