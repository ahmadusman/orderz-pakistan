import { describe, it, expect, vi, afterEach } from 'vitest';
import { reportOrderToBra, validateBraPayload } from '../base44/shared/braReporting.ts';

const order = {
  id: 'ord-abc-123', vendor_id: 'v1', order_number: 'ORD-1',
  customer_name: 'Ayesha', customer_cnic: '54400-1234567-1',
  items: [{ menu_item_id: 'm1', name: 'Karahi', quantity: 2, price: 500, subtotal: 1000 }],
  subtotal: 1000, discount_amount: 100, tax_amount: 36, payment_method: 'cash',
  created_date: '2026-12-10T12:00:00.000Z',
};

const creds = (over = {}) => ({
  bra_enabled: true, bra_mode: 'sandbox', bra_pos_id: 'POS9', bra_access_token: 'tok1234',
  bra_ntn: 'BRA-NTN', bra_business_name: 'Test Kitchen', bra_address: 'Quetta', ...over,
});

function fakeBase44(credentials) {
  const updates = [];
  return {
    updates,
    base44: {
      asServiceRole: {
        entities: {
          VendorPaymentCredentials: { filter: async () => (credentials ? [credentials] : []) },
          PublicVendorProfile: { filter: async () => [{ vendor_store_name: 'Test Kitchen' }] },
          Order: {
            update: async (id, patch) => { updates.push(patch); return patch; },
            count: async () => 1,
          },
        },
      },
    },
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('BRA payload', () => {
  it('passes its own local validation for a normal sale', () => {
    const payload = {
      POSID: 'POS9', USIN: 'ord-abc-123', DateTime: '2026-12-10T17:00:00',
      SellerNTN: 'BRA-NTN', SellerBusinessName: 'Test Kitchen', SellerAddress: 'Quetta',
      TotalBillAmount: 936, TotalSaleValue: 900, TotalTaxCharged: 36, TotalQuantity: 2, Discount: 100,
      Items: [{ ItemName: 'Karahi', PCTCode: '9801.2000', Quantity: 2, SaleValue: 1000, TaxCharged: 40, TotalAmount: 1040 }],
    };
    expect(validateBraPayload(payload)).toEqual([]);
  });

  it('lists what is wrong instead of sending it', () => {
    const errors = validateBraPayload({
      POSID: '', USIN: '', SellerNTN: '', SellerBusinessName: '', SellerAddress: '',
      TotalBillAmount: -5, TotalSaleValue: 0, TotalTaxCharged: 0, TotalQuantity: 0, Discount: 0,
      Items: [{ ItemName: '', PCTCode: '', Quantity: 0, SaleValue: 10, TaxCharged: 1, TotalAmount: 99 }],
    });
    expect(errors).toEqual(expect.arrayContaining([
      'POS ID is missing',
      'Invoice number is missing',
      'Seller NTN is missing',
      'Total bill amount cannot be negative',
      'Item 1: description is missing',
      'Item 1: classification code is missing',
      'Item 1: total does not equal value + tax',
    ]));
  });
});

describe('reportInvoiceToBRA', () => {
  it('posts once to PostData with our order id as the invoice number', async () => {
    const calls = [];
    vi.stubGlobal('fetch', async (url, init) => {
      calls.push({ url: String(url), auth: init.headers.Authorization, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ invoiceNumber: 'BRA-777' }), { status: 200 });
    });
    const { base44, updates } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, order);

    expect(res).toMatchObject({ status: 'reported', invoice_number: 'BRA-777' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://bra.gob.pk/ims/sandbox/api/Live/PostData');
    expect(calls[0].auth).toBe('Bearer tok1234');
    expect(calls[0].body.USIN).toBe('ord-abc-123');
    expect(calls[0].body.PaymentMode).toBe(1);
    expect(calls[0].body.BuyerName).toBe('Ayesha');
    expect(calls[0].body.BuyerCNIC).toBe('54400-1234567-1');
    expect(calls[0].body.TotalBillAmount).toBe(936);
    expect(calls[0].body.Items[0]).toMatchObject({ ItemName: 'Karahi', PCTCode: '9801.2000', Quantity: 2 });

    const final = updates[updates.length - 1];
    expect(final).toMatchObject({ tax_authority_used: 'bra', tax_status: 'reported', tax_invoice_number: 'BRA-777' });
    expect(final.tax_qr_payload).toBe('BRA|POS9|ord-abc-123|BRA-777|936.00|2026-12-10T17:00:00');
  });

  it('fails locally without any network call when the seller NTN is missing', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { base44, updates } = fakeBase44(creds({ bra_ntn: '' }));
    const res = await reportOrderToBra(base44, order);
    expect(res.status).toBe('failed');
    expect(res.stage).toBe('validation');
    expect(res.errors).toContain('Seller NTN is missing');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(updates[updates.length - 1].tax_status).toBe('failed');
  });

  it('returns early while BRA is switched off', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { base44, updates } = fakeBase44(creds({ bra_enabled: false }));
    const res = await reportOrderToBra(base44, order);
    expect(res).toMatchObject({ status: 'not_sent', skipped: true, reason: 'bra_disabled' });
    expect(updates).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('queues with a provisional number when BRA is unreachable', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('ECONNRESET'); });
    const { base44, updates } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, order);
    expect(res.status).toBe('queued');
    expect(res.provisional_ref).toContain('BRA-BRA-NTN-POS9');
    expect(updates[updates.length - 1].tax_status).toBe('queued');
  });

  it('never resends an order that already has a BRA invoice number', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { base44 } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, { ...order, tax_authority_used: 'bra', tax_status: 'reported', tax_invoice_number: 'BRA-1' });
    expect(res).toMatchObject({ status: 'reported', skipped: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});