// PHASE 2 — ONE LOYALTY WALLET PER CUSTOMER.
//
// A person is a platform user id OR a normalized phone. Two rows for the same
// person are the duplicate-row + double-welcome bug: the order path keyed on the
// raw phone string, the card path keyed on the user id. These tests drive the
// REAL handlers (getCustomerLoyaltyView, creditOrderPoints, the migration) so
// the guard is under test at the call site that used to create the duplicate,
// not just inside the helper.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import { mergeWallets, resolveWallet, normalizeWalletPhone } from '../base44/shared/loyaltyWallet.ts';
import { creditOrderPoints } from '../base44/shared/loyaltyEngine.ts';
import getCustomerLoyaltyView from '../base44/functions/getCustomerLoyaltyView/entry.ts';
import loyaltyWalletMigration from '../base44/functions/loyaltyWalletMigration/entry.ts';

const VENDOR = 'v_shop';
const PHONE = '+1 (555) 010-2030';
const NORM = normalizeWalletPhone(PHONE); // 15550102030
const OTHER_SPELLING = '+1 555 010 2030'; // same digits, different string
const CUSTOMER = {
  id: 'u_customer', role: 'user', full_name: 'Amina',
  email: 'amina@example.com', customer_phone: PHONE,
};

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, phone_normalized: NORM,
  total_points: 0, lifetime_points: 0, points_redeemed: 0,
  total_orders: 0, total_spent: 0,
  created_date: '2024-01-01T00:00:00.000Z',
  ...over,
});

const program = {
  id: 'lp1', vendor_id: VENDOR, is_active: true,
  points_per_currency: 1, welcome_bonus_points: 100, minimum_order_amount: 0,
};

const twoSpellings = () => [
  wallet({ id: 'w_early', total_points: 100, lifetime_points: 300, points_redeemed: 50, total_orders: 4, total_spent: 400 }),
  wallet({
    id: 'w_late', customer_phone: OTHER_SPELLING, phone_normalized: NORM,
    total_points: 40, lifetime_points: 60, points_redeemed: 10, total_orders: 2, total_spent: 80,
    created_date: '2024-02-01T00:00:00.000Z',
  }),
];

const history = () => [
  { id: 't1', vendor_id: VENDOR, customer_phone: PHONE, transaction_type: 'earned', points_change: 100, order_id: 'o1' },
  { id: 't2', vendor_id: VENDOR, customer_phone: OTHER_SPELLING, transaction_type: 'earned', points_change: 40, order_id: 'o2' },
];

const auditRows = (db) => (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === 'adjusted');

