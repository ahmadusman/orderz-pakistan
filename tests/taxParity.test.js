// Cross-surface TAX PARITY — the point of this file: the SERVER
// (computeOrderTotals, the authoritative pricing engine) and the CLIENT
// (taxAmountFor from src/lib/taxCalc.js, used by CustomerMenu, WebMenu,
// KioskView and the POS till) must produce the SAME number for the same
// order. If any surface ever taxes the undiscounted subtotal again, this
// fails. Run the failing-copy check by reverting either side temporarily.
import { describe, it, expect } from 'vitest';
import { computeOrderTotals } from '../base44/shared/orderPricing.ts';
import { taxAmountFor as serverTaxAmountFor } from '../base44/shared/taxCalc.ts';
import { taxAmountFor as clientTaxAmountFor } from '../src/lib/taxCalc';

const NOW = new Date('2026-10-21T19:00:00Z').getTime();
const VENDOR_ID = 'v1';

function serverTotals(subtotal, discount, rate) {
  return computeOrderTotals({
    profile: {
      vendor_id: VENDOR_ID,
      vendor_tax: { name: 'HST', percentage: rate },
      vendor_timezone: 'UTC',
      vendor_delivery_config: { type: 'none' },
      vendor_packaging_fee: 0,
      vendor_other_fees: [],
    },
    menuItems: [{ id: 'i1', vendor_id: VENDOR_ID, name: 'Combo', base_price: subtotal, is_available: true }],
    categories: [], schedules: [],
    coupons: discount > 0
      ? [{ vendor_id: VENDOR_ID, code: 'SAVE', is_active: true, discount_type: 'fixed', discount_value: discount }]
      : [],
    orderItems: [{ menu_item_id: 'i1', quantity: 1 }],
    deliveryType: 'pickup',
    nowMs: NOW,
    couponCode: discount > 0 ? 'SAVE' : '',
  });
}

describe('tax is calculated on the subtotal AFTER the discount — everywhere', () => {
  it('ACCEPTANCE: $40.00 subtotal, $5.00 coupon, 13% tax → base $35.00, tax $4.55, total $39.55', () => {
    const server = serverTotals(40, 5, 13);
    const client = clientTaxAmountFor(40, 5, 13);
    // Both surfaces produce the SAME number, and it is $4.55 — not $5.20
    // (the full-subtotal figure the server used to charge).
    expect(server.taxAmount).toBe(4.55);
    expect(client).toBe(4.55);
    expect(server.taxAmount).toBe(client); // the cross-surface assertion
    expect(server.total).toBe(39.55);      // 40 − 5 + 4.55
  });

  it('server engine and client mirror agree on a table of cases', () => {
    const cases = [
      [40, 5, 13],    // the acceptance case
      [100, 0, 13],   // no coupon — base untouched
      [12.5, 2.5, 5],
      [10, 10, 13],   // discount to zero → tax 0
      [10, 15, 13],   // discount > subtotal clamped → tax 0
      [33.33, 3.33, 14.975],
      [46.8, 0, 13],
      [24, 2.4, 13],  // the coupon-integration case from orderPricing tests
    ];
    for (const [sub, disc, rate] of cases) {
      expect(serverTaxAmountFor(sub, disc, rate)).toBe(clientTaxAmountFor(sub, disc, rate));
      expect(serverTotals(sub, disc, rate).taxAmount).toBe(clientTaxAmountFor(sub, disc, rate));
    }
  });

  it('the coupon is applied BEFORE tax (engine discount == the hand-computed discount)', () => {
    expect(serverTotals(40, 5, 13).discountAmount).toBe(5);
  });
});