import { describe, it, expect } from 'vitest';

import { computeRevenue, orderNetContribution } from '@/lib/revenue';
import * as serverRevenue from '../base44/shared/revenue.ts';
import { businessDayWindow } from '@/lib/businessDay';
import { computeReport } from '@/lib/orderSources';
import { compareDashboardMetrics } from '@/lib/metricComparison';

// Shared canonical revenue function + business-day boundary. Every surface
// routes through computeRevenue, so Dashboard and Day End can only agree once
// they share it. These tests pin the agreement and the per-order rules.

const TZ = 'America/Toronto';
const ROLLOVER = { hour: 2, minute: 0 }; // vendor trades until 02:00

// "now" = 15:00 EDT on Thu 13 Aug 2026. Business day = 02:00 → 02:00 (next day).
const NOW = new Date('2026-08-13T19:00:00Z'); // 15:00 EDT
const WIN = businessDayWindow(NOW, TZ, ROLLOVER); // start 06:00Z, end 14:00Z+1d

// Orders in the current business day (all times UTC; EDT = UTC−4 in August).
function mk(created, total, extra = {}) {
  return { id: created, source: 'web_menu', total_amount: total, refund_total: 0, status: 'pending', created_date: created, ...extra };
}

const ALL_ORDERS = [
  mk('2026-08-13T14:00:00Z', 100),                                   // A 10:00 net 100
  mk('2026-08-13T15:00:00Z', 50, { status: 'cancelled' }),           // B 11:00 cancelled
  mk('2026-08-13T16:00:00Z', 80, { refund_total: 80 }),               // C 12:00 full refund → 0
  mk('2026-08-13T17:00:00Z', 200, { refund_total: 50 }),               // D 13:00 partial → 150
  mk('2026-08-13T18:00:00Z', 60, { refund_total: 0 }),                 // E 14:00 failed refund → 60
  mk('2026-08-13T05:30:00Z', 300),                                    // F 01:30 → PREVIOUS business day
];

const inWin = (o) => { const t = new Date(o.created_date).getTime(); return t >= WIN.start.getTime() && t < WIN.end.getTime(); };
const ORDERS = ALL_ORDERS.filter(inWin);

describe('revenue consistency (Dashboard vs Day End)', () => {
  it('computeRevenue applies the canonical rules', () => {
    const r = computeRevenue(ORDERS);
    expect(r.net).toBe(310);            // 100 + 0 + 0 + 150 + 60
    expect(r.gross).toBe(440);          // 100 + 80 + 200 + 60 (non-cancelled)
    expect(r.refundsDeducted).toBe(130);// 0 + 80 + 50 + 0 (failed refund excluded)
    expect(r.cancelledExcluded).toBe(50);
    expect(r.orderCount).toBe(4);       // A, C, D, E (cancelled excluded, full-refund counted)
  });

  it('a partially refunded order contributes total_amount − refund_total', () => {
    const d = ORDERS.find((o) => o.total_amount === 200);
    expect(orderNetContribution(d)).toBe(150);
  });

  it('a cancelled order contributes zero', () => {
    const b = ORDERS.find((o) => o.status === 'cancelled');
    expect(orderNetContribution(b)).toBe(0);
  });

  it('a failed refund does not reduce revenue (refund_total stays 0)', () => {
    const e = ORDERS.find((o) => o.total_amount === 60);
    expect(orderNetContribution(e)).toBe(60);
  });

  it('a fully refunded order contributes zero but is counted', () => {
    const c = ORDERS.find((o) => o.total_amount === 80);
    expect(orderNetContribution(c)).toBe(0);
    expect(computeRevenue(ORDERS).orderCount).toBe(4); // C counted
  });

  it('Dashboard revenue equals Day End revenue for the same business day', () => {
    // Dashboard path: metricComparison over a custom range = the full business day.
    const dash = compareDashboardMetrics({
      orders: ALL_ORDERS,
      preset: 'custom',
      tz: TZ,
      rolloverTime: '02:00',
      createdDate: '2020-01-01',
      customStart: WIN.start.toISOString(),
      customEnd: WIN.end.toISOString(),
    });
    // Day End path: computeRevenue over the same window.
    const dayEnd = computeRevenue(ORDERS).net;
    expect(dash.metrics.revenue.current).toBe(dayEnd);
    expect(dayEnd).toBe(310);
  });

  it('Order Sources headline equals the sum of its own source rows (D3)', () => {
    const r = computeReport(ALL_ORDERS, {
      start: WIN.start, end: WIN.end,
      prevStart: new Date(WIN.start.getTime() - 86400000),
      prevEnd: WIN.start,
      rates: {}, currency: 'CAD',
    });
    const rowsSum = r.rows.reduce((s, x) => s + x.revenue, 0);
    expect(Math.abs(r.headline.totalRev - rowsSum)).toBeLessThan(0.001);
    expect(r.headline.totalRev).toBe(310);
  });

  it('an order at 01:30 (trading until 02:00) lands in the correct business day on both surfaces', () => {
    // F at 01:30 EDT is BEFORE the 02:00 rollover → previous business day.
    expect(inWin(ALL_ORDERS.find((o) => o.total_amount === 300))).toBe(false);
    const prevWin = { start: new Date(WIN.start.getTime() - 86400000), end: WIN.start };
    const t = new Date('2026-08-13T05:30:00Z').getTime();
    expect(t >= prevWin.start.getTime() && t < prevWin.end.getTime()).toBe(true);
    // And both surfaces exclude it from the current day.
    const r = computeRevenue(ORDERS);
    expect(r.net).toBe(310); // F's 300 not included
    const rep = computeReport(ALL_ORDERS, {
      start: WIN.start, end: WIN.end,
      prevStart: prevWin.start, prevEnd: prevWin.end,
      rates: {}, currency: 'CAD',
    });
    expect(rep.headline.totalRev).toBe(310);
  });
});

// SERVER-COPY PARITY — the Dashboard-vs-Day-End agreement above runs on the
// client copy; the server copy (base44/shared/revenue.ts) must agree too.
describe('server copy agrees with the client copy on the whole business day', () => {
  it('computeRevenue parity + the pinned 310 / 440 / 130 totals', () => {
    expect(serverRevenue.computeRevenue(ORDERS)).toEqual(computeRevenue(ORDERS));
    for (const o of ORDERS) {
      expect(serverRevenue.orderNetContribution(o), `order ${o.id}`).toBe(orderNetContribution(o));
    }
  });
});