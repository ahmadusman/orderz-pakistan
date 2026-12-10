// POS EARNING — a sale rung up at the till (counter) or settled from Table
// Checks credits the customer's loyalty wallet exactly once.
//
// Every test drives the REAL managePOSTerminal handler — the call site the
// till actually hits — so the phone capture, the guarded claim and the
// idempotent engine (creditOrderPoints) are all under test, not a helper.
//
// Remove the creditOrderPoints call from create_pos_order or settle_check and
// the matching test fails; remove the client_order_id short-circuit and the
// replay test double-credits.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { makeDb, makeClient, post } from './support/fakeBase44.js';

// The handler file calls Deno.serve(...) at import time and exports nothing.
// Capture the handler so the tests invoke the REAL call site.
let managePOSTerminal;
globalThis.Deno = { serve: (h) => { managePOSTerminal = h; } };
beforeAll(async () => {
  await import('../base44/functions/managePOSTerminal/entry.ts');
});

const VENDOR = 'v_pos';
const PHONE = '5550009';
const TOKEN = 'TILL-TOKEN-1';

const PROGRAM = {
  id: 'lp-pos',
  vendor_id: VENDOR,
  is_active: true,
  points_per_currency: 1,
  minimum_order_amount: 0,
  welcome_bonus_points: 0,
  tier_system_enabled: false,
};

const vendor = {
  id: VENDOR,
  role: 'user',
  full_name: 'POS Vendor',
  subscription_package: 'all_in_one',
  vendor_tax: { percentage: 0 },
  vendor_currency: 'CAD',
};

const terminal = {
  id: 'term-1',
  vendor_id: VENDOR,
  terminal_token: TOKEN,
  is_activated: true,
  is_active: true,
};

const menuItem = {
  id: 'mi-1',
  vendor_id: VENDOR,
  name: 'Burger',
  base_price: 10,
  price: 10,
  is_available: true,
  is_active: true,
};

const openCheck = {
  id: 'ord-check-1',
  vendor_id: VENDOR,
  order_number: 'T042',
  customer_name: 'Table Party',
  items: [],
  subtotal: 40,
  tax_amount: 0,
  delivery_fee: 0,
  total_amount: 40,
  status: 'confirmed',
  payment_status: 'pending',
  amount_paid: 0,
  order_type: 'dine_in',
  table_id: 'tbl-1',
  table_number: 'T1',
};

let db;

function seed(extra = {}) {
  db = makeDb({
    LoyaltyProgram: [PROGRAM],
    User: [vendor],
    POSTerminal: [terminal],
    MenuItem: [menuItem],
    Order: extra.orders || [],
    CustomerLoyalty: extra.wallets || [],
    LoyaltyTransaction: [],
    PlatformSettings: [{ setting_key: 'main', feature_flags: { pos_system_enabled: true } }],
  });
  globalThis.__testClient = makeClient(db, null);
  return db;
}

const run = async (body) => {
  const res = await managePOSTerminal(post(body));
  return { status: res.status, json: await res.json() };
};

const ringUp = (over = {}) =>
  run({
    action: 'create_pos_order',
    terminal_token: TOKEN,
    order_data: {
      client_order_id: 'cart-1',
      items: [{ menu_item_id: 'mi-1', name: 'Burger', quantity: 2, price: 10, subtotal: 20 }],
      customer_name: 'Walk-in Customer',
      customer_phone: PHONE,
      payment_method: 'cash',
      order_type: 'counter',
      ...over,
    },
  });

const wallet = () => (db.tables.CustomerLoyalty || [])[0];
const earned = () =>
  (db.tables.LoyaltyTransaction || []).filter((t) => t.transaction_type === 'earned');

describe('create_pos_order — counter sale earns once', () => {
  it('credits the loyalty wallet for the phone keyed at the till', async () => {
    seed();

    const { json } = await ringUp();
    expect(json.success).toBe(true);

    expect(wallet()).toBeTruthy();
    expect(wallet().customer_phone.replace(/\D/g, '')).toBe(PHONE);
    expect(wallet().total_points).toBeGreaterThan(0);
    expect(earned()).toHaveLength(1);
    expect(earned()[0].order_id).toBe(json.order_id);
  });

  it('a replayed checkout with the same client_order_id does not credit twice', async () => {
    seed();

    const first = await ringUp();
    const second = await ringUp(); // till retry / offline queue replay

    expect(second.json.duplicate).toBe(true);
    expect(second.json.order_id).toBe(first.json.order_id);
    expect(earned()).toHaveLength(1);
    expect(db.tables.Order).toHaveLength(1);
  });

  it('a sale without a phone credits nobody', async () => {
    seed();

    await ringUp({ customer_phone: '' });

    expect(db.tables.CustomerLoyalty || []).toHaveLength(0);
    expect(earned()).toHaveLength(0);
  });
});

describe('settle_check — table check earns at payment', () => {
  it('credits the phone keyed at settlement, on the check subtotal', async () => {
    seed({ orders: [{ ...openCheck }] });

    const { json } = await run({
      action: 'settle_check',
      terminal_token: TOKEN,
      order_id: openCheck.id,
      payment_method: 'cash',
      customer_phone: PHONE,
    });
    expect(json.success).toBe(true);

    const paid = db.tables.Order.find((o) => o.id === openCheck.id);
    expect(paid.payment_status).toBe('paid');
    expect(paid.customer_phone).toBe(PHONE);

    expect(wallet()).toBeTruthy();
    expect(wallet().total_points).toBe(40); // 1 point per currency on the subtotal
    expect(earned()).toHaveLength(1);
    expect(earned()[0].order_id).toBe(openCheck.id);
  });

  it('a retried settle does not credit the check twice', async () => {
    seed({ orders: [{ ...openCheck }] });

    await run({
      action: 'settle_check',
      terminal_token: TOKEN,
      order_id: openCheck.id,
      payment_method: 'cash',
      customer_phone: PHONE,
    });
    // Second call is refused (the check is no longer open) — either way the
    // party earns once.
    await run({
      action: 'settle_check',
      terminal_token: TOKEN,
      order_id: openCheck.id,
      payment_method: 'cash',
      customer_phone: PHONE,
    });

    expect(earned()).toHaveLength(1);
    expect(wallet().total_points).toBe(40);
  });
});

describe('kiosk checkout carries the typed phone', () => {
  // The kiosk posts a public createOrder (which credits on customer_phone);
  // the guest types the number on the review panel. Guard the wiring so the
  // field can't be dropped from the payload again.
  it('KioskView sends the phone it collected on the review panel', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/KioskView.jsx'),
      'utf8'
    );
    expect(src).toMatch(/value=\{customerPhone\}/);
    expect(src).toMatch(/customerPhone,/); // passed into onPlaceOrder
    expect(src).toMatch(/customer_phone:\s*\(customerPhone \|\| ''\)\.trim\(\)/);
  });
});