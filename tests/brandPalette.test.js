import { describe, it, expect } from 'vitest';
import { BRAND_PRESETS, colorName, deriveBrandTokens, normalizeHex } from '@/lib/brandPalette';
import { buildBrandTokens } from '@/lib/classicDesignTheme';

// The brand colour maths is the ONE place contrast is computed — the manual
// picker, the presets and the AI palette generator all read these values, so a
// drift here reskins every layout wrongly.
describe('normalizeHex', () => {
  it('accepts and normalises 6- and 3-digit hex, with or without #', () => {
    expect(normalizeHex('#E2A200')).toBe('#e2a200');
    expect(normalizeHex('E2A200')).toBe('#e2a200');
    expect(normalizeHex('  #ea2 ')).toBe('#eeaa22');
  });

  it('rejects anything that is not hex', () => {
    ['', null, undefined, 'red', '#12345', '#GGGGGG', 'rgb(0,0,0)'].forEach((v) => {
      expect(normalizeHex(v)).toBeNull();
    });
  });
});

describe('deriveBrandTokens', () => {
  it('darkens the primary by 22% for the gradient shade', () => {
    expect(deriveBrandTokens('#e2a200').brand2).toBe('#b07e00');
    expect(deriveBrandTokens('#ffffff').brand2).toBe('#c7c7c7');
  });

  it('picks readable text on brand by luminance (0.45 threshold)', () => {
    expect(deriveBrandTokens('#2e6be6').onBrand).toBe('#ffffff'); // dark blue
    expect(deriveBrandTokens('#f5f0e6').onBrand).toBe('#241a05'); // near-white
  });

  it('returns null for an invalid colour instead of guessing', () => {
    expect(deriveBrandTokens('not-a-colour')).toBeNull();
  });
});

describe('buildBrandTokens (Classic consumers)', () => {
  it('reads the shade and contrast from the shared derive step', () => {
    const tokens = buildBrandTokens('#e2a200');
    const derived = deriveBrandTokens('#e2a200');
    expect(tokens.brand).toBe('#e2a200');
    expect(tokens.brand2).toBe(derived.brand2);
    expect(tokens.onBrand).toBe(derived.onBrand);
    expect(tokens.cssVars['--brand-2']).toBe(derived.brand2);
  });

  it('falls back to a safe brand for a missing/invalid colour', () => {
    expect(buildBrandTokens(undefined).brand).toBe('#3b82f6');
    expect(buildBrandTokens('nope').brand).toBe('#3b82f6');
  });
});

describe('brand presets', () => {
  it('are all valid and derive cleanly', () => {
    expect(BRAND_PRESETS.length).toBeGreaterThanOrEqual(6);
    BRAND_PRESETS.forEach((p) => {
      expect(normalizeHex(p.hex)).toBe(p.hex);
      expect(deriveBrandTokens(p.hex)).toBeTruthy();
    });
  });
});

describe('colorName', () => {
  it('names a hue for a generated swatch', () => {
    expect(colorName('#e2a200')).toBe('Amber');
    expect(colorName('#2e6be6')).toBe('Blue');
  });
});