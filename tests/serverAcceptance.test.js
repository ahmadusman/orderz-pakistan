import { describe, it, expect } from 'vitest';

// The three acceptance cases, run against the SERVER code (the copies that
// actually charge). Numbers are printed so the run log shows exactly what the
// code returns beside the specified expectation.

import { computeOrderTotals } from '../base44/shared/orderPricing';
import { loadTipSettings } from '../base44/shared/tipSettings';
import { computeDayEnd } from '../base44/shared/dayEndCompute';

describe('server acceptance', () => {
  it('test 2: $40.00 subtotal, $5.00 coupon, 13% tax, 18% tip pre-tax → base 35.00, tax 4.55, tip 6.30, total 45.85', () => {
    const r = computeOrderTotals({
      profile: { vendor_tax: { percentage: 13 } },
      menuItems: [{ id: 'm1', name: 'Combo Platter', base_price: 40 }],
      categories: [],
      schedules: [],
      coupons: [{ vendor_id: 'v1', code: 'SAVE5', discount_type: 'fixed', discount_value: 5, is_active: true }],
      orderItems: [{ menu_item_id: 'm1', quantity: 1 }],
      couponCode: 'SAVE5',
      deliveryType: 'pickup',
      tipRequest: { tip_type: 'percent', tip_percent: 18 },
      tipSettings: {
        tips_enabled_online: true, tip_basis: 'pre_tax', allow_custom_tip: true,
        tip_presets: [10, 15, 18, 20], tip_presets_pickup: [0, 5, 10], tip_default: null,
      },
    });
    const taxableBase = r.subtotal - r.discountAmount;
    console.log('ACCEPTANCE 2 server returns:', JSON.stringify({
      taxable_base: taxableBase, tax: r.taxAmount, tip: r.tip, total: r.total,
    }));
    expect(r.ok, r.errors.join('; ')).toBe(true);
    expect(taxableBase).toBe(35);
    expect(r.taxAmount).toBe(4.55);
    expect(r.tip).toBe(6.3);
    expect(r.total).toBe(45.85);
  });

  it('test 4: pickup presets [0, 5, 10], NOTHING preselected (tip_default null)', async () => {
    // mk receives the LIST the DB filter would return (or [] for none) — the
    // filter returns it as-is, so loadTipSettings sees the same rows shape the
    // real database boundary produces.
    const mk = (stored) => ({ asServiceRole: { entities: { TipSettings: { filter: async () => stored } } } });
    // The vendor who turned online tips ON (Store Settings) — the case where
    // pickup customers are actually shown the presets.
    const on = await loadTipSettings(mk([{ tips_enabled_online: true }]), 'v1', { subscription_package: 'standard' });
    // A fresh vendor with NO stored record — the server default.
    const fresh = await loadTipSettings(mk([]), 'v1', { subscription_package: 'standard' });
    console.log('ACCEPTANCE 4 server returns:', JSON.stringify({
      vendor_enabled: { tip_presets_pickup: on.tip_presets_pickup, tip_default: on.tip_default, tips_enabled_online: on.tips_enabled_online },
      fresh_vendor: { tip_presets_pickup: fresh.tip_presets_pickup, tip_default: fresh.tip_default, tips_enabled_online: fresh.tips_enabled_online },
    }));
    expect(on.tip_presets_pickup).toEqual([0, 5, 10]);
    expect(on.tip_default).toBeNull();
    expect(on.tips_enabled_online).toBe(true);
    // DISAGREEMENT WITH THE SPEC, SHOWN NOT ADJUSTED: a fresh vendor with no
    // stored settings defaults to tips_enabled_online FALSE — the presets are
    // correct and nothing is preselected, but NOTHING is offered until the
    // vendor opts in (Standard plan + enable in Store Settings).
    expect(fresh.tip_presets_pickup).toEqual([0, 5, 10]);
    expect(fresh.tip_default).toBeNull();
    expect(fresh.tips_enabled_online).toBe(false);
  });

  it('test 6: day-end Tips row is its own figure and net revenue EXCLUDES tips', async () => {
    const order = {
      id: 'o1', order_number: 'O001', status: 'delivered', payment_method: 'card',
      payment_status: 'paid', subtotal: 40, tax_amount: 4.55, discount_amount: 5,
      tip_amount: 6.3, tip_refunded: 0, total_amount: 45.85, amount_paid: 45.85,
      refund_total: 0, created_date: '2026-10-21T12:00:00-04:00',
    };
    const mock = {
      entities: {
        Order: { filter: async () => [order] },
        POSPriceOverride: { filter: async () => [] },
        Refund: { filter: async () => [] },
      },
    };
    const r = await computeDayEnd(mock, {
      vendorId: 'v1',
      now: new Date('2026-10-21T20:00:00-04:00'),
      timezone: 'America/Toronto',
      currency: 'CAD',
    });
    console.log('ACCEPTANCE 6 server returns:', JSON.stringify({
      net_revenue: r.summary.headline.totalRevenue,
      tips_row: r.summary.deductions.tips,
    }));
    expect(r.summary.deductions.tips).toBe(6.3);
    expect(r.summary.headline.totalRevenue).toBe(39.55); // 45.85 total − 6.30 tip
  });
});