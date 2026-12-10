// GUEST EARNING + AUTOMATIC ACCOUNT BINDING.
//
// A guest who orders with a phone number earns on that phone's wallet with no
// login. When the same person later orders signed in, the wallet they already
// earned on must become THEIRS — not a second wallet next to it. If their
// account already has a wallet and the order's phone maps to a different one,
// the two merge (prompt 1's resolver) so the person ends with one wallet.
//
// These drive the REAL engine (base44/shared/loyaltyEngine.ts) and the REAL
// resolver, so the guard is under test at the call site createOrder uses.
import { describe, it, expect } from 'vitest';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';
import { makeDb, makeClient } from './support/fakeBase44.js';

const VENDOR = 'v_shop';
const GUEST_PHONE = '+1 (555) 200-3000';
const GUEST_NORM = '15552003000';
const USER_PHONE = '+1 555 111 1111';
const AMINA = 'u_amina';
const OTHER_USER = 'u_other';

const program = (over = {}) => ({
  id: 'lp1', vendor_id: VENDOR, is_active: true,
  points_per_currency: 1, welcome_bonus_points: 0, minimum_order_amount: 0,
  tier_system_enabled: false,
  ...over,
});

const order = (id) => ({ id, vendor_id: VENDOR, order_number: id.toUpperCase(), items: [], total_amount: 50 });

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: GUEST_PHONE, phone_normalized: GUEST_NORM,
  total_points: 0, lifetime_points: 0, points_redeemed: 0, total_orders: 0, total_spent: 0,
  created_date: '2024-01-01T00:00:00.000Z',
  ...over,
});

const wallets = (db) => db.tables.CustomerLoyalty || [];
const ledger = (db, type) => (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === type);

const credit = (client, orderId, extra = {}) => creditOrderPoints(client, {
  vendor_id: VENDOR,
  customer_phone: GUEST_PHONE,
  subtotal: 50,
  order_id: orderId,
  order_number: orderId.toUpperCase(),
  ...extra,
});

describe('guest earning — no login, no account field', () => {
  it('credits the phone wallet the order carried', async () => {
    const db = makeDb({
      LoyaltyProgram: [program()], Order: [order('o1')],
      CustomerLoyalty: [], LoyaltyTransaction: [],
    });

    const res = await credit(makeClient(db), 'o1');

    expect(res.earned).toBe(50);
    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].customer_phone).toBe(GUEST_PHONE);
    expect(wallets(db)[0].phone_normalized).toBe(GUEST_NORM);
    expect(wallets(db)[0].customer_user_id).toBeFalsy(); // still a guest wallet
    expect(wallets(db)[0].total_points).toBe(50);
    expect(ledger(db, 'earned')).toHaveLength(1);
    expect(ledger(db, 'earned')[0].customer_phone).toBe(GUEST_PHONE);
  });
});

describe('automatic account binding', () => {
  it('binds the phone wallet the guest already earned on, instead of forking a new one', async () => {
    const db = makeDb({
      LoyaltyProgram: [program()],
      Order: [order('o1'), order('o2')],
      CustomerLoyalty: [], // the guest wallet is created by the first order
      LoyaltyTransaction: [],
    });
    const client = makeClient(db);

    await credit(client, 'o1'); // guest order
    const guestWalletId = wallets(db)[0].id;
    const bound = await credit(client, 'o2', { customer_user_id: AMINA }); // same person, now signed in

    expect(bound.earned).toBe(50);
    expect(wallets(db)).toHaveLength(1); // one wallet, not two
    expect(wallets(db)[0].id).toBe(guestWalletId); // the guest wallet itself, bound
    expect(wallets(db)[0].customer_user_id).toBe(AMINA); // phone wallet is theirs now
    expect(wallets(db)[0].total_points).toBe(100);
    expect(wallets(db)[0].total_orders).toBe(2);
    expect(ledger(db, 'earned')).toHaveLength(2); // one history, no fork
  });

  it('binds even when the order earns nothing', async () => {
    // Below the vendor's earning minimum: no points, but the wallet must still
    // become the account's — otherwise a small order silently loses the link.
    const db = makeDb({
      LoyaltyProgram: [program({ minimum_order_amount: 100 })],
      Order: [order('o1')],
      CustomerLoyalty: [wallet({ total_points: 70, lifetime_points: 70, total_orders: 1 })],
      LoyaltyTransaction: [],
    });

    const res = await credit(makeClient(db), 'o1', { customer_user_id: AMINA });

    expect(res).toBeNull();
    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].customer_user_id).toBe(AMINA); // bound
    expect(wallets(db)[0].total_points).toBe(70); // but nothing earned
    expect(ledger(db, 'earned')).toHaveLength(0);
    expect(db.tables.Order[0].loyalty_credited).toBeFalsy(); // claim released
  });

  it('never takes over a wallet already bound to another account', async () => {
    const db = makeDb({
      LoyaltyProgram: [program()], Order: [order('o1')],
      CustomerLoyalty: [wallet({ customer_user_id: OTHER_USER, total_points: 10, total_orders: 1 })],
      LoyaltyTransaction: [],
    });

    await credit(makeClient(db), 'o1', { customer_user_id: AMINA });

    expect(wallets(db)).toHaveLength(1);
    expect(wallets(db)[0].customer_user_id).toBe(OTHER_USER);
  });
});

describe('collision — account wallet + a different phone wallet', () => {
  it('merges them into one wallet instead of forking', async () => {
    const db = makeDb({
      LoyaltyProgram: [program()],
      Order: [order('o1')],
      CustomerLoyalty: [
        // the guest wallet for the phone this order is placed under (earliest)
        wallet({
          id: 'w_guest', total_points: 30, lifetime_points: 30, total_orders: 2,
          created_date: '2024-01-01T00:00:00.000Z',
        }),
        // the wallet the signed-in account already had, under its own phone
        wallet({
          id: 'w_account', customer_phone: USER_PHONE, phone_normalized: '15551111111',
          customer_user_id: AMINA, total_points: 20, lifetime_points: 20, total_orders: 1,
          created_date: '2024-03-01T00:00:00.000Z',
        }),
      ],
      LoyaltyTransaction: [
        { id: 't1', vendor_id: VENDOR, customer_phone: GUEST_PHONE, transaction_type: 'earned', points_change: 30, order_id: 'x1' },
        { id: 't2', vendor_id: VENDOR, customer_phone: USER_PHONE, transaction_type: 'earned', points_change: 20, order_id: 'x2' },
      ],
    });

    const res = await credit(makeClient(db), 'o1', { customer_user_id: AMINA });

    expect(res.earned).toBe(50);
    expect(wallets(db)).toHaveLength(1); // merged, not forked
    expect(wallets(db)[0].id).toBe('w_guest'); // earliest row survives
    expect(wallets(db)[0].customer_user_id).toBe(AMINA); // and belongs to the account
    expect(wallets(db)[0].total_points).toBe(100); // 30 + 20 + this order
    expect(wallets(db)[0].total_orders).toBe(4); // 2 + 1 + this order

    // The whole history sits under the surviving wallet's phone — one history.
    const keptPhone = wallets(db)[0].customer_phone;
    const earnedPhones = new Set(ledger(db, 'earned').map((t) => t.customer_phone));
    expect([...earnedPhones]).toEqual([keptPhone]);
    expect(ledger(db, 'adjusted')).toHaveLength(1); // the merge is audited
  });
});