describe('mergeWallets — two rows for one person become one', () => {
  it('sums every balance, keeps the earliest row and retargets the whole history', async () => {
    const db = makeDb({ CustomerLoyalty: twoSpellings(), LoyaltyTransaction: history() });
    const client = makeClient(db);

    const res = await mergeWallets(client, db.tables.CustomerLoyalty, { reason: 'test merge' });

    expect(res.merged).toBe(1);
    const rows = db.tables.CustomerLoyalty;
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('w_early'); // earliest survives
    expect(rows[0].total_points).toBe(140); // 100 + 40
    expect(rows[0].lifetime_points).toBe(360);
    expect(rows[0].points_redeemed).toBe(60);
    expect(rows[0].total_orders).toBe(6);
    expect(rows[0].total_spent).toBe(480);

    // Both histories now hang off the surviving wallet's phone.
    const earned = db.tables.LoyaltyTransaction.filter((t) => t.transaction_type === 'earned');
    expect(earned.map((t) => t.customer_phone)).toEqual([PHONE, PHONE]);

    // …and the merge is on the ledger: what happened, and to which row.
    expect(auditRows(db)).toHaveLength(1);
    expect(auditRows(db)[0].description).toContain('Merged 1 duplicate');
    expect(auditRows(db)[0].description).toContain('w_early');
    expect(auditRows(db)[0].balance_after).toBe(140);
  });

  it('keeps the user id and member code of whichever row had them', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_early' }),
        wallet({
          id: 'w_late', customer_phone: OTHER_SPELLING, phone_normalized: NORM,
          customer_user_id: 'u_customer', member_code: '123456789012',
          welcome_bonus_granted: true, created_date: '2024-02-01T00:00:00.000Z',
        }),
      ],
    });

    await mergeWallets(makeClient(db), db.tables.CustomerLoyalty, {});

    const survivor = db.tables.CustomerLoyalty[0];
    expect(survivor.customer_user_id).toBe('u_customer');
    expect(survivor.member_code).toBe('123456789012');
    expect(survivor.welcome_bonus_granted).toBe(true);
  });

  it('two concurrent merges of the same pair sum each balance exactly once', async () => {
    // A card open and an order landing at the same moment both merge. Only the
    // caller that wins the per-duplicate claim may move that balance — remove
    // the claim and this double-counts 40 to 180.
    const db = makeDb({ CustomerLoyalty: twoSpellings(), LoyaltyTransaction: history() });
    const client = makeClient(db);
    const pair = db.tables.CustomerLoyalty.map((r) => ({ ...r }));

    await Promise.all([
      mergeWallets(client, [pair[0], pair[1]], {}),
      mergeWallets(client, [pair[0], pair[1]], {}),
    ]);

    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(140);
    expect(db.tables.CustomerLoyalty[0].lifetime_points).toBe(360);
  });

  it('resolveWallet returns ONE wallet, merging whatever it finds first', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_phone', total_points: 30 }),
        wallet({
          id: 'w_user', customer_phone: '5559998888', phone_normalized: '5559998888',
          customer_user_id: 'u_customer', total_points: 70,
          created_date: '2024-03-01T00:00:00.000Z',
        }),
      ],
    });

    const { wallet: found, merged } = await resolveWallet(makeClient(db), {
      vendor_id: VENDOR, phone: PHONE, user_id: 'u_customer', reason: 'test',
    });

    expect(merged).toBe(1);
    expect(found.total_points).toBe(100);
    expect(found.customer_user_id).toBe('u_customer');
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
  });
});

describe('getCustomerLoyaltyView — never creates a second row', () => {
  it('binds an existing phone-only wallet to the account instead of creating another', async () => {
    const db = makeDb({
      CustomerLoyalty: [wallet({ id: 'w_phone', total_points: 250 })],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const res = await getCustomerLoyaltyView(post({ vendor_id: VENDOR, customer_phone: PHONE }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].customer_user_id).toBe('u_customer');
    expect(body.customer.total_points).toBe(250);
    // No second welcome bonus: the wallet already existed.
    expect(db.tables.LoyaltyTransaction.filter((t) => t.transaction_type === 'bonus')).toHaveLength(0);
  });

  it('merges two rows for the signed-in customer the first time the card opens', async () => {
    const db = makeDb({
      CustomerLoyalty: [
        wallet({ id: 'w_phone', total_points: 30 }),
        wallet({
          id: 'w_user', customer_phone: OTHER_SPELLING, phone_normalized: NORM,
          customer_user_id: 'u_customer', total_points: 70,
          created_date: '2024-03-01T00:00:00.000Z',
        }),
      ],
      LoyaltyProgram: [program],
    });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    const res = await getCustomerLoyaltyView(post({ vendor_id: VENDOR, customer_phone: PHONE }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(body.customer.total_points).toBe(100);
    expect(body.customer.customer_user_id).toBe('u_customer');
  });

  it('creates exactly one wallet for a brand-new member', async () => {
    const db = makeDb({ LoyaltyProgram: [program] });
    globalThis.__testClient = makeClient(db, CUSTOMER);

    await getCustomerLoyaltyView(post({ vendor_id: VENDOR }));
    await getCustomerLoyaltyView(post({ vendor_id: VENDOR }));

    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].phone_normalized).toBe(NORM);
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(100); // one welcome bonus
  });
});

describe('creditOrderPoints — one wallet per person', () => {
  const orderRow = () => ({ id: 'ord-1', vendor_id: VENDOR, order_number: 'O1', loyalty_credited: false });

  it('credits the wallet found by normalized phone instead of creating a row', async () => {
    const db = makeDb({
      Order: [orderRow()],
      CustomerLoyalty: [wallet({ id: 'w_phone' })],
      LoyaltyProgram: [program],
    });

    const res = await creditOrderPoints(makeClient(db), {
      vendor_id: VENDOR, customer_phone: OTHER_SPELLING, customer_user_id: 'u_customer',
      customer_name: 'Amina', subtotal: 40, order_id: 'ord-1', order_number: 'O1',
    });

    expect(res.earned).toBe(40);
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].id).toBe('w_phone');
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(140); // 40 earned + one welcome bonus
    expect(db.tables.CustomerLoyalty[0].customer_user_id).toBe('u_customer');
    // The ledger follows the wallet's own phone, not the spelling on the order.
    expect(db.tables.LoyaltyTransaction.every((t) => t.customer_phone === PHONE)).toBe(true);
  });

  it('merges duplicates on the way in rather than crediting one of two rows', async () => {
    const db = makeDb({
      Order: [orderRow()],
      CustomerLoyalty: twoSpellings(),
      LoyaltyProgram: [program],
    });
    db.tables.CustomerLoyalty[0].welcome_bonus_granted = true;
    db.tables.CustomerLoyalty[1].welcome_bonus_granted = true;

    const res = await creditOrderPoints(makeClient(db), {
      vendor_id: VENDOR, customer_phone: PHONE, subtotal: 10, order_id: 'ord-1', order_number: 'O1',
    });

    expect(res.earned).toBe(10);
    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(150); // 140 merged + 10 earned
  });

  it('finds a wallet bound only by user id, whatever phone the order carries', async () => {
    const db = makeDb({
      Order: [orderRow()],
      CustomerLoyalty: [wallet({ id: 'w_user', customer_user_id: 'u_customer', welcome_bonus_granted: true })],
      LoyaltyProgram: [program],
    });

    await creditOrderPoints(makeClient(db), {
      vendor_id: VENDOR, customer_phone: '+1 416 555 0000', customer_user_id: 'u_customer',
      subtotal: 20, order_id: 'ord-1', order_number: 'O1',
    });

    expect(db.tables.CustomerLoyalty).toHaveLength(1);
    expect(db.tables.CustomerLoyalty[0].total_points).toBe(20);
  });
});

