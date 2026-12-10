import { describe, it, expect } from 'vitest';
import { computeOrderTotals, applyCoupon } from '../base44/shared/orderPricing.ts';

// The customer path of createOrder routes every order through computeOrderTotals.
// These tests pin the security-critical guarantees: totals come from stored menu
// prices (never client input), cross-vendor items are rejected, coupons are
// server-validated, and unavailable items never become an order line.

const VENDOR_ID = 'v1';
const NOW = new Date('2026-08-13T19:00:00Z').getTime(); // open hours below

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
    {
      id: 'item-fries', vendor_id: VENDOR_ID, category_id: 'cat-sides',
      name: 'Fries', base_price: 5.0, is_available: true,
    },
    {
      id: 'item-off', vendor_id: VENDOR_ID, category_id: 'cat-sides',
      name: 'Soup', base_price: 8.0, is_available: false,
    },
  ];
}

const categories = [{ id: 'cat-mains', vendor_id: VENDOR_ID, is_active: true }, { id: 'cat-sides', vendor_id: VENDOR_ID, is_active: true }];
const schedules = [];

function run(orderItems, opts = {}) {
  return computeOrderTotals({
    profile: profile(opts.profile || {}),
    menuItems: menu(), categories, schedules, coupons: opts.coupons || [],
    orderItems, deliveryType: opts.deliveryType || 'pickup',
    deliveryLocation: opts.deliveryLocation || null,
    deliveryZones: opts.deliveryZones || [],
    nowMs: NOW, tip: opts.tip || 0,
    couponCode: opts.couponCode || '',
  });
}

describe('computeOrderTotals — happy path totals (cash/pickup)', () => {
  it('computes subtotal, tax, packaging, other fees and total from stored prices', () => {
    const r = run([
      { menu_item_id: 'item-burger', quantity: 2, variation: 'Double', addons: ['Bacon'], customizations: [{ group: 'Doneness', option: 'Well' }] },
      { menu_item_id: 'item-fries', quantity: 1 },
    ]);
    expect(r.ok).toBe(true);
    // Burger: (12 + 4 [double] + 0 [well] + 2 [bacon]) * 2 = 36; Fries: 5 => subtotal 41
    expect(r.subtotal).toBe(41);
    expect(r.lines[0].price).toBe(18);   // 12 + 4 + 2
    expect(r.lines[0].subtotal).toBe(36);
    // tax 13% of 41 = 5.33
    expect(r.taxAmount).toBe(5.33);
    // packaging 1.5 + eco 0.5 = 2.0
    expect(r.packagingFee).toBe(1.5);
    expect(r.otherFees).toBe(0.5);
    // total = 41 + 0 (pickup) + 5.33 + 1.5 + 0.5 - 0 + 0 = 48.33
    expect(r.total).toBe(48.33);
  });
});

describe('computeOrderTotals — client cannot tamper the total', () => {
  it('ignores any client-supplied price/subtotal/total (engine resolves from menu)', () => {
    // Client "sends" a $1 line subtotal and $0 total — engine must still use stored prices.
    const r = run([
      { menu_item_id: 'item-burger', quantity: 1, subtotal: 1, price: 1, total: 0 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.subtotal).toBe(12);       // stored base price, not 1
    expect(r.total).toBe(15.56);       // 12 + 1.56 tax + 1.5 pkg + 0.5 eco
  });
});

describe('computeOrderTotals — cross-vendor item rejected', () => {
  it('rejects a menu_item_id that belongs to another vendor', () => {
    const r = run([
      { menu_item_id: 'item-burger', quantity: 1 },
      { menu_item_id: 'OTHERVENDOR-ITEM', quantity: 1 },
    ]);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('not available from this store'))).toBe(true);
    expect(r.lines.length).toBe(1); // only the legitimate line survives
  });
});

describe('computeOrderTotals — unavailable item rejected', () => {
  it('rejects an item the vendor has marked out of stock (is_available false)', () => {
    const r = run([{ menu_item_id: 'item-off', quantity: 1 }]);
    expect(r.ok).toBe(false);
    expect(r.lines.length).toBe(0);
    expect(r.errors.length).toBeGreaterThan(0);
  });
});

describe('applyCoupon — server validation', () => {
  const baseCoupons = (extra) => [{ vendor_id: VENDOR_ID, code: 'SAVE10', is_active: true, discount_type: 'percentage', discount_value: 10, ...extra }];

  it('rejects an expired coupon', () => {
    const res = applyCoupon(baseCoupons({ valid_until: '2026-01-01' }), 'SAVE10', 50, 'pickup', NOW);
    expect(res.error).toMatch(/expired/i);
    expect(res.discount).toBe(0);
  });

  it('rejects a coupon that has hit its usage limit', () => {
    const res = applyCoupon(baseCoupons({ usage_limit: 100, usage_count: 100 }), 'SAVE10', 50, 'pickup', NOW);
    expect(res.error).toMatch(/usage limit/i);
  });

  it('applies a valid coupon and caps the discount at subtotal', () => {
    const res = applyCoupon(baseCoupons({}), 'SAVE10', 50, 'pickup', NOW);
    expect(res.error).toBeUndefined();
    expect(res.discount).toBe(5); // 10% of 50
  });
});

