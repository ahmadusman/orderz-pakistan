import { describe, it, expect } from 'vitest';
import { buildKpraPayload, kpraQrUrl } from '../base44/shared/kpraReporting.ts';

const creds = { kpra_ntn: 'K1', kpra_pos_id: 'P1', kpra_key: 'SECRET' };
const order = (method) => ({
  id: 'abc123orderid', order_number: 'ORD-9',
  items: [{ menu_item_id: 'm1', name: 'Karahi', quantity: 1, price: 1000, subtotal: 1000 }],
  subtotal: 1000, discount_amount: 100, payment_method: method,
});

describe('KPRA payload', () => {
  it('uses the order id as invoice_no and the KPRA field names', () => {
    const { payload } = buildKpraPayload(order('cash'), creds);
    expect(Object.keys(payload).sort()).toEqual(
      ['amount', 'date_time', 'invoice_no', 'key', 'ntn', 'payment_mode', 'pos_id', 'tax_amount', 'tax_rate', 'total_amount'].sort(),
    );
    expect(payload.invoice_no).toBe('abc123orderid');
    expect(payload.invoice_no.length).toBeLessThanOrEqual(50);
    expect(payload.amount).toBe(900);
    expect(payload.tax_rate).toBe(15);
    expect(payload.tax_amount).toBe(135);
    expect(payload.total_amount).toBe(1035);
    expect(payload.payment_mode).toBe(1);
    expect(payload.date_time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  it('charges 5% and payment_mode 2 on digital payments', () => {
    const { payload } = buildKpraPayload(order('card'), creds);
    expect(payload.tax_rate).toBe(5);
    expect(payload.payment_mode).toBe(2);
    expect(payload.tax_amount).toBe(45);
    expect(payload.total_amount).toBe(945);
  });

  it('builds the verification QR url', () => {
    expect(kpraQrUrl('P1', 'abc123')).toBe('https://kpra.gov.pk/api/?pos_id=P1&invoice_no=abc123');
  });
});