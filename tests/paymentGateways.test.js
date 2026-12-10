import { describe, it, expect } from 'vitest';

import {
  PAYMENT_GATEWAYS,
  MARKETS,
  marketForCurrency,
  isGatewayAvailable,
  isCustomerPaymentMethodAvailable,
  filterVendorPaymentMethodsForCustomer,
  gatewayById,
} from '../base44/shared/paymentGateways';
import {
  PAYMENT_GATEWAYS as FE_GATEWAYS,
  MARKETS as FE_MARKETS,
  marketForCurrency as feMarketForCurrency,
  isGatewayAvailable as feIsGatewayAvailable,
  isCustomerPaymentMethodAvailable as feIsCustomerPaymentMethodAvailable,
  filterVendorPaymentMethodsForCustomer as feFilterForCustomer,
} from '@/lib/paymentGateways';

describe('frontend/backend twin parity', () => {
  // The frontend copy (src/lib) and the backend twin (base44/shared) must
  // define the exact same registry — the platform forbids importing across the
  // boundary, so this test is what stops the two from silently drifting.
  it('defines identical gateway registries', () => {
    expect(FE_GATEWAYS).toEqual(PAYMENT_GATEWAYS);
    expect(FE_MARKETS).toEqual(MARKETS);
  });

  it('behaves identically for markets, availability and the projection filter', () => {
    const sample = { cash_on_delivery: { enabled: true }, square: { enabled: true } };
    const stored = { square: { CA: false }, cash_on_delivery: { PK: false } };
    for (const market of MARKETS) {
      expect(feMarketForCurrency(market === 'PK' ? 'PKR' : 'CAD')).toBe(market);
      for (const g of PAYMENT_GATEWAYS) {
        expect(feIsGatewayAvailable(stored, g.id, market)).toBe(isGatewayAvailable(stored, g.id, market));
      }
      for (const pm of ['cash', 'square', 'paypal', 'jazzcash', 'crypto']) {
        expect(feIsCustomerPaymentMethodAvailable(stored, pm, market))
          .toBe(isCustomerPaymentMethodAvailable(stored, pm, market));
      }
      expect(feFilterForCustomer(sample, stored, market))
        .toEqual(filterVendorPaymentMethodsForCustomer(sample, stored, market));
    }
  });
});

describe('payment gateway registry', () => {
  it('defines every gateway with id, name, markets and implemented status', () => {
    expect(MARKETS).toEqual(['CA', 'PK']);
    for (const g of PAYMENT_GATEWAYS) {
      expect(typeof g.id).toBe('string');
      expect(typeof g.name).toBe('string');
      expect(Array.isArray(g.markets)).toBe(true);
      expect(g.markets.length).toBeGreaterThan(0);
      expect(typeof g.implemented).toBe('boolean');
    }
  });

  it('includes Raast, JazzCash and Easypaisa as MANUAL pay-by-transfer methods', () => {
    // Manual methods (like bank transfer) are implemented: checkout shows the
    // vendor's receiving details and the vendor confirms the payment. No API is
    // involved, and none is claimed.
    for (const id of ['raast', 'jazzcash', 'easypaisa']) {
      const g = gatewayById(id);
      expect(g).toBeDefined();
      expect(g.implemented).toBe(true);
      expect(g.markets).toEqual(['CA', 'PK']);
    }
  });

  it('marks gateways without real integration code as not implemented', () => {
    for (const id of ['moneris', 'google_pay', 'apple_pay']) {
      expect(gatewayById(id).implemented).toBe(false);
    }
  });

  it('marks the real integrations as implemented', () => {
    for (const id of ['cash_on_delivery', 'card_on_delivery', 'bank_transfer', 'square']) {
      expect(gatewayById(id).implemented).toBe(true);
    }
  });

  it('maps the manual transfer methods to their own gateway ids', () => {
    for (const id of ['raast', 'jazzcash', 'easypaisa', 'bank_transfer']) {
      expect(isCustomerPaymentMethodAvailable(null, id, 'CA')).toBe(true);
      expect(isCustomerPaymentMethodAvailable(null, id, 'PK')).toBe(true);
    }
  });
});

describe('marketForCurrency', () => {
  it('maps PKR to the Pakistan market and everything else to Canada', () => {
    expect(marketForCurrency('PKR')).toBe('PK');
    expect(marketForCurrency('pkr')).toBe('PK');
    expect(marketForCurrency('CAD')).toBe('CA');
    expect(marketForCurrency(undefined)).toBe('CA');
    expect(marketForCurrency(null)).toBe('CA');
  });
});

