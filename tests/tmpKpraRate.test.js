import { describe, it, expect } from 'vitest';
import { buildKpraPayload } from '../base44/shared/kpraReporting.ts';
import { kpraReceiptMeta, kpraBlockHtml, kpraDocLines } from '../src/lib/kpraReceipt.js';

const creds = { kpra_ntn: 'K1', kpra_pos_id: 'P1', kpra_key: 'SECRET' };
const order = (method) => ({
  id: 'abc123orderid', order_number: 'ORD-9',
  items: [{ menu_item_id: 'm1', name: 'Karahi', quantity: 1, price: 1000, subtotal: 1000 }],
  subtotal: 1000, discount_amount: 100, payment_method: method,
});

describe('KPRA single RIMS rate', () => {
  it('charges 5% on cash too, and still reports payment_mode 1', () => {
    const { payload } = buildKpraPayload(order('cash'), creds);
    expect(payload.tax_rate).toBe(5);
    expect(payload.tax_amount).toBe(45);
    expect(payload.total_amount).toBe(945);
    expect(payload.payment_mode).toBe(1);
  });

  it('charges the same 5% on card with payment_mode 2', () => {
    const { payload } = buildKpraPayload(order('card'), creds);
    expect(payload.tax_rate).toBe(5);
    expect(payload.payment_mode).toBe(2);
  });
});

describe('KPRA receipt block', () => {
  const reported = {
    tax_authority_used: 'kpra', tax_status: 'reported',
    tax_invoice_number: 'TXN-99881',
    tax_qr_payload: 'https://kpra.gov.pk/api/?pos_id=P1&invoice_no=abc123orderid',
  };

  it('prints the transaction id, the verification QR and the verify line', () => {
    const meta = kpraReceiptMeta(reported);
    expect(meta.invoiceNumber).toBe('TXN-99881');
    const html = kpraBlockHtml(meta);
    expect(html).toContain('TXN-99881');
    expect(html).toContain('Verify this invoice with KPRA.');
    expect(html).toContain(encodeURIComponent(reported.tax_qr_payload).replace(/%3A/g, '%3A'));
    expect(kpraDocLines(meta, 32).map((l) => l.text).join('\n')).toContain('KPRA Invoice: TXN-99881');
  });

  it('prints the provisional number while queued', () => {
    const meta = kpraReceiptMeta({
      tax_authority_used: 'kpra', tax_status: 'queued',
      tax_response: { provisional_ref: 'KPRA-P1-20261211-000003' },
    });
    expect(kpraBlockHtml(meta)).toContain('KPRA invoice pending.');
    expect(kpraDocLines(meta, 32).map((l) => l.text).join('\n')).toContain('KPRA-P1-20261211-000003');
  });

  it('prints nothing for another authority', () => {
    expect(kpraReceiptMeta({ tax_authority_used: 'srb', tax_status: 'reported' })).toBeNull();
  });
});