import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { missingPaymentFields } from '@/lib/paymentMethodRequirements';

describe('payment method required-field guard', () => {
  it('blocks bank transfer with no destination', () => {
    const m = { bank_transfer: { enabled: true, email_or_phone: '  ', instructions: 'pay us' } };
    expect(missingPaymentFields(m)).toEqual([
      { method: 'bank_transfer', label: 'Bank account number, IBAN, or Interac e-Transfer email/phone' },
    ]);
  });
  it('passes bank transfer with a destination, and ignores disabled methods', () => {
    expect(missingPaymentFields({ bank_transfer: { enabled: true, email_or_phone: 'pay@shop.ca' } })).toEqual([]);
    expect(missingPaymentFields({ bank_transfer: { enabled: true, account_number: '0123456789' } })).toEqual([]);
    expect(missingPaymentFields({ bank_transfer: { enabled: true, iban: 'PK00XXXX0000000000000000' } })).toEqual([]);
    expect(missingPaymentFields({ bank_transfer: { enabled: false } })).toEqual([]);
  });
  it('removed gateways (PayPal, Stripe) require nothing — they are not configurable', () => {
    expect(missingPaymentFields({ paypal: { enabled: true } }, {})).toEqual([]);
    expect(missingPaymentFields({ stripe: { enabled: true } }, {})).toEqual([]);
  });

  it('requires a Raast ID when Raast is enabled', () => {
    expect(missingPaymentFields({ raast: { enabled: true, account_title: 'Ali Khan' } })).toEqual([
      { method: 'raast', label: 'Raast ID' },
    ]);
    expect(missingPaymentFields({ raast: { enabled: true, raast_id: '03001234567' } })).toEqual([]);
  });

  it('requires an account title and mobile number for the wallets', () => {
    expect(missingPaymentFields({ jazzcash: { enabled: true, mobile_number: '03001234567' } })).toEqual([
      { method: 'jazzcash', label: 'Account title' },
    ]);
    expect(missingPaymentFields({ easypaisa: { enabled: true, account_title: 'Ali Khan' } })).toEqual([
      { method: 'easypaisa', label: 'Mobile number' },
    ]);
    expect(
      missingPaymentFields({ easypaisa: { enabled: true, account_title: 'Ali Khan', mobile_number: '03001234567' } })
    ).toEqual([]);
  });

  it('skips methods the vendor cannot use here', () => {
    expect(missingPaymentFields({ google_pay: { enabled: true } }, {}, () => false)).toEqual([]);
  });
  it('Store Settings save runs the guard', () => {
    const src = fs.readFileSync('src/pages/StoreSettings.jsx', 'utf8');
    expect(src).toMatch(/missingPaymentFields\(/);
  });
});