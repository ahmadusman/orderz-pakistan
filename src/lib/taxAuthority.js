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
  srb: { id: 'srb', label: 'SRB — Sindh Revenue Board', short: 'SRB', digital_rate: null, cash_rate: null },
  kpra: { id: 'kpra', label: 'KPRA — Khyber Pakhtunkhwa Revenue Authority', short: 'KPRA', digital_rate: null, cash_rate: null },
  bra: { id: 'bra', label: 'BRA — Balochistan Revenue Authority', short: 'BRA', digital_rate: null, cash_rate: null },
  none: { id: 'none', label: 'No tax authority', short: 'None', digital_rate: null, cash_rate: null },
};

export const AUTHORITY_OPTIONS = Object.values(TAX_AUTHORITIES);

// Authorities whose invoicing driver exists today.
export const AUTHORITY_DRIVER_READY = ['fbr'];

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
  const parts = [];
  if (config.digital_rate != null) parts.push(`digital ${config.digital_rate}%`);
  if (config.cash_rate != null) parts.push(`cash ${config.cash_rate}%`);
  return parts.join(' · ');
}