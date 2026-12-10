import { describe, it, expect } from 'vitest';

// Money-consistency pins — one test per fix from the money-control audit.
// Each test loads the SAME pure module the corresponding surface runs, so
// agreement here is agreement in the product.

import { riderFloat, riderFloats, cashNet, netCashSales } from '@/lib/cashCompute';
import * as serverCash from '../base44/shared/cashCompute.ts';
import { reportWindow } from '@/lib/reportWindow';
import { commissionSavedFor, computeReport, resolveRates } from '@/lib/orderSources';
import { sumOverrideValue } from '@/lib/overrideAudit';
import { parseInstant } from '@/lib/businessDay';
import { compareDashboardMetrics } from '@/lib/metricComparison';

const TZ = 'America/Toronto';
// Simulate the vendor's browser: without this, a UTC runner masks the
// offset-less-timestamp bug (parsing local == parsing UTC only when local IS UTC).
process.env.TZ = TZ;
const ROLLOVER = '04:00';
const inWin = (iso, w) => {
  const t = new Date(iso).getTime();
  return t >= w.start.getTime() && t < w.end.getTime();
};

describe('(a) rider cash derives from orders − settlements − write-offs (no counter)', () => {
  const riderId = 'r1';
  const orders = [
    // COD order with a PARTIAL refund: rider should only hold the net.
    // Collected basis: the full 20 WAS collected (amount_paid), then 5 refunded.
    { id: 'o1', delivery_rider_id: riderId, payment_method: 'cod', status: 'delivered', total_amount: 20, amount_paid: 20, refund_total: 5 },
    // Card order on the same rider: never cash, never counted.
    { id: 'o2', delivery_rider_id: riderId, payment_method: 'card', status: 'delivered', total_amount: 30, amount_paid: 30, refund_total: 0 },
    // Another rider's COD order: ignored.
    { id: 'o3', delivery_rider_id: 'r2', payment_method: 'cod', status: 'delivered', total_amount: 40, amount_paid: 40, refund_total: 0 },
  ];
  const movements = [
    { rider_id: riderId, type: 'rider_settlement', amount: 10 },
    { rider_id: riderId, type: 'rider_shortfall', amount: 2 },
    { rider_id: 'r2', type: 'rider_settlement', amount: 99 },
  ];

  it('nets partial refunds in what the rider is expected to hold', () => {
    const f = riderFloat(riderId, orders, movements);
    expect(f.expected).toBe(15); // 20 − 5 partial refund
    expect(f.deliveries).toBe(1);
  });

  it('subtracts settlements and write-offs, never touching a counter', () => {
    const f = riderFloat(riderId, orders, movements);
    expect(f.outstanding).toBe(3); // 15 − 10 settled − 2 written off
  });

  it('riderFloats maps the whole roster through the same derivation', () => {
    const rows = riderFloats([{ id: riderId, name: 'Jason' }, { id: 'r2', name: 'Other' }], orders, movements);
    expect(rows[0].outstanding).toBe(3);
    expect(rows[1].outstanding).toBe(40 - 99); // over-settled rider: negative, never a phantom hold
  });
});

describe('(b) Day End cash line uses canonical refund math (and never double-counts delivery fees)', () => {
  const dayOrders = [
    // Cash order, partial refund: contributes 12 − 2 = 10. The 12 WAS
    // collected (amount_paid) before the 2 came back out.
    { payment_method: 'cash', status: 'delivered', total_amount: 12, amount_paid: 12, subtotal: 8, delivery_fee: 4, refund_total: 2 },
    // Card order: not cash.
    { payment_method: 'stripe', status: 'delivered', total_amount: 50, amount_paid: 50, subtotal: 50, delivery_fee: 0, refund_total: 0 },
    // Cancelled cash order: excluded.
    { payment_method: 'cash', status: 'cancelled', total_amount: 99, amount_paid: 99, subtotal: 99, delivery_fee: 0, refund_total: 0 },
    // Cash order whose total INCLUDES a 5 delivery fee: counted once (7.99).
    { payment_method: 'cash', status: 'delivered', total_amount: 7.99, amount_paid: 7.99, subtotal: 2.99, delivery_fee: 5, refund_total: 0 },
  ];

  it('cashNet nets partial refunds on a single cash order', () => {
    expect(cashNet(dayOrders[0])).toBe(10);
    expect(cashNet(dayOrders[1])).toBe(0);
    expect(cashNet(dayOrders[2])).toBe(0);
  });

  it('expected cash sums net cash sales — delivery fee inside total_amount, never added again', () => {
    expect(netCashSales(dayOrders)).toBe(17.99); // 10 + 7.99 — the old formula added the 4 and 5 fees on top
  });
});

