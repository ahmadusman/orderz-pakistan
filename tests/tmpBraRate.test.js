import { describe, it, expect } from 'vitest';
import { resolveTaxRate as serverRate, TAX_AUTHORITIES as SERVER } from '../base44/shared/taxAuthority.ts';
import { resolveTaxRate as clientRate, vendorTaxFor, TAX_AUTHORITIES as CLIENT } from '../src/lib/taxAuthority';
import { braReceiptMeta, braDocLines } from '../src/lib/braReceipt';

describe('BRA rate', () => {
  it('charges 4% for a BRA-integrated outlet and 8% otherwise, cash and card alike', () => {
    for (const rate of [serverRate, clientRate]) {
      expect(rate('bra', 'card', { bra_enabled: true })).toBe(4);
      expect(rate('bra', 'cash', { bra_enabled: true })).toBe(4);
      expect(rate('bra', 'card', { bra_enabled: false })).toBe(8);
      expect(rate('bra', 'cash', { bra_enabled: false })).toBe(8);
      expect(rate('bra', 'cash', null)).toBe(8);
    }
    expect(SERVER.bra).toMatchObject({ digital_rate: 8, cash_rate: 8 });
    expect(CLIENT.bra).toMatchObject({ digital_rate: 8, cash_rate: 8 });
  });

  it('shows the rate on the customer bill', () => {
    const profile = { bra: { enabled: true }, vendor_tax: { name: 'Tax', percentage: 0 } };
    expect(vendorTaxFor(profile, 'card')).toEqual({ rate: 4, label: 'BRA sales tax (4%)' });
    const off = { tax_authority: 'bra', bra: { enabled: false }, vendor_tax: { name: 'Tax', percentage: 0 } };
    expect(vendorTaxFor(off, 'cash')).toEqual({ rate: 8, label: 'BRA sales tax (8%)' });
  });
});

describe('BRA receipt block', () => {
  const reported = {
    tax_authority_used: 'bra', tax_status: 'reported', tax_invoice_number: 'BRA-777',
    tax_qr_payload: 'BRA|POS9|ord-1|BRA-777|936.00|2026-12-10T17:00:00',
  };

  it('prints the invoice number, the QR payload and the BRA verify line', () => {
    const meta = braReceiptMeta(reported);
    expect(meta).toEqual({
      status: 'reported', invoiceNumber: 'BRA-777',
      qrPayload: 'BRA|POS9|ord-1|BRA-777|936.00|2026-12-10T17:00:00',
    });
    const lines = braDocLines(meta, 48);
    expect(lines[1]).toMatchObject({ text: 'BRA Invoice: BRA-777', bra: true });
    expect(lines[2]).toMatchObject({ text: 'Verify this invoice with BRA.' });
  });

  it('prints the provisional number and a pending line while queued', () => {
    const meta = braReceiptMeta({
      tax_authority_used: 'bra', tax_status: 'queued',
      tax_response: { provisional_ref: 'BRA-NTN-POS9-123' },
    });
    const lines = braDocLines(meta, 48);
    expect(lines[1].text).toBe('BRA pending: BRA-NTN-POS9-123');
    expect(lines[2].text).toBe('BRA invoice pending.');
  });

  it('prints nothing for other authorities or an unreported sale', () => {
    expect(braReceiptMeta({ tax_authority_used: 'srb', tax_status: 'reported', tax_invoice_number: 'X' })).toBeNull();
    expect(braReceiptMeta({ tax_authority_used: 'bra', tax_status: 'failed' })).toBeNull();
  });
});