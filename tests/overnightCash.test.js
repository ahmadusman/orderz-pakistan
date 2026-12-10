import { describe, it, expect } from 'vitest';
import { hasOvernightCash, riderFloat } from '../base44/shared/cashCompute.ts';

// hasOvernightCash must agree with the canonical collected basis: expected
// counts what the rider actually COLLECTED (cashNet, not the order total) and
// returned counts settlement 'in' movements + write-offs only. A rider with
// cash_in_hand 0 (over-settled or never collected) must NOT be flagged.
describe('hasOvernightCash (unsettled-rider flag)', () => {
  const TZ = 'UTC';

  const order = (over) => ({
    created_date: over.created_date,
    delivery_rider_id: over.rider,
    payment_method: 'cash',
    status: over.status || 'delivered',
    payment_status: over.payment_status || 'pending',
    total_amount: over.total,
    amount_paid: over.paid, // undefined = legacy order without the field
    refund_total: 0,
  });

  it('does not flag an over-settled rider with no cash in hand', () => {
    const orders = [
      order({ created_date: '2026-09-28', rider: 'r1', total: 49.33, paid: 49.33 }),
      order({ created_date: '2026-09-26', rider: 'r1', total: 22.49, paid: 22.49 }),
      // Legacy orders: amount_paid missing + payment_status paid — totals inflate
      // the buggy computation but the collected basis counts only what came in.
      order({ created_date: '2026-09-20', rider: 'r1', total: 19.95, payment_status: 'paid' }),
      order({ created_date: '2026-09-26', rider: 'r1', total: 26.17, payment_status: 'paid' }),
    ];
    const movements = [
      { rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 49.33 },
      { rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 86.12 },
      { rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 48.66 },
      { rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 22.49 },
      { rider_id: 'r1', type: 'rider_settlement', direction: 'in', amount: 19.95 },
    ];
    expect(riderFloat('r1', orders, movements).outstanding).toBeLessThanOrEqual(0);
    expect(hasOvernightCash('r1', orders, movements, TZ)).toBe(false);
  });

  it('does not flag a rider whose legacy COD orders were never collected', () => {
    const orders = [
      order({ created_date: '2025-12-31', rider: 'r2', total: 12.89, payment_status: 'pending' }),
      order({ created_date: '2026-05-25', rider: 'r2', total: 18.46, payment_status: 'pending' }),
    ];
    expect(hasOvernightCash('r2', orders, [], TZ)).toBe(false);
  });

  it('flags a rider genuinely holding unsettled cash from a previous day', () => {
    const orders = [
      order({ created_date: '2026-09-28', rider: 'r3', total: 40, paid: 40 }),
    ];
    const movements = [{ rider_id: 'r3', type: 'rider_settlement', direction: 'in', amount: 10 }];
    expect(hasOvernightCash('r3', orders, movements, TZ)).toBe(true);
  });

  it('ignores today\'s collections and settlement-direction-out adjustments', () => {
    // ~1h ago: same UTC day as the test run regardless of the wall clock
    const todayIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const orders = [order({ created_date: todayIso, rider: 'r4', total: 30, paid: 30 })];
    const movements = [{ rider_id: 'r4', type: 'rider_settlement', direction: 'out', amount: 30 }];
    expect(hasOvernightCash('r4', orders, movements, TZ)).toBe(false);
  });
});