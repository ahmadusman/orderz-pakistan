import { describe, it, expect } from 'vitest';
import {
  buildQueueFilter,
  projectQueueToken,
  QUEUE_SOURCES,
  QUEUE_STATUSES,
} from '../base44/shared/queueDisplay.ts';

// getQueueDisplay backs a wall-mounted token board visible to everyone in the
// restaurant. These tests pin the two security guarantees:
//   1. The projection returns only the permitted display fields and never
//      customer PII, item detail, or totals.
//   2. The query scopes strictly to the requested vendor (cross-vendor orders
//      can never appear on another store's board).

describe('projectQueueToken', () => {
  it('returns only the permitted display fields', () => {
    const order = {
      id: 'ord_1',
      order_token: 'K001',
      order_number: 'ORD-ABC',
      status: 'ready',
      order_source: 'kiosk',
      table_number: 'T5',
      created_date: '2026-08-14T02:00:00.000Z',
      // PII / sensitive fields that must NOT survive the projection:
      customer_name: 'Alice Example',
      customer_phone: '+15555550100',
      customer_address: '12 Secret St',
      customer_user_id: 'usr_x',
      customer_fcm_token: 'fcm_token',
      items: [{ name: 'Burger', quantity: 1, price: 9.5 }],
      subtotal: 9.5,
      total_amount: 10.5,
      delivery_fee: 1,
      notes: 'extra pickles',
      payment_method: 'cash',
      payment_reference: 'pi_123',
    };

    const p = projectQueueToken(order);

    expect(p).toEqual({
      id: 'ord_1',
      order_token: 'K001',
      order_number: 'ORD-ABC',
      status: 'ready',
      order_source: 'kiosk',
      table_number: 'T5',
      created_date: '2026-08-14T02:00:00.000Z',
    });
  });

  it('never leaks customer PII, item detail, or totals', () => {
    const p = projectQueueToken({
      id: 'ord_1',
      customer_name: 'Alice',
      customer_phone: '+1',
      customer_address: 'secret',
      customer_user_id: 'usr_x',
      customer_fcm_token: 'fcm',
      items: [{ name: 'x' }],
      subtotal: 9.5,
      total_amount: 10.5,
      delivery_fee: 1,
      notes: 'private',
      payment_method: 'cash',
      payment_reference: 'pi_1',
    });

    const forbidden = [
      'customer_name',
      'customer_phone',
      'customer_address',
      'customer_user_id',
      'customer_fcm_token',
      'items',
      'subtotal',
      'total_amount',
      'delivery_fee',
      'notes',
      'payment_method',
      'payment_reference',
    ];
    for (const key of forbidden) {
      expect(p).not.toHaveProperty(key);
    }
  });

  it('handles missing fields gracefully (no throw)', () => {
    expect(projectQueueToken(null)).toEqual({});
    expect(projectQueueToken({ id: 'ord_2' })).toEqual({ id: 'ord_2' });
  });
});

describe('buildQueueFilter — vendor scoping', () => {
  it('scopes the query strictly to the requested vendor', () => {
    const f = buildQueueFilter('vendorA');
    expect(f.vendor_id).toBe('vendorA');
    expect(f.order_source.$in).toEqual([...QUEUE_SOURCES]);
    expect(f.status.$in).toEqual([...QUEUE_STATUSES]);
  });

  it('never uses a broad/empty vendor match that could leak across stores', () => {
    const f = buildQueueFilter('vendorB');
    // vendor_id must be a single concrete id, never undefined / null / {}.
    expect(f.vendor_id).toBe('vendorB');
    expect(typeof f.vendor_id).toBe('string');
    expect(f.vendor_id.length).toBeGreaterThan(0);
  });

  it('excludes delivered/cancelled and includes online orders in the sources', () => {
    const f = buildQueueFilter('vendorA');
    expect(f.status.$in).not.toContain('delivered');
    expect(f.status.$in).not.toContain('cancelled');
    // Online pickup orders carry tokens too — they were missing from the
    // board (round-2 regression), so the source list must include them.
    expect(f.order_source.$in).toContain('online');
    expect(f.order_source.$in).toEqual(
      expect.arrayContaining(['counter', 'kiosk', 'table'])
    );
  });
});