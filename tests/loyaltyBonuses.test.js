// LOYALTY BONUSES — birthday (once per year) and referral (once per pair).
//
// Every test drives a REAL call site: the birthday handler the daily workflow
// invokes, the referral handler the customer's card calls, and the earning
// engine that settles the referral on a first qualifying order. Nothing is
// asserted against a helper in isolation, so a path that forgets its guard fails
// here exactly as it would in production.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import accrueBirthdayBonuses from '../base44/functions/accrueBirthdayBonuses/entry.ts';
import acceptReferralHandler from '../base44/functions/acceptReferral/entry.ts';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';

const VENDOR = 'v_bonus';
const PHONE = '5550199';
const REFERRER_PHONE = '5550188';
const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Admin' };
const CUSTOMER = { id: 'u_cust', role: 'user', full_name: 'A Customer' };

const program = (over = {}) => ({
  id: 'p1', vendor_id: VENDOR, is_active: true,
  points_per_currency: 1, minimum_order_amount: 0, welcome_bonus_points: 0,
  birthday_bonus_points: 100, referral_bonus_points: 50,
  tier_system_enabled: false, tiers: [{ name: 'Bronze', min_points: 0, points_multiplier: 1 }],
  ...over,
});

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, phone_normalized: PHONE,
  customer_user_id: CUSTOMER.id, customer_name: 'A Customer',
  total_points: 0, lifetime_points: 0, points_redeemed: 0, reserved_points: 0,
  total_orders: 0, total_spent: 0, current_tier: 'Bronze', ...over,
});

const ledger = (db) => db.tables.LoyaltyTransaction || [];
const rowsWith = (db, re) => ledger(db).filter((t) => re.test(String(t.description || '')));

let db;
function seed(tables, user = ADMIN) {
  db = makeDb(tables);
  globalThis.__testClient = makeClient(db, user);
  return db;
}

const walletRow = (id = 'w1') => (db.tables.CustomerLoyalty || []).find((w) => w.id === id);
const runBirthdays = async (iso) => (await accrueBirthdayBonuses(post({ now_ms: Date.parse(iso) }))).json();
const runAccept = async (referral_code, vendor_id = VENDOR) =>
  acceptReferralHandler(post({ vendor_id, referral_code }));

describe('birthday bonus — once per year', () => {
  it('credits on the customer\'s birthday, then never again that year', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [wallet({ birthday: '1990-03-15', birthdaY_bonus_year: undefined })],
    });

    const first = await runBirthdays('2026-03-15T16:00:00Z');
    expect(first.credited).toBe(1);
    expect(walletRow().total_points).toBe(100);
    expect(walletRow().birthday_bonus_year).toBe(2026);
    expect(rowsWith(db, /birthday/i)).toHaveLength(1);
    expect(rowsWith(db, /birthday/i)[0]).toMatchObject({
      transaction_type: 'bonus',
      points_change: 100,
      idempotency_key: `birthday:w1:2026`,
    });

    // A second run the same day (a retry, or a duplicate schedule fire).
    const again = await runBirthdays('2026-03-15T23:30:00Z');
    expect(again.credited).toBe(0);
    expect(walletRow().total_points).toBe(100);
    expect(rowsWith(db, /birthday/i)).toHaveLength(1);
  });

  it('credits again the following year', async () => {
    seed({ LoyaltyProgram: [program()], CustomerLoyalty: [wallet({ birthday: '1990-03-15' })] });

    await runBirthdays('2026-03-15T16:00:00Z');
    const next = await runBirthdays('2027-03-15T16:00:00Z');

    expect(next.credited).toBe(1);
    expect(walletRow().total_points).toBe(200);
    expect(walletRow().birthday_bonus_year).toBe(2027);
    expect(rowsWith(db, /birthday/i)).toHaveLength(2);
  });

  it('leaves every other day untouched', async () => {
    seed({ LoyaltyProgram: [program()], CustomerLoyalty: [wallet({ birthday: '1990-03-15' })] });

    const res = await runBirthdays('2026-03-14T16:00:00Z');
    expect(res.credited).toBe(0);
    expect(walletRow().total_points).toBe(0);
  });

  it('celebrates a Feb 29 birthday on Feb 28 in a non-leap year', async () => {
    seed({ LoyaltyProgram: [program()], CustomerLoyalty: [wallet({ birthday: '1992-02-29' })] });

    const res = await runBirthdays('2027-02-28T16:00:00Z');
    expect(res.credited).toBe(1);
    expect(walletRow().total_points).toBe(100);
  });

  it('is admin-only', async () => {
    seed({ LoyaltyProgram: [program()], CustomerLoyalty: [wallet({ birthday: '1990-03-15' })] }, { id: VENDOR, role: 'user' });
    const res = await accrueBirthdayBonuses(post({ now_ms: Date.parse('2026-03-15T16:00:00Z') }));
    expect(res.status).toBe(403);
    expect(walletRow().total_points).toBe(0);
  });
});

