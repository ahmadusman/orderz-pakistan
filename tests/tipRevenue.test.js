// Revenue tip-exclusion acceptance tests — the canonical revenue module
// (mirrored src/lib/revenue.js, byte-identical with base44/shared/revenue.ts).
//
// CANONICAL: revenue = Σ (total_amount − tip_kept − (refund_total − tip_refunded) − cod_shortfall)
// Tips are staff money: EXCLUDED from revenue, surfaced as tipsCollected.
// Orders WITHOUT tips must produce BYTE-IDENTICAL numbers to the pre-tip era.
import { describe, it, expect } from 'vitest';
import { computeRevenue, orderNetContribution, tipKeptOf, orderNetSubtotal } from '../src/lib/revenue';
import * as server from '../base44/shared/revenue.ts';

// Every acceptance scenario is replayed against BOTH copies at the bottom
// (see "server copy passes the same table").

const TIPPED = { status: 'pending', total_amount: 46.8, subtotal: 40, tip_amount: 5, tip_percent: 12, tip_type: 'percent', tip_refunded: 0 };

describe('tips are excluded from revenue and reported separately', () => {
  it('a tipped order: revenue = total − tip (46.80 − 5 = 41.80); tipsCollected = 5', () => {
    const r = computeRevenue([TIPPED]);
    expect(r.net).toBe(41.8);
    expect(r.tipsCollected).toBe(5);
    expect(r.gross).toBe(46.8);
  });

  it('orders WITHOUT tips are byte-identical to the pre-tip definition', () => {
    const r = computeRevenue([{ status: 'pending', total_amount: 20 }, { status: 'pending', total_amount: 30.5 }]);
    expect(r.net).toBe(50.5);
    expect(r.tipsCollected).toBe(0);
  });

  it('a refunded tip is not "collected": tipsCollected drops and revenue rises by the returned tip', () => {
    const r = computeRevenue([{ ...TIPPED, refund_total: 5, tip_refunded: 5 }]);
    expect(r.tipsCollected).toBe(0);
    expect(r.net).toBe(41.8); // restaurant-side refund = refund_total − tip_refunded = 0
  });

  it('a FULL refund (tip included) → zero revenue, zero tips', () => {
    const r = computeRevenue([{ ...TIPPED, refund_total: 46.8, tip_refunded: 5 }]);
    expect(r.net).toBe(0);
    expect(r.tipsCollected).toBe(0);
    expect(r.orderCount).toBe(1); // still a counted, real sale
  });

  it('partial FOOD refund (tip kept): revenue loses only the food part', () => {
    const r = computeRevenue([{ ...TIPPED, refund_total: 10, tip_refunded: 0 }]);
    expect(r.tipsCollected).toBe(5);
    expect(r.net).toBe(31.8); // 41.80 − 10
  });

  it('partial refund WITH the tip (staff ticked "also refund the tip")', () => {
    const r = computeRevenue([{ ...TIPPED, refund_total: 15, tip_refunded: 5 }]);
    expect(r.tipsCollected).toBe(0);
    expect(r.net).toBe(31.8); // 41.80 − 10 food; tip neither collected nor kept
  });

  it('cancelled and awaiting_payment orders are still excluded entirely', () => {
    const r = computeRevenue([
      { ...TIPPED, status: 'cancelled' },
      { ...TIPPED, status: 'awaiting_payment' },
    ]);
    expect(r.net).toBe(0);
    expect(r.cancelledExcluded).toBe(46.8);
  });

  it('cod_shortfall still nets the gap (tip deducted on both sides consistently)', () => {
    const r = computeRevenue([{ ...TIPPED, cod_shortfall: { amount: 5 } }]);
    expect(r.net).toBe(36.8); // 41.80 − 5 never collected
  });

  it('orderNetContribution matches the aggregate for a single order', () => {
    expect(orderNetContribution(TIPPED)).toBe(41.8);
    expect(orderNetContribution({ ...TIPPED, refund_total: 46.8, tip_refunded: 5 })).toBe(0);
    expect(tipKeptOf(TIPPED)).toBe(5);
    expect(tipKeptOf({})).toBe(0);
  });

  it('the savings basis (net SUBTOTAL) ignores tips — the tip is not a discount', () => {
    // subtotal 40 with tip 5 → savings basis stays on the subtotal, not 35
    expect(orderNetSubtotal(TIPPED)).toBe(40);
  });

  it('malicious tip fields are clamped: negative, missing or tip_refunded > tip_amount', () => {
    expect(computeRevenue([{ ...TIPPED, tip_amount: -5 }]).net).toBe(46.8);
    expect(computeRevenue([{ ...TIPPED, tip_refunded: 99 }]).tipsCollected).toBe(0);
    expect(computeRevenue([{ ...TIPPED, tip_refunded: 99 }]).net).toBe(41.8);
  });
});

// SERVER-COPY PARITY — the tests above pin the CLIENT copy (src/lib/revenue.js);
// these pin the SERVER copy (base44/shared/revenue.ts) on the same table. A
// change to either copy alone now fails here instead of shipping silently.
describe('server copy (base44/shared/revenue.ts) passes the same table', () => {
  const scenarios = [
    TIPPED,
    { status: 'pending', total_amount: 20 },
    { status: 'pending', total_amount: 30.5 },
    { ...TIPPED, refund_total: 5, tip_refunded: 5 },
    { ...TIPPED, refund_total: 46.8, tip_refunded: 5 },
    { ...TIPPED, refund_total: 10, tip_refunded: 0 },
    { ...TIPPED, refund_total: 15, tip_refunded: 5 },
    { ...TIPPED, status: 'cancelled' },
    { ...TIPPED, status: 'awaiting_payment' },
    { ...TIPPED, cod_shortfall: { amount: 5 } },
    { ...TIPPED, tip_amount: -5 },
    { ...TIPPED, tip_refunded: 99 },
  ];

  it('computeRevenue / orderNetContribution: server equals client on every scenario', () => {
    for (const o of scenarios) {
      expect(server.computeRevenue([o])).toEqual(computeRevenue([o]));
      expect(server.orderNetContribution(o)).toBe(orderNetContribution(o));
    }
  });

  it('headline pins on the SERVER copy (46.80 − 5 tip = 41.80; no-tip era byte-identical at 50.50)', () => {
    expect(server.computeRevenue([TIPPED]).net).toBe(41.8);
    expect(server.computeRevenue([TIPPED]).tipsCollected).toBe(5);
    expect(server.computeRevenue([{ status: 'pending', total_amount: 20 }, { status: 'pending', total_amount: 30.5 }]).net).toBe(50.5);
    expect(server.computeRevenue([{ ...TIPPED, refund_total: 10, tip_refunded: 0 }]).net).toBe(31.8);
    expect(server.computeRevenue([{ ...TIPPED, cod_shortfall: { amount: 5 } }]).net).toBe(36.8);
    expect(server.tipKeptOf(TIPPED)).toBe(5);
    expect(server.orderNetSubtotal(TIPPED)).toBe(40);
  });
});