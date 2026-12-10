// Frontend mirror of base44/shared/tipMath.ts — PURE, integer-cents tip math.
// Keep the two byte-for-byte equivalent (types stripped).
//
// RULES (Canada: a voluntary tip is NOT subject to GST/HST):
//   - tip base = subtotal - discount (pre_tax) or + tax (post_tax); never on
//     delivery, packaging, other fees.
//   - integer cents, round half-up ONCE at the end.
//   - tax_amount is never touched by a tip.

export const DEFAULT_TIP_SETTINGS = {
  tips_enabled_online: false,
  tip_presets: [10, 15, 18, 20],
  tip_presets_pickup: [0, 5, 10],
  tip_default: null,
  tip_basis: 'pre_tax',
  allow_custom_tip: true,
};

export const MAX_TIP_CENTS = 1000000;

export function toCents(amount) {
  return Math.round(((Number(amount) || 0) + Number.EPSILON) * 100);
}

export function fromCents(cents) {
  return cents / 100;
}

export function tipBaseCents(subtotal, discountAmount, taxAmount, basis) {
  let base = toCents(subtotal) - toCents(discountAmount);
  if (basis === 'post_tax') base += toCents(taxAmount);
  return Math.max(0, base);
}

export function tipCentsForPercent(baseCents, percent) {
  const p = Number(percent);
  if (!isFinite(p) || p <= 0 || baseCents <= 0) return 0;
  const bp = Math.round(p * 100);
  return Math.floor((baseCents * bp + 5000) / 10000);
}

export function resolveTip({ request, settings, subtotal, discountAmount, taxAmount }) {
  const none = { tip_amount: 0, tip_percent: null, tip_type: 'none' };
  const s = { ...DEFAULT_TIP_SETTINGS, ...(settings || {}) };
  if (!request || !s.tips_enabled_online) return none;
  const type = request.tip_type;
  if (type !== 'percent' && type !== 'fixed') return none;

  if (type === 'percent') {
    const pct = Number(request.tip_percent);
    if (!isFinite(pct) || pct <= 0) return none;
    if (pct > 100) return { ...none, error: 'Tip percentage is unreasonably high' };
    const base = tipBaseCents(subtotal, discountAmount, taxAmount, s.tip_basis);
    const cents = tipCentsForPercent(base, pct);
    if (cents <= 0) return none;
    return { tip_amount: fromCents(cents), tip_percent: pct, tip_type: 'percent' };
  }

  if (!s.allow_custom_tip) return { ...none, error: 'Custom tips are not enabled for this store' };
  const cents = toCents(Number(request.tip_fixed));
  if (!isFinite(cents) || cents <= 0) return none;
  if (cents > MAX_TIP_CENTS) return { ...none, error: 'Tip amount is unreasonably high' };
  return { tip_amount: fromCents(cents), tip_percent: null, tip_type: 'fixed' };
}

export function presetsFor(settings, deliveryType) {
  const s = { ...DEFAULT_TIP_SETTINGS, ...(settings || {}) };
  const list = deliveryType === 'pickup' ? s.tip_presets_pickup : s.tip_presets;
  return (Array.isArray(list) ? list : []).map(Number).filter((n) => isFinite(n) && n >= 0);
}

// Extract the tip settings from a PublicVendorProfile (all keys optional).
export function tipSettingsOf(profile) {
  const out = {};
  for (const k of Object.keys(DEFAULT_TIP_SETTINGS)) {
    if (profile && profile[k] !== undefined) out[k] = profile[k];
  }
  return { ...DEFAULT_TIP_SETTINGS, ...out };
}