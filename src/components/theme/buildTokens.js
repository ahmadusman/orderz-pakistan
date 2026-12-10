// Maps a design-config object (preset or live PublicVendorProfile.design_config
// subset) into a flat record of `--of-*` CSS custom properties. The ThemeProvider
// spreads this onto a single wrapper element; everything inside derives from it.
//
// No colour / radius / font / shadow / font-size is hardcoded here either —
// every value is either taken from the config or derived from another token.
//
// The landing-page tokens (header_*, icon_*, chip_*, card_border_color, etc.)
// default to the "Midnight" values so that the vendor landing page is
// pixel-identical to its pre-token look when rendered with the Midnight preset.
// Other presets inherit these defaults for the fields they do not override
// (they do not render the landing page, so there is no visual clash).

import {
  DENSITY_UNIT,
  TYPE_SCALE_RATIO,
  injectGoogleFont,
  fontStack,
  readableOn,
} from './themeUtils';

const DEFAULTS = {
  primary_color: '#2563EB',
  secondary_color: '#7C3AED',
  accent_color: '#F59E0B',
  background_color: '#FFFFFF',
  card_bg_color: '#FFFFFF',
  color_star: '#FFB400',
  color_success: '#16A34A',
  color_danger: '#DC2626',
  color_warning: '#EA580C',
  color_info: '#4F46E5',
  font_family: 'Inter',
  font_size: 16,
  font_weight: 400,
  density: 'normal',
  page_padding: 16,
  card_gap: 12,
  card_padding: 16,
  section_gap: 24,
  card_border_radius: 12,
  button_shape: 'rounded',
  card_shadow: true,
  shadow_intensity: 10,
  card_shadow_value: null,
  shape_border_width: 1,
  theme: 'light',
  text_color: null,

  // Landing-page tokens — defaults reproduce the original (pre-token) look.
  header_bg: '#1f2937',
  header_fg: '#ffffff',
  link_color: '#2563eb',
  chip_bg: '#f5f5f5',
  chip_fg: '#171717',
  radius_chip: 9999,
  card_border_color: '#e5e5e5',
  icon_location_bg: '#eff6ff',
  icon_location_fg: '#2563eb',
  icon_hours_bg: '#fffbeb',
  icon_hours_fg: '#d97706',
  icon_delivery_bg: '#f0fdf4',
  icon_delivery_fg: '#16a34a',
  icon_contact_bg: '#faf5ff',
  icon_contact_fg: '#9333ea',
  radius_icon: 9999,
  badge_pickup_bg: '#3b82f6',
  badge_delivery_bg: '#22c55e',
  badge_fg: '#ffffff',
  text_heading: '#111827',
  text_body: '#4b5563',
  text_muted: '#9ca3af',
  text_contact: '#374151',
  footer_bg: '#ffffff',
  footer_border: '#e5e7eb',
  logo_border: '#ffffff',
  logo_bg: '#ffffff',
  radius_logo: 16,
  shadow_logo: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)',
  hero_overlay_strong: 'rgba(0,0,0,0.8)',
  hero_overlay_medium: 'rgba(0,0,0,0.4)',
  hero_overlay_light: 'rgba(0,0,0,0.2)',
  fs_hero_title: 36,
  fs_hero_desc: 16,
  fs_body: 14,
  fs_card_title: 16,
  fs_chip: 14,
  fs_link: 14,
  fs_badge: 12,

  // Customer-menu shared tokens (defaults reproduce the pre-token menu).
  fs_header_title: 24,
  color_border: '#e5e7eb',
  radius_pill: 9999,
};

const BUTTON_RADIUS = { pill: '999px', rounded: '8px', square: '2px' };

