import { describe, it, expect } from 'vitest';

// Panel payment ledger pins. The Ops panel's "Record a payment" routes through
// cashManagement recordOrderPayment — the server derives the paid amount from
// the order and posts a paid_in CashMovement when (and only when) the cash
// lands outside the open till session's window. These tests load the SAME pure
// modules the surfaces run, so agreement here is agreement in the product:
//   - panelCashMovement  — the ledger decision the server action uses
//   - sessionExpected    — Cash Management's expected drawer cash at close
//   - computeDayEnd      — Day End's expected cash for the business day

// Simulate the vendor's browser timezone (moneyConsistency.test.js does the
// same): a UTC runner would mask window-boundary bugs.
process.env.TZ = 'America/Toronto';

import { panelCashMovement, sessionExpected } from '@/lib/cashCompute';
import { computeDayEnd } from '../base44/shared/dayEndCompute';

const TZ = 'America/Toronto';
// Business day 2026-09-26 (rollover 04:00 Toronto). All timestamps carry the
// -04:00 offset so the window math is unambiguous.
const SESSION_OPEN = '2026-09-26T09:00:00-04:00';
const IN_WINDOW = '2026-09-26T12:00:00-04:00';   // order created after the session opened
const OUT_WINDOW = '2026-09-25T15:00:00-04:00';   // order created BEFORE the session opened

const session = { id: 's1', opening_float: 0, opened_at: SESSION_OPEN, status: 'open' };

// The order as the fixed path leaves it after a cash payment is recorded.
const paidCashOrder = (over = {}) => ({
  id: 'o1', order_number: 'O002', status: 'delivered',
  payment_method: 'cash', payment_status: 'paid',
  total_amount: 25, refund_total: 0,
  created_date: OUT_WINDOW, ...over,
});

describe('panel cash payment: ledger movement decision (panelCashMovement)', () => {
  it('posts a movement for cash taken on an order created before the session opened', () => {
    expect(panelCashMovement(paidCashOrder(), session)).toBe(25);
  });

  it('posts NO movement for an order created inside the session window (auto cash sales already count it — no double count)', () => {
    expect(panelCashMovement(paidCashOrder({ created_date: IN_WINDOW }), session)).toBeNull();
  });

  it('nets succeeded refunds into the movement amount (server derives due, never the client)', () => {
    expect(panelCashMovement(paidCashOrder({ total_amount: 25, refund_total: 5 }), session)).toBe(20);
  });

  it('posts NO movement for a card payment (card never lands in the drawer)', () => {
    expect(panelCashMovement(paidCashOrder({ payment_method: 'card' }), session)).toBeNull();
  });

  it('posts NO movement for cancelled orders', () => {
    expect(panelCashMovement(paidCashOrder({ status: 'cancelled' }), session)).toBeNull();
  });
});

describe('panel cash payment: Cash Management expected cash reconciles', () => {
  it('an out-of-window payment reaches the session expected cash via the posted movement', () => {
    const order = paidCashOrder(); // created yesterday, cash taken today
    const amount = panelCashMovement(order, session);
    expect(amount).toBe(25);
    const movement = { session_id: 's1', direction: 'in', amount, type: 'paid_in' };
    const exp = sessionExpected(session, [movement], [order], [session]);
    // Auto sales see nothing (order predates the window); the movement carries it.
    expect(exp.autoCashSales).toBe(0);
    expect(exp.expected).toBe(25);
  });

  it('an in-window payment is counted once by auto cash sales, with no movement', () => {
    const order = paidCashOrder({ created_date: IN_WINDOW });
    expect(panelCashMovement(order, session)).toBeNull();
    const exp = sessionExpected(session, [], [order], [session]);
    expect(exp.autoCashSales).toBe(25);
    expect(exp.expected).toBe(25);
  });
});

describe('panel cash payment: Day End expected cash', () => {
  it('a cash payment recorded from the panel appears in Day End expected cash (net of partial refunds)', () => {
    const mockBase44 = {
      entities: {
        Order: { filter: async () => [
          paidCashOrder({ created_date: IN_WINDOW, total_amount: 25, refund_total: 0 }),
          paidCashOrder({ id: 'o2', order_number: 'O003', created_date: IN_WINDOW, total_amount: 30, refund_total: 10 }),
        ] },
        POSPriceOverride: { filter: async () => [] },
        Refund: { filter: async () => [] },
      },
    };
    return computeDayEnd(mockBase44, {
      vendorId: 'v1',
      now: new Date('2026-09-26T18:00:00-04:00'),
      timezone: TZ,
      currency: 'CAD',
    }).then((r) => {
      // Both orders are cash-bucket, non-cancelled: 25 + (30 − 10 partial refund) = 45.
      expect(r.cash.expectedCash).toBe(45);
      expect(r.cash.cashOrderTotal).toBe(45);
      expect(r.cash.cashRefunds).toBe(10);
    });
  });

  it('a card payment recorded from the panel does not inflate Day End expected cash', () => {
    const mockBase44 = {
      entities: {
        Order: { filter: async () => [paidCashOrder({ payment_method: 'card', created_date: IN_WINDOW })] },
        POSPriceOverride: { filter: async () => [] },
        Refund: { filter: async () => [] },
      },
    };
    return computeDayEnd(mockBase44, {
      vendorId: 'v1',
      now: new Date('2026-09-26T18:00:00-04:00'),
      timezone: TZ,
      currency: 'CAD',
    }).then((r) => {
      expect(r.cash.expectedCash).toBe(0);
      // It lands in the card bucket instead.
      const card = r.summary.payments.find((p) => p.key === 'card_stripe');
      expect(card.amount).toBe(25);
    });
  });

  it('the refunded list shows the refund reason, never the customer order note', () => {
    const order = {
      id: 'o1', order_number: 'O002', status: 'delivered',
      payment_method: 'card', payment_status: 'refunded',
      total_amount: 25, refund_total: 25, refund_status: 'full',
      notes: 'no onions', // the customer note — must NOT be reported as the refund reason
      created_date: IN_WINDOW,
    };
    const mockBase44 = {
      entities: {
        Order: { filter: async () => [order] },
        POSPriceOverride: { filter: async () => [] },
        Refund: { filter: async () => [
          { order_id: 'o1', reason: 'customer_requested', issued_at: IN_WINDOW },
        ] },
      },
    };
    return computeDayEnd(mockBase44, {
      vendorId: 'v1',
      now: new Date('2026-09-26T18:00:00-04:00'),
      timezone: TZ,
      currency: 'CAD',
    }).then((r) => {
      expect(r.summary.status.refundedList).toHaveLength(1);
      expect(r.summary.status.refundedList[0].reason).toBe('customer_requested');
    });
  });
});