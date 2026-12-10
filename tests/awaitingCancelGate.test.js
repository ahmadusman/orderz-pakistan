import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { awaitingPaymentStatusGate } from '../base44/shared/awaitingPayment.ts';

const awaiting = { status: 'awaiting_payment', amount_paid: 0, payment_status: 'pending' };

describe('awaiting_payment status gate', () => {
  it('allows → cancelled when unpaid and a reason is given', () => {
    expect(awaitingPaymentStatusGate(awaiting, 'cancelled', 'online_payment_not_completed')).toBeNull();
  });
  it('requires a cancellation reason', () => {
    expect(awaitingPaymentStatusGate(awaiting, 'cancelled', '')?.code).toBe('cancellation_reason_required');
  });
  it('refuses cancelling when money was collected', () => {
    expect(awaitingPaymentStatusGate({ ...awaiting, amount_paid: 10 }, 'cancelled', 'x')?.code).toBe('paid_refund_instead');
    expect(awaitingPaymentStatusGate({ ...awaiting, payment_status: 'paid' }, 'cancelled', 'x')?.code).toBe('paid_refund_instead');
  });
  it('refuses every other transition out of awaiting_payment', () => {
    for (const s of ['pending', 'scheduled', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered']) {
      expect(awaitingPaymentStatusGate(awaiting, s, 'x')?.code).toBe('awaiting_payment_promotion_reserved');
    }
  });
  it('does not touch orders in any other status', () => {
    expect(awaitingPaymentStatusGate({ status: 'pending' }, 'cancelled')).toBeNull();
  });
  it('the vendor cancel routes through updateOrderStatus, not a direct write', () => {
    const fn = fs.readFileSync('base44/functions/updateOrderStatus/entry.ts', 'utf8');
    expect(fn).toMatch(/awaitingPaymentStatusGate\(order, status/);
  });
});