export function buildTokens(config) {
  const c = { ...DEFAULTS, ...(config || {}) };

  // Spacing — everything padding/gap derives from the space-unit.
  const spaceUnit = DENSITY_UNIT[c.density] ?? DENSITY_UNIT.normal;
  const px = (n) => `${Math.round(n * spaceUnit * 100) / 100}px`;

  // Type ramp — base_size * ratio^n for n in [-2 .. 4].
  const base = Number(c.font_size) || 16;
  const step = (n) => `${Math.round(base * TYPE_SCALE_RATIO ** n * 100) / 100}px`;

  // Shadow — scaled by shadow_intensity unless an exact CSS value is supplied
  // (Midnight supplies shadow-sm verbatim for pixel-identity).
  const intensity = Number(c.shadow_intensity) || 0;
  const computedShadow = `0 ${intensity / 5}px ${intensity}px rgba(0,0,0,0.08)`;
  const shadow =
    c.card_shadow === false ? 'none' : c.card_shadow_value || computedShadow;

  // Readable foregrounds derived from their backgrounds, never hardcoded.
  const onPrimary = readableOn(c.primary_color);
  const onAccent = readableOn(c.accent_color);
  const text = c.text_color || readableOn(c.background_color);
  const onCard = readableOn(c.card_bg_color);

  // Inject the web font (declared weights only, once per page). Build the stack.
  injectGoogleFont(c.font_family);
  const family = fontStack(c.font_family);

  return {
    '--of-color-primary': c.primary_color,
    '--of-color-secondary': c.secondary_color,
    '--of-color-accent': c.accent_color,
    '--of-color-bg': c.background_color,
    '--of-color-card': c.card_bg_color,
    '--of-color-star': c.color_star,
    '--of-color-success': c.color_success,
    '--of-color-danger': c.color_danger,
    '--of-color-warning': c.color_warning,
    '--of-color-info': c.color_info,
    '--of-color-on-primary': onPrimary,
    '--of-color-on-accent': onAccent,
    '--of-color-text': text,
    '--of-color-on-card': onCard,
    '--of-color-muted': `color-mix(in srgb, ${text} 60%, transparent)`,

    '--of-font-family': family,
    '--of-font-weight-body': String(c.font_weight || 400),
    '--of-font-weight-medium': '500',
    '--of-font-weight-heading': '700',

    '--of-text-xs': step(-2),
    '--of-text-sm': step(-1),
    '--of-text-base': step(0),
    '--of-text-lg': step(1),
    '--of-text-xl': step(2),
    '--of-text-2xl': step(3),
    '--of-text-3xl': step(4),

    '--of-space-unit': String(spaceUnit),
    '--of-page-padding': px(c.page_padding),
    '--of-card-gap': px(c.card_gap),
    '--of-card-padding': px(c.card_padding),
    '--of-section-gap': px(c.section_gap),
    '--of-control-gap': px(8),

    '--of-radius-sm': '4px',
    '--of-radius-card': `${c.card_border_radius}px`,
    '--of-radius-button': BUTTON_RADIUS[c.button_shape] || BUTTON_RADIUS.rounded,

    '--of-border-width': `${c.shape_border_width}px`,
    '--of-border-color': `color-mix(in srgb, ${text} 12%, transparent)`,

    '--of-shadow-card': shadow,

    '--of-transition-duration': '180ms',

    '--of-theme': c.theme || 'light',

    // Landing-page tokens (Midnight defaults reproduce the original look).
    '--of-color-header-bg': c.header_bg,
    '--of-color-header-fg': c.header_fg,
    '--of-color-header-fg-soft': `color-mix(in srgb, ${c.header_fg} 90%, transparent)`,
    '--of-color-link': c.link_color,
    '--of-color-chip-bg': c.chip_bg,
    '--of-color-chip-fg': c.chip_fg,
    '--of-radius-chip': `${c.radius_chip}px`,
    '--of-color-card-border': c.card_border_color,
    '--of-color-icon-location-bg': c.icon_location_bg,
    '--of-color-icon-location-fg': c.icon_location_fg,
    '--of-color-icon-hours-bg': c.icon_hours_bg,
    '--of-color-icon-hours-fg': c.icon_hours_fg,
    '--of-color-icon-delivery-bg': c.icon_delivery_bg,
    '--of-color-icon-delivery-fg': c.icon_delivery_fg,
    '--of-color-icon-contact-bg': c.icon_contact_bg,
    '--of-color-icon-contact-fg': c.icon_contact_fg,
    '--of-radius-icon': `${c.radius_icon}px`,
    '--of-color-badge-pickup-bg': c.badge_pickup_bg,
    '--of-color-badge-delivery-bg': c.badge_delivery_bg,
    '--of-color-badge-fg': c.badge_fg,
    '--of-color-heading': c.text_heading,
    '--of-color-body': c.text_body,
    '--of-color-text-muted': c.text_muted,
    '--of-color-contact': c.text_contact,
    '--of-color-footer-bg': c.footer_bg,
    '--of-color-footer-border': c.footer_border,
    '--of-color-logo-border': c.logo_border,
    '--of-color-logo-bg': c.logo_bg,
    '--of-radius-logo': `${c.radius_logo}px`,
    '--of-shadow-logo': c.shadow_logo,
    '--of-hero-overlay-strong': c.hero_overlay_strong,
    '--of-hero-overlay-medium': c.hero_overlay_medium,
    '--of-hero-overlay-light': c.hero_overlay_light,
    '--of-fs-hero-title': `${c.fs_hero_title}px`,
    '--of-fs-hero-desc': `${c.fs_hero_desc}px`,
    '--of-fs-body': `${c.fs_body}px`,
    '--of-fs-card-title': `${c.fs_card_title}px`,
    '--of-fs-chip': `${c.fs_chip}px`,
    '--of-fs-link': `${c.fs_link}px`,
    '--of-fs-badge': `${c.fs_badge}px`,

    // Customer-menu shared tokens.
    '--of-fs-header-title': `${c.fs_header_title}px`,
    '--of-color-border': c.color_border,
    '--of-radius-pill': `${c.radius_pill}px`,
  };
}