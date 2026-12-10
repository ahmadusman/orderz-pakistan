// Backend twin of src/lib/paymentGateways.js — the backend functions import
// THIS copy (frontend code cannot import from base44/). The pure registry and
// helpers are duplicated across the two files on purpose;
// tests/paymentGateways.test.js asserts the registries stay identical so they
// cannot silently drift. Change both or the parity test fails.
//
// The single registry of CUSTOMER payment gateways.
//
// AVAILABILITY vs ENABLEMENT — two separate controls:
//  - AVAILABILITY (this registry + PlatformSettings.payment_gateway_availability):
//    the ADMIN decides which gateways exist for vendors to configure, PER MARKET.
//  - ENABLEMENT (PublicVendorProfile.vendor_payment_methods.*.enabled): the
//    VENDOR decides which available gateways they turn on. That stays as it is.
// A vendor can only enable what the admin has made available for their market.
//
// `implemented` must be true ONLY when the feature really works end to end.
// Unimplemented gateways (Moneris, Google Pay, Apple Pay) can NEVER be
// activated — the same rule that prevents a repeat of the simulated
// integrations that were removed. The MANUAL pay-by-transfer methods (bank
// transfer, Raast, JazzCash, EasyPaisa) ARE implemented: checkout shows the
// vendor's receiving details and the vendor confirms the payment — no API is
// involved, and none is implied.
//
// The day a real gateway is built, flip its flag here AND in the frontend twin;
// the parity test will refuse a one-sided change.

export const MARKETS = ['CA', 'PK'] as const;
export type Market = (typeof MARKETS)[number];

export interface PaymentGatewayDef {
  id: string;
  name: string;
  markets: Market[]; // markets this gateway applies to (per-market switches)
  implemented: boolean; // true only if the feature really works end to end
  note?: string;
}

export const PAYMENT_GATEWAYS: PaymentGatewayDef[] = [
  { id: 'cash_on_delivery', name: 'Cash on Delivery', markets: ['CA', 'PK'], implemented: true },
  { id: 'card_on_delivery', name: 'Card on Delivery', markets: ['CA', 'PK'], implemented: true },
  { id: 'bank_transfer', name: 'Bank Transfer / Interac e-Transfer', markets: ['CA', 'PK'], implemented: true },
  {
    id: 'raast', name: 'Raast', markets: ['CA', 'PK'], implemented: true,
    note: "Manual pay-by-transfer: checkout shows the vendor's Raast ID and the vendor confirms the payment.",
  },
  {
    id: 'square', name: 'Square (Card)', markets: ['CA'], implemented: true,
    note: "Charges the vendor's own Square account via OAuth (squareCheckout charge + Web Payments SDK).",
  },
  {
    id: 'moneris', name: 'Moneris', markets: ['CA'], implemented: false,
    note: 'Settings + credential storage only \u2014 no live integration yet.',
  },
  {
    id: 'google_pay', name: 'Google Pay', markets: ['CA', 'PK'], implemented: false,
    note: 'Merchant-id + instructions only \u2014 no live integration yet.',
  },
  {
    id: 'apple_pay', name: 'Apple Pay', markets: ['CA', 'PK'], implemented: false,
    note: 'Merchant-id + instructions only \u2014 no live integration yet.',
  },
  {
    id: 'jazzcash', name: 'JazzCash', markets: ['CA', 'PK'], implemented: true,
    note: "Manual pay-by-transfer: checkout shows the vendor's JazzCash wallet and the vendor confirms the payment.",
  },
  {
    id: 'easypaisa', name: 'Easypaisa', markets: ['CA', 'PK'], implemented: true,
    note: "Manual pay-by-transfer: checkout shows the vendor's EasyPaisa wallet and the vendor confirms the payment.",
  },
  {
    id: 'payfast', name: 'Card / Wallet / Raast (PayFast)', markets: ['CA', 'PK'], implemented: true,
    note: 'Hosted checkout at gopayfast (Pakistan): the customer pays by card, wallet or Raast on PayFast\'s page and the money lands in the vendor\'s own PayFast merchant account.',
  },
];

export function gatewayById(id: string): PaymentGatewayDef | undefined {
  return PAYMENT_GATEWAYS.find((g) => g.id === id);
}

// A vendor's market is derived from their currency: PK vendors price in PKR;
// everything else (CAD default) is the Canada market.
export function marketForCurrency(currency?: string | null): Market {
  return String(currency || '').toUpperCase() === 'PKR' ? 'PK' : 'CA';
}

// Availability resolution. A stored admin override wins; otherwise a gateway
// is available when it is implemented AND applies to the market. Unimplemented
// gateways are NEVER available — even a stored flag cannot override that.
export function isGatewayAvailable(
  stored: any | null | undefined,
  gatewayId: string,
  market: string,
): boolean {
  const def = gatewayById(gatewayId);
  if (!def || !def.implemented) return false;
  if (!def.markets.includes(market as Market)) return false;
  const flag = stored?.[gatewayId]?.[market];
  return typeof flag === 'boolean' ? flag : true;
}

// Customer checkout sends these payment_method values on orders; map them to
// registry gateway ids for server-side availability enforcement.
const CUSTOMER_PAYMENT_METHOD_TO_GATEWAY: Record<string, string> = {
  cash: 'cash_on_delivery',
  cash_on_delivery: 'cash_on_delivery',
  card_on_delivery: 'card_on_delivery',
  bank_transfer: 'bank_transfer',
  raast: 'raast',
  square: 'square',
  moneris: 'moneris',
  google_pay: 'google_pay',
  apple_pay: 'apple_pay',
  jazzcash: 'jazzcash',
  easypaisa: 'easypaisa',
  payfast: 'payfast',
};

// Server-side gate for customer order/payment paths. Unknown payment-method
// values are rejected — the same spirit as rejecting a supplied price.
export function isCustomerPaymentMethodAvailable(
  stored: any | null | undefined,
  paymentMethod: string | null | undefined,
  market: string,
): boolean {
  const gatewayId = CUSTOMER_PAYMENT_METHOD_TO_GATEWAY[String(paymentMethod || 'cash').toLowerCase()];
  if (!gatewayId) return false;
  return isGatewayAvailable(stored, gatewayId, market);
}

// Public-menu projection: strip gateways the admin has turned off for the
// vendor's market. Does NOT mutate the input — the vendor's stored
// configuration is kept, so re-enabling a gateway restores it instantly.
export function filterVendorPaymentMethodsForCustomer(
  pm: any | null | undefined,
  stored: any | null | undefined,
  market: string,
): any {
  if (!pm || typeof pm !== 'object') return pm;
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(pm)) {
    const gatewayId = CUSTOMER_PAYMENT_METHOD_TO_GATEWAY[key];
    if (!gatewayId) continue; // unknown key in the projection — don't expose it
    if (!isGatewayAvailable(stored, gatewayId, market)) continue;
    out[key] = value;
  }
  return out;
}

// Backend helper: is a gateway available for a specific vendor? Their market
// comes from their profile currency; the availability comes from
// PlatformSettings (non-secret — credentials never live there, they stay in
// VendorPaymentCredentials).
export async function isGatewayEnabledForVendor(
  base44: any,
  vendor_id: string,
  gatewayId: string,
): Promise<boolean> {
  const [profiles, settings] = await Promise.all([
    base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }),
    base44.asServiceRole.entities.PlatformSettings.filter({ setting_key: 'main' }),
  ]);
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  return isGatewayAvailable(
    settings?.[0]?.payment_gateway_availability || null,
    gatewayId,
    marketForCurrency(profile?.vendor_currency),
  );
}