import { describe, it, expect } from 'vitest';

// Strict-cash pins — cash means cash, strictly. One test per payment method
// asserting cash-only inclusion; card-on-delivery must never enter a rider
// float; and the three surfaces (cash card, Day End's cash line, dashboard
// cash KPI) must agree on a fixture containing every method.
//
// Each test loads the SAME pure module every surface runs (src/lib/cashCompute,
// the mirror of base44/shared/cashCompute.ts), so agreement here is agreement
// in the product.

import {
  paymentMethodKind, isPhysicalCash, cashNet, netCashSales, takeByKind,
  riderFloat, riderFloats, cashOnHand, expectedDrawerCash,
} from '@/lib/cashCompute';

const order = (method, over = {}) => ({
  payment_method: method,
  status: 'delivered',
  total_amount: 50,
  amount_paid: 50,
  refund_total: 0,
  ...over,
});

const CASH_METHODS = ['cash', 'cod', 'cash_on_delivery'];
const NON_CASH_METHODS = [
  'card', 'card_on_delivery', 'credit_card', 'card_terminal', 'moneris',
  'stripe', 'paypal', 'gift_card', 'giftcard', 'bank_transfer', 'bank',
  'bank_debit', 'sadapay', 'nayapay', 'keenu', 'other', 'unknown',
];

describe('defaults', () => {
  it('an order with no payment method reads as cash (the stored default)', () => {
    expect(paymentMethodKind(null)).toBe('cash');
    expect(netCashSales([order(null)])).toBe(50);
  });
});

describe('payment method → physical-cash mapping (one test per method)', () => {
  for (const m of CASH_METHODS) {
    it(`${m} counts as physical cash`, () => {
      expect(paymentMethodKind(m)).toBe('cash');
      expect(isPhysicalCash(m)).toBe(true);
      expect(netCashSales([order(m)])).toBe(50);
    });
  }

  for (const m of NON_CASH_METHODS) {
    it(`${m} is never cash`, () => {
      expect(isPhysicalCash(m)).toBe(false);
      expect(netCashSales([order(m)])).toBe(0);
      expect(cashNet(order(m))).toBe(0);
    });
  }

  it('a POS split counts only its recorded cash slice', () => {
    const o = order('split', { split_payment: { cash: 30, card: 20 } });
    expect(netCashSales([o])).toBe(30);
    const kinds = takeByKind([o]);
    expect(kinds.cash).toBe(30);
    expect(kinds.card).toBe(20);
  });
});

describe('rider floats are strictly physical cash', () => {
  it('a card-on-delivery order never appears in any rider float', () => {
    const o = order('card_on_delivery', { delivery_rider_id: 'r1' });
    const f = riderFloat('r1', [o], []);
    expect(f.expected).toBe(0);
    expect(f.deliveries).toBe(0);
    expect(f.outstanding).toBe(0);
    expect(riderFloats([{ id: 'r1', name: 'Rider' }], [o], [])[0].outstanding).toBe(0);
  });

  it('COD cash does appear in the rider float until settled', () => {
    const o = order('cod', { delivery_rider_id: 'r1' });
    const f = riderFloat('r1', [o], []);
    expect(f.expected).toBe(50);
    expect(f.outstanding).toBe(50);
    const settled = riderFloat('r1', [o], [
      { type: 'rider_settlement', direction: 'in', rider_id: 'r1', amount: 50 },
    ]);
    expect(settled.outstanding).toBe(0);
  });
});

describe('cash card, Day End cash line and dashboard cash KPI agree', () => {
  // Fixture containing EVERY payment method in one business day, all human
  // cash fully collected, the rider's COD fully settled.
  const movements = [
    { type: 'rider_settlement', direction: 'in', rider_id: 'r1', amount: 50 },
  ];
  const orders = [
    order('cash'),
    order('cod'),
    order('cash_on_delivery'),
    order('card'),
    order('credit_card'),
    order('card_on_delivery'),
    order('stripe'),
    order('paypal'),
    order('gift_card'),
    order('bank_transfer'),
    order('bank'),
    order('bank_debit'),
    order('sadapay'),
    order('nayapay'),
    order('keenu'),
    order('moneris'),
    order('other'),
    order('split', { split_payment: { cash: 30, card: 20 } }),
    // Rider's COD cash — fully settled back, so nothing is out with riders.
    order('cod', { delivery_rider_id: 'r1' }),
  ];
  // Physical cash: 3 counter cash orders + split cash slice + settled rider COD = 230.
  const CASH = 230;

  it('the cash-card headline equals Day End\'s expected cash line', () => {
    const drawer = expectedDrawerCash(orders, movements);
    expect(drawer.expected).toBe(CASH);
    expect(takeByKind(orders).cash).toBe(CASH);
  });

  it('the dashboard cash KPI produces the same number', () => {
    const kpi = cashOnHand([], movements, orders);
    expect(kpi.total).toBe(CASH);
    expect(kpi.tillCash).toBe(CASH); // floats fully settled → everything in the drawer
    expect(kpi.riderCash).toBe(0);
  });

  it('non-cash money stays in its own buckets, never in the cash figure', () => {
    const kinds = takeByKind(orders);
    // card + credit_card + card_on_delivery + moneris (50×4) + split card remainder (20)
    expect(kinds.card).toBe(220);
    // stripe, paypal, gift_card, bank_transfer, bank, bank_debit, sadapay, nayapay, keenu
    expect(kinds.online).toBe(450);
    expect(kinds.other).toBe(50);
  });

  it('an unsettled rider float reduces the drawer, not the take', () => {
    // Same fixture minus the settlement: the rider still holds 50.
    const drawer = expectedDrawerCash(orders, []);
    expect(drawer.cashTotal).toBe(CASH);
    expect(drawer.unreturned).toBe(50);
    expect(drawer.expected).toBe(CASH - 50);
  });
});