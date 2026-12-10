// Brand tokens for the Classic designs (mobile / customer-app surface).
//
// ONE vendor colour drives every brand surface: swapping primary_color reskins
// the whole design without touching its layout. Neutral chrome is fixed so the
// structure never shifts between vendors.
//
//   --brand     the vendor's primary colour
//   --brand-2   primary darkened 22% (the header gradient's far end)
//   --on-brand  #fff on a dark brand, #241a05 on a light one (auto-contrast)
//
// The three brand values come from @/lib/brandPalette.deriveBrandTokens — the
// single place brand colours are validated and contrast is computed, shared
// with the Design Studio's brand-colour control and AI palette generator.
//
// Consumers read these from the style object `cssVars` spread onto the root
// element, so CSS can use var(--brand) and JSX can use tokens.brand directly.

import { deriveBrandTokens, normalizeHex } from '@/lib/brandPalette';

const FALLBACK_BRAND = '#3B82F6';

const NEUTRALS = {
  sheet: '#ffffff',
  ink: '#1b1d21',
  soft: '#71757e',
  chip: '#f3f4f6',
  halal: '#1f7a4d',
  veg: '#1f9d55',
  deal: '#E8A400',
  radius: 18,
};

export function buildBrandTokens(primaryColor) {
  const derived = deriveBrandTokens(normalizeHex(primaryColor) || FALLBACK_BRAND);
  const { brand, brand2, onBrand } = derived;
  return {
    brand,
    brand2,
    onBrand,
    chip: NEUTRALS.chip,
    sheet: NEUTRALS.sheet,
    ink: NEUTRALS.ink,
    soft: NEUTRALS.soft,
    halal: NEUTRALS.halal,
    veg: NEUTRALS.veg,
    deal: NEUTRALS.deal,
    radius: NEUTRALS.radius,
    cssVars: {
      '--brand': brand,
      '--brand-2': brand2,
      '--on-brand': onBrand,
      '--c1-sheet': NEUTRALS.sheet,
      '--c1-ink': NEUTRALS.ink,
      '--c1-soft': NEUTRALS.soft,
      '--c1-chip': NEUTRALS.chip,
      '--c1-halal': NEUTRALS.halal,
      '--c1-veg': NEUTRALS.veg,
      '--c1-deal': NEUTRALS.deal,
      '--c1-radius': `${NEUTRALS.radius}px`,
    },
  };
}

export { NEUTRALS as CLASSIC_NEUTRALS };