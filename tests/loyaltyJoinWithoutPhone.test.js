// A SIGNED-IN CUSTOMER WITH NO PHONE ON FILE MUST STILL GET A CARD.
//
// The card is keyed to a phone number, so an account with none landed on an
// empty page. The join form now sends the number as ?phone= → customer_phone,
// and getCustomerLoyaltyView creates (or adopts) the wallet with it, bound to
// the account. Drives the REAL handler — the call site the page reaches.
//
// Pinned here:
//   - the join creates ONE wallet, bound to the caller, with the welcome bonus;
//   - a later visit with no number still finds it (the binding, not the number);
//   - a guest wallet under that number is adopted, not forked;
//   - a number another account owns is never handed over, and never forked.
import { describe, it, expect, afterEach } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { normalizeWalletPhone } from '../base44/shared/loyaltyWallet.ts';
import getCustomerLoyaltyView from '../base44/functions/getCustomerLoyaltyView/entry.ts';

const VENDOR = 'v_join';
const PHONE = '+1 (555) 777-1212';
const NORM = normalizeWalletPhone(PHONE);
const NO_PHONE = { id: 'u_nophone', role: 'user', full_name: 'Sam', email: 'sam@example.com' };

const program = {
  id: 'lp1', vendor_id: VENDOR, is_active: true, program_name: 'Sam Rewards',
  points_per_currency: 1, welcome_bonus_points: 100, minimum_order_amount: 0,
};

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, phone_normalized: NORM,
  total_points: 0, lifetime_points: 0, points_redeemed: 0, total_orders: 0, total_spent: 0,
  created_date: '2024-01-01T00:00:00.000Z',
  ...over,
});

const view = (payload = {}) => getCustomerLoyaltyView(post({ vendor_id: VENDOR, ...payload }));

const wallets = (db) => db.tables.CustomerLoyalty || [];
const bonuses = (db) =>
  (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === 'bonus');

afterEach(() => {
  delete globalThis.__testClient;
});

describe('joining from the card with a typed number', () => {
  it('creates the wallet for the signed-in customer, bound to their account', async () => {
    const db = makeDb({ LoyaltyProgram: [program], CustomerLoyalty: [], LoyaltyTransaction: [] });
    globalThis.__testClient = makeClient(db, NO_PHONE);

    const body = await (await view({ customer_phone: PHONE })).json();

    expect(body.customer).not.toBeNull();
    expect(body.customer.customer_phone).toBe(PHONE);
    expect(body.customer.customer_user_id).toBe(NO_PHONE.id); // locked to this account
    expect(body.customer.total_points).toBe(100); // welcome bonus
    expect(body.customer.member_code).toMatch(/^\d{12}$/); // card is scannable

    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].phone_normalized).toBe(NORM);
    expect(wallets(db)[0].customer_user_id).toBe(NO_PHONE.id);
    expect(bonuses(db)).toHaveLength(1);
  });

  it('finds that wallet on a later visit, with no number in the request', async () => {
    const db = makeDb({ LoyaltyProgram: [program], CustomerLoyalty: [], LoyaltyTransaction: [] });
    globalThis.__testClient = makeClient(db, NO_PHONE);

    await view({ customer_phone: PHONE });
    const code = wallets(db)[0].member_code;

    const again = await (await view()).json();

    expect(again.customer).not.toBeNull();
    expect(again.customer.customer_user_id).toBe(NO_PHONE.id);
    expect(again.customer.member_code).toBe(code);
    expect(wallets(db)).toHaveLength(1); // no second wallet
    expect(bonuses(db)).toHaveLength(1); // and no second bonus
  });

  it('adopts the guest wallet already earned under that number instead of forking', async () => {
    const db = makeDb({
      LoyaltyProgram: [program],
      CustomerLoyalty: [
        wallet({ id: 'w_guest', customer_user_id: null, total_points: 40, lifetime_points: 40, total_orders: 1 }),
      ],
      LoyaltyTransaction: [],
    });
    globalThis.__testClient = makeClient(db, NO_PHONE);

    const body = await (await view({ customer_phone: PHONE })).json();

    expect(body.customer.id).toBe('w_guest'); // the guest wallet itself
    expect(body.customer.customer_user_id).toBe(NO_PHONE.id); // now theirs
    expect(body.customer.total_points).toBe(40); // no duplicate bonus on top
    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].customer_user_id).toBe(NO_PHONE.id);
    expect(bonuses(db)).toHaveLength(0);
  });

  it('never hands over — or forks — a wallet another account owns', async () => {
    const db = makeDb({
      LoyaltyProgram: [program],
      CustomerLoyalty: [
        wallet({ id: 'w_theirs', customer_user_id: 'u_other', total_points: 900 }),
      ],
      LoyaltyTransaction: [],
    });
    globalThis.__testClient = makeClient(db, NO_PHONE);

    const body = await (await view({ customer_phone: PHONE })).json();

    expect(body.customer).toBeNull();
    expect(body.wallet_claimed_by_other).toBe(true);
    expect(body.transactions).toEqual([]);
    expect(wallets(db)).toHaveLength(1); // nothing created
    expect(wallets(db)[0].customer_user_id).toBe('u_other'); // and nothing taken
    expect(wallets(db)[0].total_points).toBe(900);
  });
});