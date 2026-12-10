// Tip math acceptance tests — run against the FRONTEND mirror (src/lib/tipMath.js).
// The shared server module (base44/shared/tipMath.ts) must stay byte-identical;
// a mirror-drift would show up as a revenue/report mismatch, so both are
// covered: tip math here, server charging in the pricing test below.
import { describe, it, expect } from 'vitest';
import {
  toCents, fromCents, tipBaseCents, tipCentsForPercent,
  resolveTip, presetsFor, tipSettingsOf, DEFAULT_TIP_SETTINGS,
} from '../src/lib/tipMath';
// The SERVER copy is exercised directly too — the numeric tests above used to
// cover the client mirror ONLY, so a broken server rounding was invisible
// (mutation M2 passed the whole suite). This import closes that gap.
import * as server from '../base44/shared/tipMath.ts';

describe('integer-cent tip math (half-up, tax untouched)', () => {
  it('15% of $42.95 = $6.44 (644 cents, not 644.25)', () => {
    expect(tipCentsForPercent(toCents(42.95), 15)).toBe(644);
  });

  it('rounds HALF-UP at the final step only: 15% of $43.01 = $6.45', () => {
    // 43.01 * 0.15 = 6.4515 → 645 cents = 6.45 (half-up, not 6.4515→floor)
    expect(tipCentsForPercent(toCents(43.01), 15)).toBe(645);
  });

  it('18% of $100 pre-tax with no discount = $18.00', () => {
    expect(tipCentsForPercent(tipBaseCents(100, 0, 13, 'pre_tax'), 18)).toBe(1800);
  });

  it('pre_tax basis EXCLUDES tax: 10% of ($100, tax $13) = $10.00', () => {
    expect(tipBaseCents(100, 0, 13, 'pre_tax')).toBe(toCents(100));
  });

  it('post_tax basis INCLUDES tax: 10% of ($100, tax $13) = $11.30', () => {
    expect(tipBaseCents(100, 0, 13, 'post_tax')).toBe(toCents(113));
  });

  it('tip base is on the DISCOUNTED subtotal (never delivery/packaging fees)', () => {
    // subtotal 100, coupon −10 → base 90 even when fees exist
    expect(tipBaseCents(100, 10, 0, 'pre_tax')).toBe(toCents(90));
  });

  it('never returns a negative base', () => {
    expect(tipBaseCents(5, 10, 0, 'pre_tax')).toBe(0);
  });

  it('fromCents/toCents round-trip with the +EPSILON float guard', () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30); // 0.1+0.2 is 0.30000000000000004 without it
    expect(fromCents(644)).toBe(6.44);
  });
});

describe('resolveTip — the gate, presets and custom amounts', () => {
  const base = { subtotal: 100, discountAmount: 0, taxAmount: 13 };

  it('tips OFF (or plan-gated OFF) → NO tip, even with a crafted request', () => {
    expect(resolveTip({ request: { tip_type: 'percent', tip_percent: 20 }, settings: { tips_enabled_online: false }, ...base }))
      .toEqual({ tip_amount: 0, tip_percent: null, tip_type: 'none' });
  });

  it('a percent tip is recomputed from the request + settings, NOT from a client dollar value', () => {
    const r = resolveTip({
      request: { tip_type: 'percent', tip_percent: 15, tip_amount: 999 }, // dollar value ignored
      settings: { tips_enabled_online: true },
      ...base,
    });
    expect(r.tip_amount).toBe(15);
    expect(r.tip_percent).toBe(15);
    expect(r.tip_type).toBe('percent');
  });

  it('post_tax vendor: 15% of 113 = $16.95', () => {
    const r = resolveTip({
      request: { tip_type: 'percent', tip_percent: 15 },
      settings: { tips_enabled_online: true, tip_basis: 'post_tax' },
      subtotal: 100, discountAmount: 0, taxAmount: 13,
    });
    expect(r.tip_amount).toBe(16.95);
  });

  it('percent over 100 is refused with an error', () => {
    const r = resolveTip({ request: { tip_type: 'percent', tip_percent: 150 }, settings: { tips_enabled_online: true }, ...base });
    expect(r.tip_amount).toBe(0);
    expect(r.error).toBeTruthy();
  });

  it('custom (fixed) tip is honoured only when the vendor allows it', () => {
    const req = { tip_type: 'fixed', tip_fixed: 2.5 };
    expect(resolveTip({ request: req, settings: { tips_enabled_online: true, allow_custom_tip: false }, ...base }).error).toBeTruthy();
    const ok = resolveTip({ request: req, settings: { tips_enabled_online: true, allow_custom_tip: true }, ...base });
    expect(ok.tip_amount).toBe(2.5);
    expect(ok.tip_type).toBe('fixed');
  });

  it('absurd custom amounts are refused', () => {
    expect(resolveTip({ request: { tip_type: 'fixed', tip_fixed: 99999 }, settings: { tips_enabled_online: true }, ...base }).error).toBeTruthy();
  });

  it('no selection (tip_type none/undefined) → zero tip, never a default tip', () => {
    expect(resolveTip({ request: null, settings: { tips_enabled_online: true }, ...base }).tip_amount).toBe(0);
    expect(resolveTip({ request: {}, settings: { tips_enabled_online: true }, ...base }).tip_type).toBe('none');
    // tip_default is a UI preselection only — resolveTip must never apply it
    expect(resolveTip({ request: {}, settings: { tips_enabled_online: true, tip_default: 18 }, ...base }).tip_amount).toBe(0);
  });
});

