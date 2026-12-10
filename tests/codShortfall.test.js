import { describe, it, expect } from 'vitest';

// COD short-collection money model. THE PIN: a rider must never carry a
// balance for money a customer didn't hand over. On a $700 order where the
// rider collects $500:
//   - the order is PARTIALLY paid (amount_paid = 500, payment_status partial)
//   - the $200 gap is recorded on the ORDER (cod_shortfall), never the rider
//   - the rider's float is exactly $500 — what they collected
//   - refunds cap at $500, never $700
//   - Day End expected cash, cash revenue and revenue all reflect $500
// These tests load the SAME pure modules the surfaces run (cashCompute,
// orderIssues, revenue, opsMoney, panelVisibility), so agreement here is
// agreement in the product — the same modules Day End's computeDayEnd calls.

import {
  cashNet, netCashSales, riderFloat, riderFloats, sessionExpected,
  amountPaidOf, derivePaymentStatus,
} from '@/lib/cashCompute';
import { computePartialRefund } from '@/lib/orderIssues';
import { orderNetContribution, computeRevenue } from '@/lib/revenue';
import * as serverRevenue from '../base44/shared/revenue.ts';
import { moneyDue, codCollectionPayload } from '@/lib/opsMoney';
import { showRefund } from '@/lib/panelVisibility';

const NOW = '2026-09-26T12:00:00-04:00';

// $700 COD order, rider collected $500 at the door, reason recorded.
const SHORT = {
  id: 'o1', order_number: 'O700', status: 'delivered',
  payment_method: 'cod', payment_status: 'partial',
  total_amount: 700, amount_paid: 500, refund_total: 0,
  created_date: NOW, delivery_rider_id: 'r1',
  cod_shortfall: { amount: 200, reason: 'Customer short of cash' },
};

describe('payment_status derives from amount_paid, never a flag', () => {
  it('0 → pending, short → partial, ≥ total → paid', () => {
    expect(derivePaymentStatus(0, 700)).toBe('pending');
    expect(derivePaymentStatus(500, 700)).toBe('partial');
    expect(derivePaymentStatus(700, 700)).toBe('paid');
    expect(derivePaymentStatus(800, 700)).toBe('paid');
  });

  it('amountPaidOf reads amount_paid, with a legacy payment_status fallback', () => {
    expect(amountPaidOf(SHORT)).toBe(500);
    expect(amountPaidOf({ total_amount: 700, payment_status: 'paid' })).toBe(700);
    expect(amountPaidOf({ total_amount: 700, payment_status: 'pending' })).toBe(0);
  });
});

describe('short COD collection: rider float equals what was collected', () => {
  it('cashNet counts only the collected amount', () => {
    expect(cashNet(SHORT)).toBe(500);
  });

  it('the rider owes exactly $500 — the $200 customer gap is never on the rider', () => {
    const beforeDeposit = riderFloat('r1', [SHORT], []);
    expect(beforeDeposit.expected).toBe(500);
    expect(beforeDeposit.outstanding).toBe(500);
    expect(beforeDeposit.outstanding).not.toBe(700);
  });

  it('after the rider deposits the $500, the float is settled', () => {
    const movements = [{ rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 500 }];
    const after = riderFloat('r1', [SHORT], movements);
    expect(after.outstanding).toBe(0);
  });

  it('a refund while the rider still holds the cash never double-deducts', () => {
    // Refund of the collected $500, rider hands it straight back to the
    // customer: cashNet already nets the refund inside `expected`, and the
    // refund path's rider_settlement 'out' adjustment must NOT count as
    // "returned" again — that would push the rider's float to −500.
    const refunded = { ...SHORT, refund_total: 500 };
    const movements = [{ rider_id: 'r1', type: 'rider_settlement', direction: 'out', amount: 500 }];
    const f = riderFloat('r1', [refunded], movements);
    expect(f.expected).toBe(0);      // 500 collected − 500 refunded
    expect(f.returned).toBe(0);      // the 'out' adjustment is not a deposit
    expect(f.outstanding).toBe(0);   // never −500, never the customer's $200
  });
});