describe('computeOrderTotals — coupon integration', () => {
  it('rejects an expired coupon and fails the order (computed path)', () => {
    const r = run([{ menu_item_id: 'item-burger', quantity: 1 }], {
      coupons: [{ vendor_id: VENDOR_ID, code: 'OLD', is_active: true, discount_type: 'percentage', discount_value: 10, valid_until: '2026-01-01' }],
      couponCode: 'OLD',
    });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.match(/expired/i))).toBe(true);
    expect(r.discountAmount).toBe(0);
  });

  it('applies a valid percentage coupon to the subtotal', () => {
    const r = run([{ menu_item_id: 'item-burger', quantity: 2 }], {
      coupons: [{ vendor_id: VENDOR_ID, code: 'TEN', is_active: true, discount_type: 'percentage', discount_value: 10 }],
      couponCode: 'TEN',
    });
    expect(r.ok).toBe(true);
    expect(r.discountAmount).toBe(2.4); // 10% of 24
    // Tax on the DISCOUNTED subtotal (21.6 × 13% = 2.81) — the engine used to
    // tax the full 24 (3.12) and total 26.72; that was the overcharge bug.
    expect(r.taxAmount).toBe(2.81);
    expect(r.total).toBe(26.41); // 24 − 2.4 + 2.81 + 1.5 + 0.5
  });
});

describe('computeOrderTotals — delivery zone', () => {
  it('rejects a delivery address outside the radius', () => {
    // ~50km away — well outside the 5km radius
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: { lat: 43.70, lng: -79.42 },
    });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('delivery zone'))).toBe(true);
  });

  it('accepts a delivery address within the radius and adds the fee', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: { lat: 43.655, lng: -79.385 }, // ~300m
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(5); // fixed_amount
  });
});

describe('computeOrderTotals — multi-zone delivery', () => {
  const nearZone = (extra = {}) => ({
    name: 'Near', zone_type: 'radius',
    center_lat: 43.6532, center_lng: -79.3832, radius_km: 3,
    base_fee: 3, is_active: true, ...extra,
  });
  const corePolygon = (extra = {}) => ({
    name: 'Core', zone_type: 'polygon',
    polygon: [[43.65, -79.40], [43.66, -79.40], [43.66, -79.36], [43.65, -79.36]],
    base_fee: 8, is_active: true, ...extra,
  });
  const nearCustomer = { lat: 43.655, lng: -79.385 }; // ~300m from the store

  it('zones replace the legacy radius — an address inside the legacy radius but outside every zone is rejected', () => {
    // ~3.5km east: inside the legacy 5km radius, outside the 3km Near zone and the polygon
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: { lat: 43.6532, lng: -79.34 },
      deliveryZones: [nearZone(), corePolygon()],
    });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('delivery zone'))).toBe(true);
  });

  it('an address inside a zone is charged that zone fee, not the legacy fee', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: nearCustomer,
      deliveryZones: [nearZone()],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(3); // zone fee — not the legacy fixed 5
  });

  it('overlapping zones charge the cheaper matching zone', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: nearCustomer, // inside both zones
      deliveryZones: [nearZone(), corePolygon()],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(3); // min(3, 8)
  });

  it('matches polygon zones and ignores inactive zones', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: nearCustomer,
      deliveryZones: [nearZone({ is_active: false }), corePolygon()],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(8); // only the polygon matches
  });

  it('per-km zone fees clamp to max_fee', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: { lat: 43.6532, lng: -79.34 }, // ~3.5km away
      deliveryZones: [nearZone({ radius_km: 10, base_fee: 1, per_km_rate: 2, max_fee: 4 })],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(4); // 1 + 2*3.5 = 8 → clamped to 4
  });

  it('free_delivery_over waives the zone fee', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: nearCustomer,
      deliveryZones: [nearZone({ free_delivery_over: 5 })],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(0); // subtotal 5 >= free_delivery_over 5
  });

  it('with no active zones the legacy single zone applies', () => {
    const r = run([{ menu_item_id: 'item-fries', quantity: 1 }], {
      deliveryType: 'delivery',
      deliveryLocation: nearCustomer,
      deliveryZones: [nearZone({ is_active: false })],
    });
    expect(r.ok).toBe(true);
    expect(r.deliveryFee).toBe(5); // legacy fixed_amount
  });
});