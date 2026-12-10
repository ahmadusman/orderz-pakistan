// LOYALTY POINTS EXPIRY — points older than the vendor's window must go, and
// nothing else may move.
//
// Every test drives the REAL handler the nightly workflow calls, so the admin
// guard, the per-vendor window, the ledger walk and the guarded decrement are
// all under test — not a helper in isolation.
//
// POLICY UNDER TEST: FIFO. Points are spent and expire oldest-first, so what
// expires is the oldest credit still standing after every debit has taken its
// share, and the amount is re-derived from the ledger on every run.
import { describe, it, expect } from 'vitest';
import { makeDb, makeClient, post } from './support/fakeBase44.js';
import expireLoyaltyPoints from '../base44/functions/expireLoyaltyPoints/entry.ts';
import { fifoExpirablePoints } from '../base44/shared/loyaltyExpiry.ts';

const NOW = Date.parse('2026-11-18T12:00:00Z');
const DAY = 86400000;
const ago = (days) => new Date(NOW - days * DAY).toISOString();

const VENDOR = 'v_exp';
const PHONE = '5550100';
const ADMIN = { id: 'u_admin', role: 'admin', full_name: 'Admin' };
const VENDOR_USER = { id: VENDOR, role: 'user', full_name: 'Vendor' };

const wallet = (over = {}) => ({
  id: 'w1', vendor_id: VENDOR, customer_phone: PHONE, customer_name: 'A Customer',
  total_points: 0, reserved_points: 0, lifetime_points: 0, ...over,
});

const program = (over = {}) => ({
  id: 'p1', vendor_id: VENDOR, is_active: true, points_expiry_days: 30, ...over,
});

const tx = (id, type, change, created_date, over = {}) => ({
  id, vendor_id: VENDOR, customer_phone: PHONE,
  transaction_type: type, points_change: change, created_date, ...over,
});

let db;

function seed({ wallets = [], ledger = [], programs = [program()], user = ADMIN } = {}) {
  db = makeDb({ CustomerLoyalty: wallets, LoyaltyTransaction: ledger, LoyaltyProgram: programs });
  globalThis.__testClient = makeClient(db, user);
  return db;
}

const run = (body = {}) => expireLoyaltyPoints(post({ now_ms: NOW, ...body }));
const rowsOf = (type) => (db.tables.LoyaltyTransaction || []).filter((r) => r.transaction_type === type);
const walletRow = () => (db.tables.CustomerLoyalty || [])[0];

describe('loyalty points expiry — the window', () => {
  it('expires the points past the window and writes one expired row', async () => {
    // 60 points earned 60 days ago (past a 30-day window), 40 earned 5 days ago.
    seed({
      wallets: [wallet({ total_points: 100, lifetime_points: 100 })],
      ledger: [tx('t1', 'earned', 60, ago(60)), tx('t2', 'earned', 40, ago(5))],
    });

    const res = await run();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json).toMatchObject({ ok: true, programs: 1, wallets_scanned: 1, wallets_expired: 1, points_expired: 60 });
    expect(walletRow().total_points).toBe(40);

    const expired = rowsOf('expired');
    expect(expired).toHaveLength(1);
    expect(expired[0]).toMatchObject({ points_change: -60, balance_after: 40 });
    expect(expired[0].description).toContain('oldest points first');
  });

  it('leaves a wallet whose points are all inside the window alone', async () => {
    seed({
      wallets: [wallet({ total_points: 40 })],
      ledger: [tx('t1', 'earned', 40, ago(5))],
    });

    const json = await (await run()).json();

    expect(json.points_expired).toBe(0);
    expect(rowsOf('expired')).toHaveLength(0);
    expect(walletRow().total_points).toBe(40);
  });

  it('0 means never: a program that opts out expires nothing', async () => {
    seed({
      programs: [program({ points_expiry_days: 0 })],
      wallets: [wallet({ total_points: 100 })],
      ledger: [tx('t1', 'earned', 100, ago(4000))],
    });

    const json = await (await run()).json();

    expect(json).toMatchObject({ programs: 0, points_expired: 0 });
    expect(rowsOf('expired')).toHaveLength(0);
    expect(walletRow().total_points).toBe(100);
  });
});

