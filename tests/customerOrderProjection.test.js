import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { sanitizeOrderForCustomer } from '../base44/shared/customerOrderProjection.ts';

// Customers must never see vendor-internal order annotations. The Order
// entity's RLS read no longer grants a customer_user_id branch — customer
// surfaces read through getCustomerOrders, which applies this projection.

const order = {
  id: 'o1',
  vendor_id: 'vendor-1',
  order_number: 'W-1042',
  status: 'delivered',
  total_amount: 70,
  amount_paid: 50,
  items: [{ name: 'Biryani', quantity: 1, subtotal: 70 }],
  whatsapp_updates: [{ status: 'ready', opened_at: '2026-01-01T10:00:00Z', opened_by_name: 'Staff' }],
  voided_lines: [
    { line_id: 'l1', reason: 'burnt — remade', voided_by_name: 'Ahmed', voided_by_id: 'u9', voided_at: '2026-01-01T09:00:00Z' },
  ],
  cod_shortfall: {
    amount: 20,
    reason: 'customer paid short',
    note: 'argued over fees',
    recorded_by_id: 'u9',
    recorded_by_name: 'Ahmed',
    recorded_at: '2026-01-01T10:05:00Z',
  },
};

describe('sanitizeOrderForCustomer', () => {
  it('drops the WhatsApp outreach log entirely', () => {
    expect(sanitizeOrderForCustomer(order).whatsapp_updates).toBeUndefined();
  });

  it('strips void reasons and staff attribution, keeps the line fact', () => {
    const vl = sanitizeOrderForCustomer(order).voided_lines[0];
    expect(vl).toEqual({ line_id: 'l1', voided_at: '2026-01-01T09:00:00Z' });
  });

  it('strips shortfall reason/notes/attribution, keeps amount and time', () => {
    const cs = sanitizeOrderForCustomer(order).cod_shortfall;
    expect(cs).toEqual({ amount: 20, recorded_at: '2026-01-01T10:05:00Z' });
  });

  it('keeps everything the customer legitimately sees', () => {
    const clean = sanitizeOrderForCustomer(order);
    expect(clean.order_number).toBe('W-1042');
    expect(clean.total_amount).toBe(70);
    expect(clean.amount_paid).toBe(50);
    expect(clean.items[0].name).toBe('Biryani');
  });

  it('handles orders without the internal fields', () => {
    const clean = sanitizeOrderForCustomer({ id: 'o2', order_number: 'W-1' });
    expect(clean.voided_lines).toEqual([]);
    expect(clean.cod_shortfall).toBeUndefined();
    expect(clean.whatsapp_updates).toBeUndefined();
  });
});

describe('Order entity read policy', () => {
  const schema = JSON.parse(fs.readFileSync('base44/entities/Order.jsonc', 'utf8'));

  it('no longer grants customers a raw entity read', () => {
    const readBranches = schema.rls.read.$or.map((b) => JSON.stringify(b));
    expect(readBranches.some((b) => b.includes('customer_user_id'))).toBe(false);
    expect(readBranches.some((b) => b.includes('vendor_id'))).toBe(true);
  });

  it('keeps vendor+admin reads and the write policies intact', () => {
    expect(schema.rls.create.user_condition.role).toBe('admin');
    expect(JSON.stringify(schema.rls.update.$or)).toContain('vendor_id');
    expect(JSON.stringify(schema.rls.delete.$or)).toContain('vendor_id');
  });
});