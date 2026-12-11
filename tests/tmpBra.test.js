import { describe, it, expect, vi, afterEach } from 'vitest';
import { reportOrderToBra } from '../base44/shared/braReporting.ts';
import { TAX_DRIVERS, defaultAuthorityForProvince } from '../base44/shared/taxAuthority.ts';

const order = {
  id: 'ord1', vendor_id: 'v1', order_number: 'ORD-1',
  items: [{ menu_item_id: 'm1', name: 'Karahi', quantity: 1, price: 1000, subtotal: 1000 }],
  subtotal: 1000, discount_amount: 0, tax_amount: 40, payment_method: 'card',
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

describe('BRA driver', () => {
  it('is registered with the dispatcher and Balochistan defaults to it', () => {
    expect(TAX_DRIVERS.bra.id).toBe('reportInvoiceToBRA');
    expect(defaultAuthorityForProvince('Balochistan')).toBe('bra');
  });

  it('does nothing while the vendor has BRA switched off', async () => {
    const { base44, updates } = fakeBase44(creds({ bra_enabled: false }));
    const res = await reportOrderToBra(base44, order);
    expect(res).toMatchObject({ status: 'not_sent', skipped: true, reason: 'bra_disabled' });
    expect(updates).toHaveLength(0);
  });

  it('validates, posts, and stores the fiscal number and QR', async () => {
    const calls = [];
    vi.stubGlobal('fetch', async (url, init) => {
      calls.push({ url, auth: init.headers.Authorization, body: JSON.parse(init.body) });
      if (String(url).endsWith('/Validate')) return new Response('{}', { status: 200 });
      return new Response(JSON.stringify({ invoiceNumber: 'BRA-777' }), { status: 200 });
    });
    const { base44, updates } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, order);
    expect(res).toMatchObject({ status: 'reported', invoice_number: 'BRA-777' });
    expect(calls).toHaveLength(2);
    expect(calls[0].auth).toBe('Bearer tok1234');
    expect(calls[0].body.POSID).toBe('POS9');
    expect(calls[0].body.SellerNTN).toBe('BRA-NTN');
    expect(calls[0].body.PaymentMode).toBe(2);
    expect(calls[1].url).toContain('/sandbox/');
    const final = updates[updates.length - 1];
    expect(final.tax_status).toBe('reported');
    expect(final.tax_invoice_number).toBe('BRA-777');
    expect(final.tax_qr_payload).toContain('BRA|POS9|ORD-1|BRA-777');
    expect(final.tax_authority_used).toBe('bra');
  });

  it('records a validation rejection as failed and never posts', async () => {
    const urls = [];
    vi.stubGlobal('fetch', async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ message: 'Invalid POSID' }), { status: 400 });
    });
    const { base44, updates } = fakeBase44(creds({ bra_mode: 'production' }));
    const res = await reportOrderToBra(base44, order);
    expect(res.status).toBe('failed');
    expect(res.stage).toBe('validation');
    expect(urls).toHaveLength(1);
    expect(urls[0]).toBe('https://bra.gob.pk/ims/api/Live/Validate');
    expect(updates[updates.length - 1].tax_status).toBe('failed');
  });

  it('queues with a provisional reference when BRA is unreachable', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('ECONNRESET'); });
    const { base44, updates } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, order);
    expect(res.status).toBe('queued');
    expect(res.provisional_ref).toContain('BRA-BRA-NTN-POS9');
    expect(updates[updates.length - 1].tax_status).toBe('queued');
  });

  it('never reports an already-invoiced sale twice', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { base44 } = fakeBase44(creds());
    const res = await reportOrderToBra(base44, { ...order, tax_authority_used: 'bra', tax_status: 'reported', tax_invoice_number: 'BRA-1' });
    expect(res).toMatchObject({ status: 'reported', skipped: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});