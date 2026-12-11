import { describe, it, expect } from 'vitest';
import { buildKpraPayload, kpraRate } from '../base44/shared/kpraReporting.ts';

const creds = { kpra_ntn: 'K123456', kpra_pos_id: 'K123456', kpra_key: 'SECRETKEY' };
const order = {
  order_number: 'KP-1', subtotal: 1000, discount_amount: 0, tax_amount: 50, total_amount: 1050,
  payment_method: 'card', created_date: '2026-04-02T07:12:12.000Z',
  items: [{ name: 'Chapli Kabab', quantity: 2, price: 500, subtotal: 1000 }],
};

describe('KPRA payload', () => {
  it('charges 5% on digital and 15% on cash', () => {
    const card = buildKpraPayload(order, creds);
    expect(card.rate).toBe(5);
    expect(card.payload).toMatchObject({
      ntn: 'K123456', pos_id: 'K123456', key: 'SECRETKEY', invoice_no: 'KP-1',
      amount: 1000, tax_rate: 5, tax_amount: 50, total_amount: 1050,
      date_time: '2026-04-02 12:12:12', payment_mode: 2,
    });
    const cash = buildKpraPayload({ ...order, payment_method: 'cash' }, creds);
    expect(cash.rate).toBe(15);
    expect(cash.payload.tax_amount).toBe(150);
    expect(cash.payload.total_amount).toBe(1150);
    expect(cash.payload.payment_mode).toBe(1);
    expect(kpraRate('raast')).toBe(5);
  });

  it('taxes the discounted base and skips voided lines', () => {
    const built = buildKpraPayload({
      ...order, discount_amount: 100,
      voided_lines: [{ line_id: 'L2' }],
      items: [
        { line_id: 'L1', name: 'A', quantity: 1, price: 1000, subtotal: 1000 },
        { line_id: 'L2', name: 'B', quantity: 1, price: 500, subtotal: 500 },
      ],
    }, creds);
    expect(built.payload.amount).toBe(900);
    expect(built.payload.tax_amount).toBe(45);
    expect(built.lineCount).toBe(1);
  });

  it('omits ntn when the vendor has not supplied one', () => {
    const built = buildKpraPayload(order, { ...creds, kpra_ntn: '' });
    expect(built.payload).not.toHaveProperty('ntn');
  });
});