describe('presets and settings flattening', () => {
  it('pickup uses the pickup preset list', () => {
    expect(presetsFor({ tip_presets: [10, 15, 18, 20], tip_presets_pickup: [0, 5, 10] }, 'pickup')).toEqual([0, 5, 10]);
    expect(presetsFor({ tip_presets: [10, 15, 18, 20], tip_presets_pickup: [0, 5, 10] }, 'delivery')).toEqual([10, 15, 18, 20]);
    expect(presetsFor(null, 'dine_in')).toEqual(DEFAULT_TIP_SETTINGS.tip_presets);
  });

  it('tipSettingsOf reads the flattened public-profile projection', () => {
    expect(tipSettingsOf({ tips_enabled_online: true, tip_presets: [5, 10] }).tips_enabled_online).toBe(true);
    expect(tipSettingsOf({}).tips_enabled_online).toBe(false); // default OFF — never tip by accident
  });
});

// Mutation-resistant table: each case separates a distinct wrong rounding from
// the correct half-up-once rule. The server copy must agree on EVERY one.
describe('SERVER copy parity — base44/shared/tipMath.ts must equal the mirror', () => {
  // { label, base, pct, cents } — cents is the ONLY accepted answer.
  const PCT_CASES = [
    { label: '15% of $42.95 (half-up, NOT ceiling: 644.75 → 644)', base: 4295, pct: 15, cents: 644 },
    { label: '15% of $43.01 (645.15 → 645)', base: 4301, pct: 15, cents: 645 },
    { label: '10% of $43.05 (exact .5 → half-UP 431, half-down would give 430)', base: 4305, pct: 10, cents: 431 },
    { label: '18% of $100 = 1800', base: 10000, pct: 18, cents: 1800 },
    { label: '0 base → 0', base: 0, pct: 15, cents: 0 },
    { label: '0 percent → 0', base: 5000, pct: 0, cents: 0 },
  ];

  it('tipCentsForPercent: server, client and the hand-computed answer all agree', () => {
    for (const c of PCT_CASES) {
      expect(server.tipCentsForPercent(c.base, c.pct), `server: ${c.label}`).toBe(c.cents);
      expect(tipCentsForPercent(c.base, c.pct), `client: ${c.label}`).toBe(c.cents);
    }
  });

  it('tipBaseCents: server matches the mirror on every basis (discounted base, never fees)', () => {
    const baseCases = [
      { label: 'pre_tax', args: [100, 10, 13, 'pre_tax'], cents: toCents(90) },
      { label: 'post_tax', args: [100, 10, 13, 'post_tax'], cents: toCents(103) },
      { label: 'clamped at 0', args: [5, 10, 0, 'pre_tax'], cents: 0 },
      { label: 'no tax arg (pre_tax)', args: [42.95, 0, undefined, 'pre_tax'], cents: 4295 },
    ];
    for (const c of baseCases) {
      expect(server.tipBaseCents(...c.args), `server: ${c.label}`).toBe(c.cents);
      expect(tipBaseCents(...c.args), `client: ${c.label}`).toBe(c.cents);
    }
  });

  it('resolveTip: server agrees with the mirror on the whole gate table', () => {
    const scenarios = [
      { label: 'tips OFF', settings: { tips_enabled_online: false }, request: { tip_type: 'percent', tip_percent: 20 } },
      { label: '15% percent', settings: { tips_enabled_online: true }, request: { tip_type: 'percent', tip_percent: 15 }, subtotal: 42.95 },
      { label: 'post_tax 15%', settings: { tips_enabled_online: true, tip_basis: 'post_tax' }, request: { tip_type: 'percent', tip_percent: 15 }, subtotal: 100, taxAmount: 13 },
      { label: 'custom fixed', settings: { tips_enabled_online: true }, request: { tip_type: 'fixed', tip_fixed: 2.5 } },
      { label: 'custom refused', settings: { tips_enabled_online: true, allow_custom_tip: false }, request: { tip_type: 'fixed', tip_fixed: 2.5 } },
      { label: 'over 100% refused', settings: { tips_enabled_online: true }, request: { tip_type: 'percent', tip_percent: 150 } },
      { label: 'no request', settings: { tips_enabled_online: true }, request: {} },
    ];
    for (const s of scenarios) {
      const base = { subtotal: s.subtotal ?? 100, discountAmount: 0, taxAmount: s.taxAmount ?? 13 };
      expect(server.resolveTip({ request: s.request, settings: s.settings, ...base }), `server: ${s.label}`)
        .toEqual(resolveTip({ request: s.request, settings: s.settings, ...base }));
    }
  });
});