describe('loyaltyWalletMigration — dry run first', () => {
  const seed = () => makeDb({
    CustomerLoyalty: [
      wallet({ id: 'w1', total_points: 100 }),
      wallet({
        id: 'w2', customer_phone: OTHER_SPELLING, phone_normalized: NORM,
        total_points: 40, created_date: '2024-02-01T00:00:00.000Z',
      }),
      wallet({
        id: 'w3', customer_phone: '5558887777', phone_normalized: '5558887777',
        total_points: 5, created_date: '2024-02-01T00:00:00.000Z',
      }),
    ],
    LoyaltyTransaction: history(),
  });

  it('reports the duplicates without changing a single row', async () => {
    const db = seed();
    globalThis.__testClient = makeClient(db, { id: 'admin1', role: 'admin' });

    const res = await loyaltyWalletMigration(post({}));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.dry_run).toBe(true);
    expect(body.duplicates.groups).toBe(1); // w1 + w2 are one person; w3 is another
    expect(body.duplicates.extra_rows).toBe(1);
    expect(body.merged).toBeNull();
    expect(body.groups[0].points_after).toBe(140);

    expect(db.tables.CustomerLoyalty).toHaveLength(3);
    expect(db.tables.CustomerLoyalty.find((w) => w.id === 'w1').total_points).toBe(100);
    expect(auditRows(db)).toHaveLength(0);
  });

  it('merges every duplicate group when explicitly applied', async () => {
    const db = seed();
    globalThis.__testClient = makeClient(db, { id: 'admin1', role: 'admin' });

    const res = await loyaltyWalletMigration(post({ dry_run: false }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.merged.groups).toBe(1);
    expect(body.merged.wallets_removed).toBe(1);

    const ids = db.tables.CustomerLoyalty.map((w) => w.id).sort();
    expect(ids).toEqual(['w1', 'w3']);
    expect(db.tables.CustomerLoyalty.find((w) => w.id === 'w1').total_points).toBe(140);
    expect(auditRows(db)).toHaveLength(1);
  });

  it('refuses anyone who is not an admin', async () => {
    const db = seed();
    globalThis.__testClient = makeClient(db, { id: VENDOR, role: 'user' });

    const res = await loyaltyWalletMigration(post({ dry_run: false }));

    expect(res.status).toBe(403);
    expect(db.tables.CustomerLoyalty).toHaveLength(3);
  });
});