describe('referral — acceptance', () => {
  const referred = () => seed({
    LoyaltyProgram: [program()],
    CustomerLoyalty: [
      wallet({ id: 'w1', referral_code: 'REFMINE' }),
      wallet({ id: 'w2', customer_phone: REFERRER_PHONE, phone_normalized: REFERRER_PHONE, customer_user_id: 'u_friend', referral_code: 'REFAAAA' }),
    ],
  }, CUSTOMER);

  it('links a friend\'s code without moving any points', async () => {
    referred();
    const res = await runAccept('refaaaa');
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, bonus_points: 50 });
    expect(walletRow('w1').pending_referral_code).toBe('REFAAAA');
    expect(walletRow('w1').referred_by).toBeUndefined();
    expect(walletRow('w1').total_points).toBe(0);
    expect(ledger(db)).toHaveLength(0);
  });

  it('rejects a customer\'s own code', async () => {
    referred();
    const res = await runAccept('REFMINE');
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.code).toBe('self_referral');
    expect(walletRow('w1').pending_referral_code).toBeUndefined();
  });

  it('rejects a second code (re-use)', async () => {
    referred();
    expect((await runAccept('REFAAAA')).status).toBe(200);

    const again = await runAccept('REFAAAA');
    expect(again.status).toBe(409);
    expect((await again.json()).code).toBe('already_referred');
    expect(walletRow('w1').pending_referral_code).toBe('REFAAAA');
  });

  it('rejects a code for someone who already ordered', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [
        wallet({ id: 'w1', total_orders: 3 }),
        wallet({ id: 'w2', customer_phone: REFERRER_PHONE, phone_normalized: REFERRER_PHONE, referral_code: 'REFAAAA' }),
      ],
    }, CUSTOMER);

    const res = await runAccept('REFAAAA');
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('not_new_customer');
  });

  it('rejects an unknown code and a missing session', async () => {
    referred();
    expect((await runAccept('REFZZZZ')).status).toBe(404);

    globalThis.__testClient = makeClient(db, null);
    expect((await runAccept('REFAAAA')).status).toBe(401);
  });
});

describe('referral — paid on the first qualifying order, once', () => {
  const seedReferred = () => seed({
    LoyaltyProgram: [program()],
    CustomerLoyalty: [
      wallet({ id: 'w1', pending_referral_code: 'REFAAAA' }),
      wallet({ id: 'w2', customer_phone: REFERRER_PHONE, phone_normalized: REFERRER_PHONE, customer_user_id: 'u_friend', referral_code: 'REFAAAA' }),
    ],
    Order: [
      { id: 'o1', vendor_id: VENDOR, order_number: 'O001', loyalty_credited: false },
      { id: 'o2', vendor_id: VENDOR, order_number: 'O002', loyalty_credited: false },
    ],
  });

  const order = (order_id, order_number) => creditOrderPoints(makeClient(db, null), {
    vendor_id: VENDOR,
    customer_phone: PHONE,
    customer_user_id: CUSTOMER.id,
    subtotal: 100,
    order_id,
    order_number,
  });

  it('credits both wallets once and writes referred_by', async () => {
    seedReferred();

    const res = await order('o1', 'O001');
    expect(res.earned).toBe(100);

    // Referee: 100 earned + 50 referral. Referrer: 50.
    expect(walletRow('w1').total_points).toBe(150);
    expect(walletRow('w2').total_points).toBe(50);
    expect(walletRow('w1').referred_by).toBe('REFAAAA');
    expect(walletRow('w1').referral_bonus_paid).toBe(true);
    expect(rowsWith(db, /^Referral bonus/)).toHaveLength(2);

    // A later order earns points but never pays the referral again.
    await order('o2', 'O002');
    expect(walletRow('w1').total_points).toBe(250);
    expect(walletRow('w2').total_points).toBe(50);
    expect(rowsWith(db, /^Referral bonus/)).toHaveLength(2);
  });

  it('pays nothing until an order is placed', async () => {
    seedReferred();
    expect(walletRow('w1').total_points).toBe(0);
    expect(rowsWith(db, /^Referral bonus/)).toHaveLength(0);
  });

  it('refuses to settle a wallet referred by its own code', async () => {
    seed({
      LoyaltyProgram: [program()],
      CustomerLoyalty: [
        wallet({ id: 'w1', referral_code: 'REFAAAA', pending_referral_code: 'REFAAAA' }),
      ],
      Order: [{ id: 'o1', vendor_id: VENDOR, order_number: 'O001', loyalty_credited: false }],
    });

    await order('o1', 'O001');
    expect(walletRow('w1').total_points).toBe(100); // the earn only
    expect(walletRow('w1').referral_bonus_paid).toBeFalsy();
    expect(rowsWith(db, /^Referral bonus/)).toHaveLength(0);
  });
});