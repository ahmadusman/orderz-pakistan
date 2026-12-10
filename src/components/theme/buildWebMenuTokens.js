// Maps a resolved web-menu theme object (see themeRegistry) into a flat record
// of `--of-*` CSS custom properties. WebMenuThemeProvider spreads this onto a
// single wrapper; everything inside derives from it.
//
// Reuses the shared themeUtils helpers (readableOn, injectGoogleFont,
// fontStack, DENSITY_UNIT) — no duplication of the luminance / font-injection
// / density logic. The legacy buildTokens (used by the live menu) is left
// untouched; this is the forward path for the tokenized web menu.

import { DENSITY_UNIT, injectGoogleFont, fontStack, readableOn } from './themeUtils';

const SHADOWS = {
  none: 'none',
  sm: '0 1px 2px rgba(0,0,0,0.06)',
  md: '0 2px 8px rgba(0,0,0,0.08)',
  lg: '0 8px 24px rgba(0,0,0,0.12)',
};

export function buildWebMenuTokens(theme = {}) {
  const t = theme;

  // Spacing — every padding/gap derives from the density-driven space-unit.
  const spaceUnit = DENSITY_UNIT[t.density] ?? DENSITY_UNIT.normal;
  const px = (n) => `${Math.round(n * spaceUnit * 100) / 100}px`;

  // Type ramp — base_size * scale^n for n in [-2 .. 4].
  const base = Number(t.base_size) || 16;
  const scale = Number(t.scale) || 1.25;
  const step = (n) => `${Math.round((base * scale ** n) * 100) / 100}px`;

  // Derived foregrounds — reproduce today's readableOn() behaviour unless the
  // vendor explicitly overrides the *_fg / text token.
  const primaryFg = t.primary_fg || readableOn(t.primary || '#3B82F6');
  const accentFg = t.accent_fg || readableOn(t.accent || '#F59E0B');
  const text = t.text || readableOn(t.page_bg || '#FFFFFF');
  const textMuted = t.text_muted || `color-mix(in srgb, ${text} 60%, transparent)`;

  // Fonts — injected once per family, declared weights only, system fallback.
  const displayFont = t.display_font || 'Inter';
  const bodyFont = t.body_font || 'Inter';
  injectGoogleFont(displayFont);
  injectGoogleFont(bodyFont);

  const displayWeight = t.display_weight || '700';

  return {
    // Colour
    '--of-color-primary': t.primary,
    '--of-color-on-primary': primaryFg,
    '--of-color-accent': t.accent,
    '--of-color-secondary': t.secondary,
    '--of-color-on-accent': accentFg,
    '--of-color-bg': t.page_bg,
    '--of-color-card': t.card_bg,
    '--of-color-card-border': t.card_border,
    '--of-color-header-bg': t.header_bg,
    '--of-color-header-fg': t.header_fg,
    '--of-color-text': text,
    '--of-color-text-muted': textMuted,
    '--of-color-success': t.success,
    '--of-color-danger': t.danger,
    '--of-color-warning': t.warning,
    '--of-color-info': t.info,
    '--of-color-star': t.star,

    // Type
    '--of-font-display': fontStack(displayFont),
    '--of-font-body': fontStack(bodyFont),
    // Alias so index.css `.of-theme { font-family: var(--of-font-family) }`
    // resolves; the live menu's wrapper relies on it.
    '--of-font-family': fontStack(bodyFont),
    '--of-font-weight-display': String(displayWeight),
    '--of-font-weight-body': String(t.body_weight ?? 400),
    '--of-text-transform': t.display_case === 'uppercase' ? 'uppercase' : 'none',
    '--of-letter-spacing': `${Number(t.display_tracking) || 0}em`,
    '--of-text-xs': step(-2),
    '--of-text-sm': step(-1),
    '--of-text-base': step(0),
    '--of-text-lg': step(1),
    '--of-text-xl': step(2),
    '--of-text-2xl': step(3),
    '--of-text-3xl': step(4),

    // Shape / spacing
    '--of-space-unit': String(spaceUnit),
    // Page Padding (SpacingCard / registry page_padding). Defaults to 16 = the
    // pre-token hardcoded value, so vendors without the key are unchanged.
    '--of-page-padding': px(t.page_padding ?? 16),
    '--of-card-padding': px(t.card_padding ?? 16),
    '--of-card-gap': px(t.card_gap ?? 12),
    '--of-section-gap': px(t.section_gap ?? 24),
    '--of-control-gap': px(8),
    '--of-radius-card': `${t.radius_card}px`,
    '--of-radius-button': `${t.radius_button}px`,
    '--of-radius-chip': `${t.radius_chip}px`,
    '--of-radius-image': `${t.radius_image}px`,
    '--of-border-width': `${t.border_width}px`,
    '--of-shadow-card': SHADOWS[t.shadow] || SHADOWS.md,

    // Layout (structure components read these; also surfaced as data attrs)
    '--of-hero-style': t.hero_style,
    '--of-logo-style': t.logo_style,
    '--of-header-style': t.header_style,
    '--of-category-style': t.category_style,
    '--of-section-header': t.section_header,
    '--of-item-card-style': t.item_card_style,
    '--of-grid-columns': t.grid_columns,
    '--of-cart-style': t.cart_style,
    '--of-badge-style': t.badge_style,
  };
}