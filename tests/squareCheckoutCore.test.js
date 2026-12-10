// Unit tests for base44/shared/squareCheckoutCore.ts — the pure decision core
// behind Square ONLINE card payments. These encode the invariants the design
// depends on: the client never sets the amount, the idempotency key is derived
// from the order (double-submit cannot double-charge), a payment must prove
// COMPLETED at the right amount before the order releases, and orders paid
// THROUGH Square are never mirrored back into Square.

import { describe, it, expect } from 'vitest';
import {
  toMinor,
  chargeGuard,
  buildChargeRequest,
  verifySquareCharge,
  shouldMirrorPaidOrderToSquare,
  buildSquareRefundRequest,
  squareCheckoutAvailability,
} from '../base44/shared/squareCheckoutCore.ts';

const ORDER = {
  id: 'ord_123',
  order_number: '1001',
  total_amount: 24.99,
  payment_status: 'pending',
  status: 'awaiting_payment',
  payment_method: 'square',
};

const INTEGRATION = {
  status: 'connected',
  credentials: { access_token: 'tok', location_id: 'LOC_1' },
};

describe('toMinor', () => {
  it('uses 2 minor units for default currencies', () => {
    expect(toMinor(24.99, 'CAD')).toBe(2499);
  });
  it('uses 0 for zero-decimal currencies', () => {
    expect(toMinor(1500, 'JPY')).toBe(1500);
  });
  it('uses 3 for three-decimal currencies', () => {
    expect(toMinor(1.234, 'BHD')).toBe(1234);
  });
});

describe('chargeGuard', () => {
  it('allows a valid awaiting-payment order to charge', () => {
    expect(chargeGuard(ORDER)).toEqual({ ok: 'charge' });
  });
  it('refuses an already-paid order (double-submit guard)', () => {
    expect(chargeGuard({ ...ORDER, payment_status: 'paid' })).toEqual({ ok: 'already_paid' });
  });
  it('refuses a cancelled order', () => {
    expect(chargeGuard({ ...ORDER, status: 'cancelled' })).toEqual({ ok: 'cancelled' });
  });
  it('refuses an order with no positive total', () => {
    expect(chargeGuard({ ...ORDER, total_amount: 0 }).ok).toBe(false);
  });
});

describe('buildChargeRequest', () => {
  it('amount comes from the ORDER, never the client', () => {
    const req = buildChargeRequest(ORDER, INTEGRATION, 'CAD');
    expect(req.amount_money).toEqual({ amount: 2499, currency: 'CAD' });
  });
  it('idempotency key is derived from the order id — same order, same key', () => {
    const a = buildChargeRequest(ORDER, INTEGRATION, 'CAD');
    const b = buildChargeRequest(ORDER, INTEGRATION, 'CAD');
    expect(a.idempotency_key).toBe(b.idempotency_key);
    expect(a.idempotency_key).toContain(ORDER.id);
  });
  it('targets the vendor integration location', () => {
    expect(buildChargeRequest(ORDER, INTEGRATION, 'CAD').location_id).toBe('LOC_1');
  });
});

describe('verifySquareCharge', () => {
  it('accepts a COMPLETED payment at the expected amount', () => {
    const r = verifySquareCharge({ payment: { id: 'pay_1', status: 'COMPLETED', amount_money: { amount: 2499 } } }, 2499);
    expect(r).toEqual({ ok: true, paymentId: 'pay_1' });
  });
  it('rejects a non-COMPLETED payment', () => {
    expect(verifySquareCharge({ payment: { id: 'pay_1', status: 'PENDING' } }, 2499).ok).toBe(false);
  });
  it('rejects an amount mismatch before releasing the order', () => {
    const r = verifySquareCharge({ payment: { id: 'pay_1', status: 'COMPLETED', amount_money: { amount: 100 } } }, 2499);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/does not match/i);
  });
  it('rejects a missing payment record', () => {
    expect(verifySquareCharge({}, 2499).ok).toBe(false);
  });
});

describe('shouldMirrorPaidOrderToSquare', () => {
  it('mirrors paid orders from OTHER payment methods', () => {
    expect(shouldMirrorPaidOrderToSquare({ payment_status: 'paid', status: 'delivered', payment_method: 'stripe' })).toBe(true);
  });
  it('never mirrors an order PAID THROUGH Square (no double-counting)', () => {
    expect(shouldMirrorPaidOrderToSquare({ payment_status: 'paid', status: 'delivered', payment_method: 'square' })).toBe(false);
  });
  it('never mirrors unpaid or cancelled orders', () => {
    expect(shouldMirrorPaidOrderToSquare({ payment_status: 'pending', payment_method: 'cash' })).toBe(false);
    expect(shouldMirrorPaidOrderToSquare({ payment_status: 'paid', status: 'cancelled', payment_method: 'cash' })).toBe(false);
  });
});

describe('buildSquareRefundRequest', () => {
  it('keys on the order + refund position, targeting the stored payment', () => {
    const a = buildSquareRefundRequest(ORDER, 10, 'CAD', 0);
    const b = buildSquareRefundRequest(ORDER, 10, 'CAD', 0);
    expect(a.idempotency_key).toBe(b.idempotency_key);
    expect(a.payment_id).toBe(ORDER.payment_reference || undefined);
    expect(a.amount_money.amount).toBe(1000);
  });
  it('a second partial refund gets a different key', () => {
    expect(buildSquareRefundRequest(ORDER, 5, 'CAD', 10).idempotency_key)
      .not.toBe(buildSquareRefundRequest(ORDER, 5, 'CAD', 0).idempotency_key);
  });
});

describe('squareCheckoutAvailability', () => {
  it('requires a connected integration with a location', () => {
    expect(squareCheckoutAvailability(INTEGRATION)).toEqual({ available: true });
    expect(squareCheckoutAvailability(null).available).toBe(false);
    expect(squareCheckoutAvailability({ status: 'error' }).reason).toBe('not_connected');
    expect(squareCheckoutAvailability({ status: 'connected', credentials: {} }).reason).toBe('not_connected');
    expect(squareCheckoutAvailability({ status: 'connected', credentials: { access_token: 't' } }).reason).toBe('no_location');
  });
});