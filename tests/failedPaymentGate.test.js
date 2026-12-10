import { describe, it, expect } from 'vitest';
import fs from 'fs';

import { failedPaymentWorkGate, WORK_FORWARD_STATUSES } from '../base44/shared/cardPending.ts';
import { workState } from '../src/lib/paymentBadge.js';
import { buildQueueFilter } from '../base44/shared/queueDisplay.ts';

const failed = { id: 'o1', status: 'pending', payment_status: 'failed', payment_method: 'card' };

// The clause mirrors kitchenPaymentQueryClause (base44/shared/cardPending.ts):
// settled of any method, or unpaid cash-family. A failed order matches neither.
const matchesClause = (order, clause) =>
  (clause.$or || []).some((c) => {
    if (c.payment_method?.$in) return c.payment_method.$in.includes(String(order.payment_method || '').toLowerCase());
    if (c.payment_status?.$in) return c.payment_status.$in.includes(String(order.payment_status || 'pending'));
    return false;
  });

describe('failedPaymentWorkGate — the server-side forward-move block', () => {
  it('refuses EVERY forward move of a failed order', () => {
    for (const s of WORK_FORWARD_STATUSES) {
      expect(failedPaymentWorkGate(failed, s)?.code).toBe('payment_failed_ack_required');
    }
  });

  it('still allows cancelling a failed order', () => {
    expect(failedPaymentWorkGate(failed, 'cancelled')).toBeNull();
  });

  it('does not touch cash-family unpaid or settled orders', () => {
    expect(failedPaymentWorkGate({ payment_status: 'pending', payment_method: 'cash' }, 'confirmed')).toBeNull();
    expect(failedPaymentWorkGate({ payment_status: 'pending', payment_method: 'card_on_delivery' }, 'preparing')).toBeNull();
    expect(failedPaymentWorkGate({ payment_status: 'paid' }, 'confirmed')).toBeNull();
  });

  it('the canonical status writers both call the gate', () => {
    const upd = fs.readFileSync('base44/functions/updateOrderStatus/entry.ts', 'utf8');
    expect(upd).toMatch(/failedPaymentWorkGate\(order, status/);
    const pos = fs.readFileSync('base44/functions/managePOSTerminal/entry.ts', 'utf8');
    expect(pos).toMatch(/failedPaymentWorkGate\(order, status/);
  });

  it('workState (the frontend decision) agrees with the server gate — parity', () => {
    expect(workState(failed).workable).toBe(false);
    expect(workState({ ...failed, payment_status: 'pending' }).workable).toBe(true);
    expect(workState({ payment_status: 'pending', payment_method: 'cash' }).workable).toBe(true);
    expect(workState({ ...failed, payment_status: 'paid' }).workable).toBe(true);
  });
});

describe('lobby token board — same payment visibility as the kitchen', () => {
  it('buildQueueFilter excludes failed and card-pending orders via the shared clause', () => {
    const f = buildQueueFilter('vendorA');
    expect(f.$or).toEqual([
      { payment_method: { $in: ['cash', 'card_on_delivery', 'bank_transfer'] } },
      { payment_status: { $in: ['paid', 'partial', 'refunded'] } },
    ]);
  });

  it('a failed order matches neither clause — its token never sits on the board', () => {
    const f = buildQueueFilter('vendorA');
    expect(matchesClause(failed, f)).toBe(false);
    expect(matchesClause({ payment_status: 'pending', payment_method: 'cash' }, f)).toBe(true);
    expect(matchesClause({ payment_status: 'pending', payment_method: 'card' }, f)).toBe(false);
    expect(matchesClause({ payment_status: 'paid', payment_method: 'card' }, f)).toBe(true);
  });
});