describe('loyalty points expiry — idempotency', () => {
  it('re-running does not expire the same points twice', async () => {
    seed({
      wallets: [wallet({ total_points: 100 })],
      ledger: [tx('t1', 'earned', 60, ago(60)), tx('t2', 'earned', 40, ago(5))],
    });

    const first = await (await run()).json();
    expect(first.points_expired).toBe(60);

    const second = await (await run()).json();

    expect(second.points_expired).toBe(0);
    expect(rowsOf('expired')).toHaveLength(1);
    expect(walletRow().total_points).toBe(40);
  });
});

describe('loyalty points expiry — the balance floor', () => {
  it('never drives a balance below zero, even when the cache drifted low', async () => {
    // The ledger claims 100 aged points but the wallet only holds 20.
    seed({
      wallets: [wallet({ total_points: 20 })],
      ledger: [tx('t1', 'earned', 100, ago(90))],
    });

    const json = await (await run()).json();

    expect(json.points_expired).toBe(20);
    expect(walletRow().total_points).toBe(0);
    expect(rowsOf('expired')[0].points_change).toBe(-20);

    // Anything left over is not remembered as owed: the balance is simply 0.
    const again = await (await run()).json();
    expect(again.points_expired).toBe(0);
    expect(walletRow().total_points).toBe(0);
  });
});

describe('loyalty points expiry — FIFO', () => {
  it('spends the oldest points first, so only the un-spent old points expire', async () => {
    // 50 earned 60d ago, 20 of them spent 50d ago, 50 earned 10d ago.
    seed({
      wallets: [wallet({ total_points: 80, points_redeemed: 20 })],
      ledger: [
        tx('t1', 'earned', 50, ago(60)),
        tx('t2', 'redeemed', -20, ago(50)),
        tx('t3', 'earned', 50, ago(10)),
      ],
    });

    const json = await (await run()).json();

    expect(json.points_expired).toBe(30); // the 30 old points still standing
    expect(walletRow().total_points).toBe(50); // the recent 50 are untouched
    expect(rowsOf('expired')[0]).toMatchObject({ points_change: -30, balance_after: 50 });
  });

  it('counts only what survives every debit (unit)', () => {
    const cutoff = NOW - 30 * DAY;
    const rows = [
      tx('t1', 'earned', 50, ago(60)),
      tx('t2', 'redeemed', -50, ago(40)), // fully consumes the old credit
      tx('t3', 'earned', 50, ago(10)),
    ];
    expect(fifoExpirablePoints(rows, cutoff)).toBe(0);

    // The same rows with only part of the old credit spent: 30 old points remain.
    rows[1].points_change = -20;
    expect(fifoExpirablePoints(rows, cutoff)).toBe(30);
  });

  it('a row with no readable date never expires', () => {
    const cutoff = NOW - 30 * DAY;
    expect(fifoExpirablePoints([tx('t1', 'earned', 25, undefined)], cutoff)).toBe(0);
  });
});

describe('loyalty points expiry — access', () => {
  it('refuses a non-admin and expires nothing', async () => {
    seed({
      user: VENDOR_USER,
      wallets: [wallet({ total_points: 100 })],
      ledger: [tx('t1', 'earned', 100, ago(365))],
    });

    expect((await run()).status).toBe(403);
    expect(walletRow().total_points).toBe(100);
    expect(rowsOf('expired')).toHaveLength(0);
  });

  it('refuses an unauthenticated caller', async () => {
    seed({ user: null, wallets: [wallet({ total_points: 100 })] });
    expect((await run()).status).toBe(401);
  });
});