describe('(c) Reports uses business days, not calendar days', () => {
  // now = 08:00 EDT Thu 24 Sep 2026; vendor rolls at 04:00 EDT (08:00Z).
  const NOW = new Date('2026-09-24T12:00:00Z');

  it('a preset anchors to business-day starts', () => {
    const w = reportWindow({ now: NOW, tz: TZ, rolloverTime: ROLLOVER, days: 7 });
    expect(w.start.toISOString()).toBe('2026-09-18T08:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-09-25T08:00:00.000Z');
    // After the 04:00 rollover: today's business day, exactly like Day End.
    expect(inWin('2026-09-24T08:30:00Z', w)).toBe(true); // 04:30 EDT
  });

  it('a custom date range maps to whole business days in the vendor timezone', () => {
    const w = reportWindow({ now: NOW, tz: TZ, rolloverTime: ROLLOVER, customStart: '2026-09-24', customEnd: '2026-09-24' });
    expect(w.start.toISOString()).toBe('2026-09-24T08:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-09-25T08:00:00.000Z');
    expect(inWin('2026-09-24T05:30:00Z', w)).toBe(false); // 01:30 EDT — previous business day
    expect(inWin('2026-09-24T07:00:00Z', w)).toBe(false); // 03:00 EDT — previous business day
    expect(inWin('2026-09-24T08:30:00Z', w)).toBe(true);  // 04:30 EDT — this business day
    expect(inWin('2026-09-25T05:30:00Z', w)).toBe(true);  // 01:30 EDT next morning — still Sep 24's business day (late night)
    expect(inWin('2026-09-25T08:30:00Z', w)).toBe(false); // 04:30 EDT Sep 25 — next business day, out

    // The 01:30 late-night order lands on the PREVIOUS business day (Sep 23's).
    const prev = reportWindow({ now: NOW, tz: TZ, rolloverTime: ROLLOVER, customStart: '2026-09-23', customEnd: '2026-09-23' });
    expect(inWin('2026-09-24T05:30:00Z', prev)).toBe(true);
  });
});

describe('(d) commission-saved reads ONE rates registry on every surface', () => {
  const rates = resolveRates({ ubereats: 22 }); // vendor-configured registry
  const orders = [
    { source: 'web_menu', subtotal: 100, total_amount: 110, refund_total: 0, status: 'delivered', created_date: '2026-09-24T10:00:00Z' },
    // Partially refunded direct order: savings basis uses the net subtotal.
    { source: 'web_menu', subtotal: 50, total_amount: 55, refund_total: 10, status: 'delivered', created_date: '2026-09-24T11:00:00Z' },
    { source: 'aggregator', aggregator_platform: 'ubereats', subtotal: 200, total_amount: 220, refund_total: 0, status: 'delivered', created_date: '2026-09-24T12:00:00Z' },
  ];

  it('applies the vendor-configured platform rate to direct net subtotal', () => {
    const cs = commissionSavedFor(orders, rates, 'CAD');
    expect(cs.appliedRate).toBe(22);
    expect(cs.directSubtotal).toBe(140); // 100 + (50 − 10)
    expect(cs.commissionSaved).toBe(140 * 22 / 100);
  });

  it('equals the Order Sources report figure for the same window and registry', () => {
    const cs = commissionSavedFor(orders, rates, 'CAD');
    const rep = computeReport(orders, {
      start: new Date('2026-09-24T08:00:00Z'),
      end: new Date('2026-09-25T08:00:00Z'),
      prevStart: new Date('2026-09-23T08:00:00Z'),
      prevEnd: new Date('2026-09-24T08:00:00Z'),
      rates,
      currency: 'CAD',
    });
    expect(cs.commissionSaved).toBe(rep.headline.savings);
  });
});

