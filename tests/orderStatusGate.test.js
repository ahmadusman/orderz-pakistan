import { describe, it, expect } from 'vitest';

// Rider gate pins — block at out_for_delivery, backstop at delivered,
// self-fulfilled delivery only, aggregator orders exempt.

import { riderGate, GATED_STATUSES } from '@/lib/orderStatusGate';

const order = (o = {}) => ({
  id: 'o1', order_number: 'O1', delivery_type: 'delivery', source: 'web_menu', ...o,
});

describe('rider gate — block at out_for_delivery, backstop at delivered', () => {
  it('blocks both gated statuses for a riderless self-fulfilled delivery', () => {
    expect(GATED_STATUSES).toEqual(['out_for_delivery', 'delivered']);
    expect(riderGate(order(), 'out_for_delivery', [])).toMatchObject({ code: 'rider_required' });
    expect(riderGate(order(), 'delivered', [])).toMatchObject({ code: 'rider_required' });
  });

  it('allows non-gated statuses for the same order', () => {
    expect(riderGate(order(), 'ready', [])).toBeNull();
    expect(riderGate(order(), 'preparing', [])).toBeNull();
  });

  it('allows once a rider is on record — order field or active in-house dispatch', () => {
    expect(riderGate(order({ delivery_rider_id: 'r1' }), 'out_for_delivery', [])).toBeNull();
    expect(riderGate(order(), 'delivered', [{ partner: 'in_house', rider_id: 'r1', status: 'dispatched' }])).toBeNull();
  });

  it('exempts pickups, dine-in, counter sales, and aggregator orders', () => {
    expect(riderGate(order({ delivery_type: 'pickup' }), 'delivered', [])).toBeNull();
    expect(riderGate(order({ delivery_type: 'dine_in' }), 'delivered', [])).toBeNull();
    expect(riderGate(order({ delivery_type: 'counter' }), 'delivered', [])).toBeNull();
    expect(riderGate(order({ source: 'aggregator', aggregator_platform: 'ubereats' }), 'out_for_delivery', [])).toBeNull();
  });

  it('exempts orders with a live external courier (Uber Direct) — not dead dispatches', () => {
    expect(riderGate(order(), 'delivered', [{ partner: 'uber_direct', status: 'dispatched' }])).toBeNull();
    expect(riderGate(order(), 'delivered', [{ partner: 'uber_direct', status: 'cancelled' }])).toMatchObject({ code: 'rider_required' });
    expect(riderGate(order(), 'delivered', [{ partner: 'uber_direct', status: 'failed' }])).toMatchObject({ code: 'rider_required' });
  });

  it('gates legacy records whose delivery type lives on order_type', () => {
    expect(riderGate(order({ delivery_type: null, order_type: 'delivery' }), 'out_for_delivery', [])).toMatchObject({ code: 'rider_required' });
  });
});