import { describe, it, expect } from 'vitest';
import { paymentBadge, CASH_FAMILY_METHODS } from '@/lib/paymentBadge';

// The payment badge is the ONE label staff read on every order row and in
// the panel's Money tab. The rules it must never break:
//  - a declined card charge ('failed') is unmistakable and NEVER reads as a
//    cash order waiting to be collected;
//  - cash-family methods (cash / card on delivery / bank transfer) are
//    legitimately unpaid — 'Awaiting cash', normal flow;
//  - every other unpaid order is an online card charge not yet completed.

describe('paymentBadge', () => {
  it('paid reads Paid', () => {
    const b = paymentBadge({ payment_status: 'paid', payment_method: 'cash' });
    expect(b.label).toBe('Paid');
    expect(b.isFailed).toBe(false);
  });

  it('a declined charge reads Payment failed and is unmistakable', () => {
    const b = paymentBadge({ payment_status: 'failed', payment_method: 'square' });
    expect(b.label).toBe('Payment failed');
    expect(b.isFailed).toBe(true);
    expect(b.cls).toContain('vd-danger');
  });

  it('cash-family unpaid reads Awaiting cash — the normal flow', () => {
    for (const pm of CASH_FAMILY_METHODS) {
      const b = paymentBadge({ payment_status: 'pending', payment_method: pm });
      expect(b.label).toBe('Awaiting cash');
      expect(b.isFailed).toBe(false);
    }
  });

  it('other unpaid methods read Card payment pending', () => {
    const b = paymentBadge({ payment_status: 'pending', payment_method: 'square' });
    expect(b.label).toBe('Card payment pending');
    expect(b.isFailed).toBe(false);
  });

  it('partial and refunded read their own labels', () => {
    expect(paymentBadge({ payment_status: 'partial', payment_method: 'cash' }).label).toBe('Partially paid');
    expect(paymentBadge({ payment_status: 'refunded', payment_method: 'cash' }).label).toBe('Refunded');
  });

  it('legacy orders with no payment fields read as unpaid cash', () => {
    const b = paymentBadge({});
    expect(b.label).toBe('Awaiting cash');
    expect(b.isFailed).toBe(false);
  });

  it('method matching is case-insensitive and never throws on junk', () => {
    expect(paymentBadge({ payment_status: 'pending', payment_method: 'CASH' }).label).toBe('Awaiting cash');
    expect(paymentBadge(null).label).toBe('Awaiting cash');
  });
});