describe('(f) Today metrics: platform timestamps carry no UTC designator — parse them as UTC', () => {
  it('parseInstant restores the UTC meaning of offset-less API timestamps', () => {
    // The exact serialization the API returns: microseconds, no "Z".
    const raw = '2026-09-24T13:32:36.496000';
    // In a Toronto browser, `new Date(raw)` is 17:32Z — 4h in the future.
    expect(new Date(raw).toISOString()).toBe('2026-09-24T17:32:36.496Z');
    expect(parseInstant(raw).toISOString()).toBe('2026-09-24T13:32:36.496Z');
    // Values that already carry an offset pass through unchanged.
    expect(parseInstant('2026-09-24T13:32:36.496Z').toISOString()).toBe('2026-09-24T13:32:36.496Z');
    expect(parseInstant('2026-09-24T09:32:36-04:00').toISOString()).toBe('2026-09-24T13:32:36.000Z');
  });

  it('a just-placed order counts toward Today revenue in the vendor\'s own browser', () => {
    // Two orders placed 5 minutes ago — serialized WITHOUT a UTC designator,
    // exactly as the dashboard summary returns them.
    const created = new Date(Date.now() - 5 * 60_000).toISOString().replace('Z', '');
    const orders = [
      { total_amount: 300.75, refund_total: 0, status: 'delivered', created_date: created },
      { total_amount: 4.99, refund_total: 0, status: 'delivered', created_date: created },
    ];
    const { metrics } = compareDashboardMetrics({
      orders, customers: [], preset: 'daily', tz: TZ, rolloverTime: ROLLOVER,
      createdDate: '2020-01-01T00:00:00Z',
    });
    expect(metrics.orders.current).toBe(2);   // the old parse put both "in the future" → 0
    expect(metrics.revenue.current).toBe(305.74); // the vendor's reported missing sale
  });
});

describe('(e) override value comes from the POSPriceOverride log only', () => {
  it('sums override_value, falling back to |delta| for legacy records', () => {
    const log = [
      { override_value: 3.5, delta: -3.5 },
      { override_value: 2, delta: 2 },
      { delta: -1 }, // legacy record without override_value
      { override_value: 0, delta: 0 },
    ];
    expect(sumOverrideValue(log)).toBe(6.5);
  });
});

// SERVER-COPY PARITY — cashCompute lives twice (base44/shared/cashCompute.ts on
// the server, src/lib/cashCompute.js in the browser); the tests above only pin
// the client copy. The server copy drives getDashboardSummary's cash overview,
// so a single-copy drift here would show wrong cash on the dashboard.
describe('server cashCompute copy agrees with the client mirror', () => {
  it('riderFloat / riderFloats / cashNet / netCashSales parity on the COD fixtures', () => {
    const order = {
      id: 'o1', status: 'delivered', payment_method: 'cod', payment_status: 'partial',
      total_amount: 700, amount_paid: 500, refund_total: 0,
      delivery_rider_id: 'r1', cod_shortfall: { amount: 200 },
    };
    const movements = [{ rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 500 }];
    expect(serverCash.cashNet(order)).toBe(cashNet(order));
    expect(serverCash.netCashSales([order])).toBe(netCashSales([order]));
    expect(serverCash.riderFloat('r1', [order], [])).toEqual(riderFloat('r1', [order], []));
    expect(serverCash.riderFloat('r1', [order], movements)).toEqual(riderFloat('r1', [order], movements));
    expect(
      serverCash.riderFloats([{ id: 'r1', name: 'Rider' }], [order], movements)
    ).toEqual(riderFloats([{ id: 'r1', name: 'Rider' }], [order], movements));
  });

  it('pinned server numbers: cash 500, float settled to 0 after the 500 deposit', () => {
    const order = {
      id: 'o1', status: 'delivered', payment_method: 'cod', payment_status: 'partial',
      total_amount: 700, amount_paid: 500, refund_total: 0,
      delivery_rider_id: 'r1', cod_shortfall: { amount: 200 },
    };
    expect(serverCash.cashNet(order)).toBe(500);
    expect(serverCash.riderFloat('r1', [order], []).outstanding).toBe(500);
    const settled = serverCash.riderFloat('r1', [order], [{ rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 500 }]);
    expect(settled.outstanding).toBe(0);
  });
});