describe('refunds cap at what was collected, never the order total', () => {
  it('a custom refund above the collected amount is capped at $500', () => {
    const breakdown = computePartialRefund(SHORT, [], 700);
    expect(breakdown.amount).toBe(500);
    expect(breakdown.maxRefundable).toBe(500);
  });

  it('an item-selected refund of the whole order is capped at the collected amount', () => {
    const withItems = { ...SHORT, subtotal: 700, items: [{ menu_item_id: 'a', name: 'Feast', subtotal: 700 }] };
    const breakdown = computePartialRefund(withItems, ['a'], undefined);
    expect(breakdown.maxRefundable).toBe(500);
    expect(breakdown.amount).toBe(500); // $700 selected, capped at the $500 that came in
  });

  it('legacy fully-paid orders still cap at the total', () => {
    const legacy = { ...SHORT, amount_paid: undefined, payment_status: 'paid', cod_shortfall: undefined };
    expect(computePartialRefund(legacy, [], 999).amount).toBe(700);
  });

  it('a partially-paid order is refundable in the panel and shows the real due', () => {
    expect(showRefund(SHORT)).toBe(true);
    const { paid, due } = moneyDue(SHORT);
    expect(paid).toBe(500);
    expect(due).toBe(200);
  });
});

describe('Day End expected cash for the short-collection case ($500 of $700)', () => {
  it('the Day End cash basis counts $500 collected', () => {
    expect(netCashSales([SHORT])).toBe(500);
  });

  it('expected cash = cash collected − unreturned rider cash', () => {
    // Day End: expectedCash = cashOrderTotal − unreturnedRiderCash.
    const cashOrderTotal = netCashSales([SHORT]);
    const unreturnedBefore = riderFloats([{ id: 'r1', name: 'Rider' }], [SHORT], []).find((r) => r.id === 'r1').outstanding;
    expect(cashOrderTotal - unreturnedBefore).toBe(0); // rider still holds the $500

    const afterDeposit = [{ rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 500 }];
    const unreturnedAfter = riderFloats([{ id: 'r1', name: 'Rider' }], [SHORT], afterDeposit).find((r) => r.id === 'r1').outstanding;
    expect(cashOrderTotal - unreturnedAfter).toBe(500); // deposited into the till
  });

  it('the drawer is not shorted by the $200: the shortfall posts as an explicit payout', () => {
    // sessionExpected counts the order GROSS in auto cash sales; the server
    // posts the $200 as a cod_shortfall payout so drawer variance stays 0.
    const session = { id: 's1', opened_at: '2026-09-26T09:00:00-04:00', status: 'open', opening_float: 0 };
    const cashOrder = { ...SHORT, payment_method: 'cash' };
    const shortfallMovement = { session_id: 's1', type: 'payout', direction: 'out', amount: 200 };
    const res = sessionExpected(session, [shortfallMovement], [cashOrder], [session]);
    expect(res.autoCashSales).toBe(700);   // gross, by design
    expect(res.manualOut).toBe(200);      // the explicit shortfall line
    expect(res.expected).toBe(500);       // what the drawer should hold — no phantom −200 variance
  });
});

describe('revenue reflects what was collected', () => {
  it('the short order contributes $500, with the $200 as its own deduction', () => {
    expect(orderNetContribution(SHORT)).toBe(500);
    const rev = computeRevenue([SHORT]);
    expect(rev.gross).toBe(700);
    expect(rev.refundsDeducted).toBe(0);
    expect(rev.shortfallDeducted).toBe(200);
    expect(rev.net).toBe(500);
  });

  it('ordinary pending orders (no shortfall record) still count as expected revenue', () => {
    const pending = { ...SHORT, amount_paid: 0, payment_status: 'pending', cod_shortfall: undefined };
    expect(orderNetContribution(pending)).toBe(700);
  });
});

describe('COD collection payload carries the shortfall reason', () => {
  it('a short collection includes shortfall_reason; a full one does not', () => {
    expect(codCollectionPayload('d1', 500, 'Customer short of cash')).toEqual({
      action: 'mark_delivered',
      dispatch_id: 'd1',
      cash_collected: true,
      cash_amount: 500,
      shortfall_reason: 'Customer short of cash',
    });
    expect(codCollectionPayload('d1', 700)).toEqual({
      action: 'mark_delivered',
      dispatch_id: 'd1',
      cash_collected: true,
      cash_amount: 700,
    });
  });
});

// SERVER-COPY PARITY — the revenue rules above also live server-side
// (base44/shared/revenue.ts); both copies must agree on the short case.
describe('server revenue copy agrees on the short-collection case', () => {
  it('orderNetContribution and computeRevenue parity ($700 total, $500 net, $200 shortfall)', () => {
    expect(serverRevenue.orderNetContribution(SHORT)).toBe(orderNetContribution(SHORT));
    expect(serverRevenue.computeRevenue([SHORT])).toEqual(computeRevenue([SHORT]));
  });
});