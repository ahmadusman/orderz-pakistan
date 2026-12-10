// The TWO revenue implementations — server (base44/shared/revenue.ts) and
// client (src/lib/revenue.js) — must never diverge. Duplicated money logic
// always drifts eventually, so this test imports BOTH and asserts identical
// output across a table of cases. To see it fail, temporarily change ONE
// copy (e.g. drop the "- tipRefundedC" clamp in one file) and re-run.
import { describe, it, expect } from 'vitest';
import * as server from '../base44/shared/revenue.ts';
import * as client from '../src/lib/revenue';

const order = (over = {}) => ({
  status: 'pending',
  total_amount: 46.8, subtotal: 40,
  tip_amount: 0, tip_refunded: 0,
  refund_total: 0, cod_shortfall: null,
  ...over,
});

// 1 no tip · 2 tip · 3 tip + FULL refund (tip included) · 4 tip + partial
// FOOD refund (tip kept) · 5 refund larger than the tip · 6 zero-total ·
// 7 coupon + tip (coupon shrinks the total, tip still excluded).
const CASES = [
  { name: 'no tip', o: order() },
  { name: 'tip 5.00, no refund', o: order({ tip_amount: 5 }) },
  { name: 'tip 5.00 + FULL refund 46.80 (tip included)', o: order({ tip_amount: 5, refund_total: 46.8, tip_refunded: 5 }) },
  { name: 'tip 5.00 + partial food refund 10.00 (tip kept)', o: order({ tip_amount: 5, refund_total: 10 }) },
  { name: 'tip 3.00 + refund 8.00 (refund > tip)', o: order({ tip_amount: 3, refund_total: 8 }) },
  // Distinguishes "refund − tipRefunded" from "refund, then clamp": full refunds
  // make both formulas coincide, so only a PARTIAL refund that refunded the tip
  // can catch a dropped clamp (net must be 46.8 − 5 − 15 = 26.8, not 21.8).
  { name: 'tip 5.00 + PARTIAL refund 20.00 with the tip refunded', o: order({ tip_amount: 5, refund_total: 20, tip_refunded: 5 }) },
  { name: 'zero-total order', o: order({ total_amount: 0, subtotal: 0 }) },
  { name: 'coupon + tip: total 43.55 (40 − 5 + 4.55 + tip 4.00)', o: order({ total_amount: 43.55, subtotal: 35, tip_amount: 4 }) },
];

describe('server and client revenue copies produce IDENTICAL output', () => {
  it('orderNetContribution agrees for every case', () => {
    for (const c of CASES) {
      expect(server.orderNetContribution(c.o), `net: ${c.name}`)
        .toBe(client.orderNetContribution(c.o));
    }
  });

  it('computeRevenue agrees for every case', () => {
    for (const c of CASES) {
      expect(server.computeRevenue([c.o]), `revenue: ${c.name}`)
        .toEqual(client.computeRevenue([c.o]));
    }
  });

  it('computeRevenue agrees on the whole table at once', () => {
    const all = CASES.map((c) => c.o);
    expect(server.computeRevenue(all)).toEqual(client.computeRevenue(all));
  });

  it('tipKeptOf agrees for every case', () => {
    for (const c of CASES) {
      expect(server.tipKeptOf(c.o), `tipKept: ${c.name}`).toBe(client.tipKeptOf(c.o));
    }
  });

  it('the canonical numbers themselves (printed for review)', () => {
    for (const c of CASES) {
      const r = server.computeRevenue([c.o]);
      console.log(
        `${c.name}: net=${r.net.toFixed(2)} tipsCollected=${r.tipsCollected.toFixed(2)} gross=${r.gross.toFixed(2)}`
      );
    }
    // Spot-pins so a copy drift can't also shift the canonical definition:
    expect(server.orderNetContribution(CASES[1].o)).toBe(41.8); // 46.80 − 5 tip
    expect(server.computeRevenue(CASES[1].o ? [CASES[1].o] : []).tipsCollected).toBe(5);
    expect(server.orderNetContribution(CASES[2].o)).toBe(0);    // full refund
    expect(server.orderNetContribution(CASES[3].o)).toBe(31.8); // 41.80 − 10
    // Pin the case that separates "refund − tip_refunded" from "refund, clamped":
    // full refunds make both formulas coincide, so only this PARTIAL refund with
    // the tip returned can catch a dropped clamp. 46.8 − 5 tip − 15 = 26.8.
    expect(server.orderNetContribution(CASES[5].o)).toBe(26.8);
  });
});