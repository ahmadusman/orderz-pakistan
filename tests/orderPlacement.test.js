import { describe, it, expect } from 'vitest';
import { computeOrderTotals } from '../base44/shared/orderPricing.ts';

// End-to-end placement regression for the customer ordering surfaces.
//
// createOrder's non-trusted (customer) path routes every order through
// computeOrderTotals — the server-side source of truth that recomputes totals
// from stored menu prices and rejects unorderable / out-of-zone items. These
// tests exercise that pipeline with the EXACT payload shape each customer
// surface builds (CustomerMenu pickup, WebMenu delivery, KioskView customized
// line, WaiterInterface dine-in) so a regression in any surface's payload
// shape is caught here, not only in the 294+ unit tests.
//
// createOrder additionally enforces, server-side and before any DB write:
//   - vendor_id / items / customer_name presence -> 400
//   - a per-IP + per-vendor rate limit -> 429
//   - payment_status forced to 'pending' for every non-trusted caller (a guest
//     can never mint a "paid" order; it flips to 'paid' only via the
//     server-side confirmOrderPayment / PayPal capture verification)
// Those guards live in the function entry and are verified by its structure
// rather than duplicated here (the entry imports the platform SDK via its
// `npm:` specifier, which does not resolve under vitest).

const VENDOR_ID = 'v-placement';
// Thursday 19:00 UTC = 15:00 America/Toronto (EDT). Store open 08:00-23:00.
const NOW = new Date('2026-08-13T19:00:00Z').getTime();

function profile(overrides = {}) {
  return {
    vendor_id: VENDOR_ID,
    vendor_location: { lat: 43.6532, lng: -79.3832 },
    vendor_currency: 'CAD',
    vendor_timezone: 'America/Toronto',
    vendor_tax: { name: 'HST', percentage: 13 },
    vendor_packaging_fee: 1.5,
    vendor_other_fees: [{ name: 'Eco', amount: 0.5 }],
    vendor_delivery_config: { type: 'fixed', fixed_amount: 5 },
    vendor_delivery_radius: 5,
    vendor_operating_hours: { thursday: { open: '08:00', close: '23:00' } },
    ...overrides,
  };
}

function menu() {
  return [
    {
      id: 'item-burger', vendor_id: VENDOR_ID, category_id: 'cat-mains',
      name: 'Burger', base_price: 12.0, is_available: true,
      size_variations: [{ name: 'Double', price_adjustment: 4 }],
      addons: [{ name: 'Bacon', price: 2 }],
      customization_groups: [{ name: 'Doneness', options: [{ name: 'Well', price_adjustment: 0 }] }],
    },
    { id: 'item-fries', vendor_id: VENDOR_ID, category_id: 'cat-sides', name: 'Fries', base_price: 5.0, is_available: true },
    { id: 'item-soup', vendor_id: VENDOR_ID, category_id: 'cat-sides', name: 'Soup', base_price: 8.0, is_available: false },
  ];
}

const categories = [
  { id: 'cat-mains', vendor_id: VENDOR_ID, is_active: true },
  { id: 'cat-sides', vendor_id: VENDOR_ID, is_active: true },
];
const schedules = [];
const coupons = [];

function run(orderItems, opts = {}) {
  return computeOrderTotals({
    profile: profile(opts.profile || {}),
    menuItems: menu(), categories, schedules, coupons,
    orderItems,
    deliveryType: opts.deliveryType || 'pickup',
    deliveryLocation: opts.deliveryLocation || null,
    nowMs: NOW, tip: 0, couponCode: '',
  });
}

describe('placement — CustomerMenu pickup', () => {
  it('accepts a choices-only payload and returns server-computed totals', () => {
    // Mirrors CustomerMenu.buildOrderPayload: menu_item_id + variation/option/addon NAMES.
    const r = run([
      { menu_item_id: 'item-burger', name: 'Burger', quantity: 2, variation: 'Double', addons: ['Bacon'], customizations: [{ group: 'Doneness', option: 'Well' }] },
      { menu_item_id: 'item-fries', name: 'Fries', quantity: 1 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.subtotal).toBe(41);            // (12 + 4 + 2) * 2 + 5
    expect(r.lines[0].price).toBe(18);      // 12 + 4 + 2
    expect(r.lines[0].subtotal).toBe(36);
    expect(r.taxAmount).toBe(5.33);         // 13% of 41
    expect(r.total).toBe(48.33);            // 41 + 5.33 + 1.5 + 0.5
  });
});

describe('placement — WebMenu delivery (in-zone)', () => {
  it('adds the delivery fee and computes the total from stored prices', () => {
    const r = run(
      [{ menu_item_id: 'item-fries', name: 'Fries', quantity: 1 }],
      { deliveryType: 'delivery', deliveryLocation: { lat: 43.655, lng: -79.385 } } // ~300m
    );
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(5);         // fixed_amount
    expect(r.subtotal).toBe(5);
    expect(r.taxAmount).toBe(0.65);         // 13% of 5
    expect(r.total).toBe(12.65);           // 5 + 5 + 0.65 + 1.5 + 0.5
  });
});

describe('placement — KioskView customized line', () => {
  it('resolves a variation + customization by name and prices from the menu', () => {
    const r = run([
      { menu_item_id: 'item-burger', name: 'Burger', quantity: 1, variation: 'Double', customizations: [{ group: 'Doneness', option: 'Well' }] },
    ]);
    expect(r.ok).toBe(true);
    expect(r.lines[0].price).toBe(16);      // 12 + 4 + 0
    expect(r.subtotal).toBe(16);
    expect(r.total).toBe(20.08);            // 16 + 2.08 + 1.5 + 0.5
  });
});

describe('placement — WaiterInterface dine-in', () => {
  it('computes a multi-item dine-in order with no delivery fee', () => {
    const r = run([
      { menu_item_id: 'item-burger', name: 'Burger', quantity: 1 },
      { menu_item_id: 'item-fries', name: 'Fries', quantity: 1 },
    ], { deliveryType: 'dine_in' });
    expect(r.ok).toBe(true);
    expect(r.subtotal).toBe(17);
    expect(r.deliveryFee).toBe(0);
    expect(r.taxAmount).toBe(2.21);        // 13% of 17
    expect(r.total).toBe(21.21);           // 17 + 2.21 + 1.5 + 0.5
  });
});

describe('placement — negative paths', () => {
  it('rejects a delivery address outside the radius', () => {
    const r = run(
      [{ menu_item_id: 'item-fries', name: 'Fries', quantity: 1 }],
      { deliveryType: 'delivery', deliveryLocation: { lat: 43.70, lng: -79.42 } } // ~50km
    );
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('delivery zone'))).toBe(true);
  });

  it('rejects an item the vendor marked out of stock', () => {
    const r = run([{ menu_item_id: 'item-soup', name: 'Soup', quantity: 1 }]);
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeGreaterThan(0);
  });

  it('ignores any client-supplied line price (engine uses stored prices)', () => {
    const r = run([
      { menu_item_id: 'item-burger', name: 'Burger', quantity: 1, subtotal: 1, price: 1 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.subtotal).toBe(12);           // stored base price, not 1
  });
});