describe('availability resolution', () => {
  it('defaults implemented in-market gateways to available', () => {
    expect(isGatewayAvailable(null, 'cash_on_delivery', 'CA')).toBe(true);
    expect(isGatewayAvailable(null, 'cash_on_delivery', 'PK')).toBe(true);
    expect(isGatewayAvailable(undefined, 'square', 'CA')).toBe(true);
  });

  it('never makes an unimplemented gateway available, even with a stored override', () => {
    expect(isGatewayAvailable(null, 'moneris', 'CA')).toBe(false);
    expect(isGatewayAvailable({ moneris: { CA: true } }, 'moneris', 'CA')).toBe(false);
    expect(isGatewayAvailable({ google_pay: { CA: true } }, 'google_pay', 'CA')).toBe(false);
  });

  it('never makes a gateway available outside its markets', () => {
    expect(isGatewayAvailable(null, 'square', 'PK')).toBe(false);
    expect(isGatewayAvailable({ square: { PK: true } }, 'square', 'PK')).toBe(false);
  });

  it('respects a stored admin override', () => {
    expect(isGatewayAvailable({ square: { CA: false } }, 'square', 'CA')).toBe(false);
    expect(isGatewayAvailable({ cash_on_delivery: { CA: false } }, 'cash_on_delivery', 'CA')).toBe(false);
  });

  it('treats unknown gateway ids as unavailable', () => {
    expect(isGatewayAvailable(null, 'crypto', 'CA')).toBe(false);
  });

  it('is independent per market — turning a gateway off for Pakistan does not affect Canada', () => {
    const stored = { cash_on_delivery: { PK: false } };
    expect(isGatewayAvailable(stored, 'cash_on_delivery', 'PK')).toBe(false);
    expect(isGatewayAvailable(stored, 'cash_on_delivery', 'CA')).toBe(true);
  });
});

describe('customer payment method enforcement', () => {
  it('maps checkout payment_method values to gateway ids', () => {
    expect(isCustomerPaymentMethodAvailable(null, 'cash', 'CA')).toBe(true);
    expect(isCustomerPaymentMethodAvailable(null, 'bank_transfer', 'PK')).toBe(true);
    expect(isCustomerPaymentMethodAvailable(null, 'square', 'CA')).toBe(true);
  });

  it('rejects a gateway the admin disabled for the market', () => {
    expect(isCustomerPaymentMethodAvailable({ square: { CA: false } }, 'square', 'CA')).toBe(false);
    expect(isCustomerPaymentMethodAvailable({ cash_on_delivery: { PK: false } }, 'cash', 'PK')).toBe(false);
  });

  it('rejects unknown payment method values on the customer path', () => {
    expect(isCustomerPaymentMethodAvailable(null, 'crypto', 'CA')).toBe(false);
  });

  it('square is a real CA gateway, refused outside CA', () => {
    expect(isCustomerPaymentMethodAvailable(null, 'square', 'CA')).toBe(true);
    expect(isCustomerPaymentMethodAvailable(null, 'square', 'PK')).toBe(false);
    expect(isCustomerPaymentMethodAvailable({ square: { CA: false } }, 'square', 'CA')).toBe(false);
  });

  it('defaults a missing payment method to cash', () => {
    expect(isCustomerPaymentMethodAvailable(null, undefined, 'CA')).toBe(true);
    expect(
      isCustomerPaymentMethodAvailable({ cash_on_delivery: { CA: false } }, undefined, 'CA')
    ).toBe(false);
  });
});

describe('public projection filter', () => {
  const pm = {
    cash_on_delivery: { enabled: true },
    square: { enabled: true },
    bank_transfer: { enabled: false },
  };

  it('strips unavailable gateways and keeps the rest', () => {
    const out = filterVendorPaymentMethodsForCustomer(pm, { square: { CA: false } }, 'CA');
    expect(out.cash_on_delivery).toBeDefined();
    expect(out.square).toBeUndefined();
    expect(out.bank_transfer).toBeDefined();
  });

  it('keeps everything when availability is at defaults', () => {
    const out = filterVendorPaymentMethodsForCustomer(pm, null, 'CA');
    expect(Object.keys(out).sort()).toEqual(['bank_transfer', 'cash_on_delivery', 'square']);
  });

  it('is per-market: a Pakistan-only change does not touch the Canada projection', () => {
    const out = filterVendorPaymentMethodsForCustomer(pm, { cash_on_delivery: { PK: false } }, 'CA');
    expect(out.cash_on_delivery).toBeDefined();
  });

  it('does not mutate the vendor\u2019s stored configuration', () => {
    const snapshot = JSON.stringify(pm);
    filterVendorPaymentMethodsForCustomer(pm, { square: { CA: false } }, 'CA');
    expect(JSON.stringify(pm)).toBe(snapshot);
  });

  it('drops unknown keys from the projection', () => {
    const out = filterVendorPaymentMethodsForCustomer({ weird_key: { enabled: true } }, null, 'CA');
    expect(out.weird_key).toBeUndefined();
  });
});