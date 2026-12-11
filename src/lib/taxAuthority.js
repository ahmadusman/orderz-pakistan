// TAX AUTHORITY — frontend mirror of base44/shared/taxAuthority.ts.
//
// The settings screen uses this for the province list, the authority labels and
// the rate preview. The server module is the source of truth: keep the ids and
// rates in step (tests/taxParity-style checks read both).

export const PROVINCES = ['Punjab', 'Sindh', 'KP', 'Balochistan', 'ICT_Islamabad'];

export const PROVINCE_LABELS = {
  Punjab: 'Punjab',
  Sindh: 'Sindh',
  KP: 'Khyber Pakhtunkhwa (KP)',
  Balochistan: 'Balochistan',
  ICT_Islamabad: 'Islamabad Capital Territory',
};

export const TAX_AUTHORITIES = {
  fbr: { id: 'fbr', label: 'FBR — Federal Board of Revenue', short: 'FBR', digital_rate: null, cash_rate: null },
  pra: { id: 'pra', label: 'PRA — Punjab Revenue Authority', short: 'PRA', digital_rate: 8, cash_rate: 16 },
  srb: { id: 'srb', label: 'SRB — Sindh Revenue Board', short: 'SRB', digital_rate: 8, cash_rate: 15 },
  // KP: RIMS-reporting restaurants charge ONE reduced 5% rate on every sale —
  // no card-vs-cash split (the payment method only sets payment_mode).
  // Mirrors base44/shared/taxAuthority.ts.
  kpra: { id: 'kpra', label: 'KPRA — Khyber Pakhtunkhwa Revenue Authority', short: 'KPRA', digital_rate: 5, cash_rate: 5 },
  // Balochistan: a POS-linked reduced rate, not a card-vs-cash split — 4% once
  // the outlet issues every bill through a BRA-linked POS, 8% otherwise. The 4%
  // needs bra.enabled (see resolveTaxRate); these are the non-integrated rates.
  bra: { id: 'bra', label: 'BRA — Balochistan Revenue Authority', short: 'BRA', digital_rate: 8, cash_rate: 8 },
  none: { id: 'none', label: 'No tax authority', short: 'None', digital_rate: null, cash_rate: null },
};

export const AUTHORITY_OPTIONS = Object.values(TAX_AUTHORITIES);

// Authorities whose invoicing driver exists today.
export const AUTHORITY_DRIVER_READY = ['fbr', 'pra', 'srb', 'kpra', 'bra'];

// Payment methods that count as CASH for tax purposes — everything else (card,
// wallet, QR, Raast, PayFast, bank transfer) is digital. Mirrors the server.
const CASH_METHODS = new Set(['cash', 'cod', 'cash_on_delivery', 'counter_cash', 'cash_delivery']);

export function isCashPaymentMethod(paymentMethod) {
  return CASH_METHODS.has(String(paymentMethod || '').trim().toLowerCase());
}

export function normalizeAuthority(value) {
  const v = String(value || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(TAX_AUTHORITIES, v) ? v : 'none';
}

// Sales-tax percentage for an authority + payment method, or null when the
// authority has no rate of its own (the store's own tax then applies).
// `creds` is optional: SRB's digital rate can be overridden ("standard_15" =
// SRB's written permission to charge 15% on digital) and BRA charges 4% instead
// of 8% once the outlet reports every bill through its BRA-linked POS.
export function resolveTaxRate(authority, paymentMethod, creds) {
  const id = normalizeAuthority(authority);
  const config = TAX_AUTHORITIES[id];
  if (!config) return null;
  if (id === 'srb' && String(creds?.srb_rate_override || '').trim() === 'standard_15') return 15;
  // BRA: 4% for a POS-integrated outlet, 8% otherwise — cash and digital alike.
  if (id === 'bra') return creds?.bra_enabled === true ? 4 : 8;
  const rate = isCashPaymentMethod(paymentMethod) ? config.cash_rate : config.digital_rate;
  return typeof rate === 'number' ? rate : null;
}

// The authority this store invoices under, as published on its public profile.
export function vendorAuthority(profile) {
  const explicit = normalizeAuthority(profile?.tax_authority);
  if (explicit !== 'none') return explicit;
  if (profile?.pra?.enabled) return 'pra';
  if (profile?.srb?.enabled) return 'srb';
  if (profile?.kpra?.enabled) return 'kpra';
  if (profile?.bra?.enabled) return 'bra';
  if (profile?.fbr?.enabled) return 'fbr';
  return 'none';
}

// What the customer is charged for this payment method — the same answer the
// server's resolver gives at checkout, with the label the customer reads.
export function vendorTaxFor(profile, paymentMethod) {
  const authority = vendorAuthority(profile);
  // The vendor's SRB rate election ("standard_15" = SRB's written permission to
  // charge 15% on digital) and its BRA integration flag (4% instead of 8%) are
  // published on the profile so the customer's bill shows the same rate the
  // server charges the order at.
  const rate = resolveTaxRate(authority, paymentMethod, {
    srb_rate_override: profile?.srb?.rate_override,
    bra_enabled: profile?.bra?.enabled === true,
  });
  if (rate != null) {
    return { rate, label: `${authorityLabel(authority)} sales tax (${rate}%)` };
  }
  const pct = Number(profile?.vendor_tax?.percentage) || 0;
  return {
    rate: pct,
    label: `${profile?.vendor_tax?.name || 'Tax'}${pct ? ` (${pct}%)` : ''}`,
  };
}

// Label for a printed bill/receipt line, e.g. "PRA sales tax (8%)". The rate is
// the one the sale was actually charged at (order tax / taxable base).
export function receiptTaxLabel(order, profile) {
  const base = Math.max(0, (Number(order?.subtotal) || 0) - (Number(order?.discount_amount) || 0));
  const pct = base > 0 ? Math.round(((Number(order?.tax_amount) || 0) / base) * 10000) / 100 : 0;
  const reported = normalizeAuthority(order?.tax_authority_used);
  const authority = reported !== 'none' ? reported : vendorAuthority(profile);
  if (authority !== 'none' && pct > 0) return `${authorityLabel(authority)} sales tax (${pct}%)`;
  return `${profile?.vendor_tax?.name || 'Tax'}${pct > 0 ? ` (${pct}%)` : ''}`;
}

export function defaultAuthorityForProvince(province) {
  const p = String(province || '').trim().toLowerCase();
  if (!p) return 'none';
  if (p.includes('punjab') || p === '1') return 'pra';
  if (p.includes('sindh') || p === '2') return 'srb';
  if (p.includes('khyber') || p.includes('pakhtunkhwa') || p === 'kp' || p === '3') return 'kpra';
  if (p.includes('balochistan') || p === '4') return 'bra';
  if (p.includes('islamabad') || p.includes('ict') || p === '5') return 'fbr';
  return 'fbr';
}

export function authorityLabel(id) {
  return (TAX_AUTHORITIES[id] || TAX_AUTHORITIES.none).short;
}

// One-line preview of what this authority charges, for the settings card.
export function rateSummary(id) {
  const config = TAX_AUTHORITIES[id] || TAX_AUTHORITIES.none;
  if (config.digital_rate == null && config.cash_rate == null) return '';
  // A single-rate authority (KPRA) charges the same on every payment method.
  if (config.digital_rate != null && config.digital_rate === config.cash_rate) {
    return `${config.digital_rate}% on all sales`;
  }
  const parts = [];
  if (config.digital_rate != null) parts.push(`digital ${config.digital_rate}%`);
  if (config.cash_rate != null) parts.push(`cash ${config.cash_rate}%`);
  return parts.join(' · ');
}