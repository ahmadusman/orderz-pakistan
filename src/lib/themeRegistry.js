// Canonical registry of every themeable property for the web menu.
//
// This is the FOUNDATION layer (prompt 1): a single source of truth defining
// each themeable token — its id, label, type, valid range/options, default,
// the Design Studio section it belongs to, and the `source` field it reuses on
// PublicVendorProfile.design_config (so we never duplicate storage).
//
// `source` is the existing design_config key when one already exists (reused),
// or null when the token is genuinely new and will be added to design_config
// when the picker lands (prompt 2). No new entity, no new backend function —
// theme values persist on the same design_config object the Design Studio
// already writes.
//
// Defaults reproduce the CURRENT web menu exactly. Derived tokens
// (primary_fg, accent_fg, text, text_muted) default to null and are resolved
// at render time via readableOn()/color-mix — matching today's computed
// behaviour — unless a vendor overrides them.
//
// Pure data + helpers, no imports except the shared font list (single source).

import { FONTS } from '@/lib/designSettingsRegistry';

// Density multiplier map (compact 0.85, normal 1.0, roomy 1.2). Mirrors
// themeUtils.DENSITY_UNIT so the registry is the documented home for the
// web-menu density set (a 3-option subset of the picker's 4-option set).
export const DENSITY_OPTIONS = ['compact', 'normal', 'roomy'];

// Declared font weights only — Google Fonts is never asked for the whole
// family. Matches themeUtils.DECLARED_WEIGHTS.
export const DECLARED_WEIGHTS = ['400', '500', '700'];

export const THEME_TOKENS = [
  // ── COLOUR ──────────────────────────────────────────────────────────────
  { id: 'primary', label: 'Primary', type: 'colour', section: 'colour', default: '#3B82F6', source: 'primary_color' },
  { id: 'primary_fg', label: 'Primary Text', type: 'colour', section: 'colour', default: null, source: null, derived: 'readableOn:primary' },
  { id: 'accent', label: 'Accent', type: 'colour', section: 'colour', default: '#F59E0B', source: 'accent_color' },
  { id: 'secondary', label: 'Secondary', type: 'colour', section: 'colour', default: '#7C3AED', source: 'secondary_color' },
  { id: 'accent_fg', label: 'Accent Text', type: 'colour', section: 'colour', default: null, source: null, derived: 'readableOn:accent' },
  { id: 'page_bg', label: 'Page Background', type: 'colour', section: 'colour', default: '#FFFFFF', source: 'background_color' },
  { id: 'card_bg', label: 'Card Background', type: 'colour', section: 'colour', default: '#FFFFFF', source: 'card_bg_color' },
  { id: 'card_border', label: 'Card Border', type: 'colour', section: 'colour', default: '#F3F4F6', source: 'card_border_color' },
  { id: 'header_bg', label: 'Header Background', type: 'colour', section: 'colour', default: '#E5E7EB', source: 'header_bg' },
  { id: 'header_fg', label: 'Header Text', type: 'colour', section: 'colour', default: '#000000', source: 'header_text_color' },
  { id: 'text', label: 'Body Text', type: 'colour', section: 'colour', default: null, source: 'text_color', derived: 'readableOn:page_bg' },
  { id: 'text_muted', label: 'Muted Text', type: 'colour', section: 'colour', default: null, source: 'text_muted', derived: 'mix:text,60' },
  { id: 'success', label: 'Success', type: 'colour', section: 'colour', default: '#16A34A', source: 'color_success' },
  { id: 'danger', label: 'Danger', type: 'colour', section: 'colour', default: '#DC2626', source: 'color_danger' },
  { id: 'warning', label: 'Warning', type: 'colour', section: 'colour', default: '#EA580C', source: 'color_warning' },
  { id: 'info', label: 'Info', type: 'colour', section: 'colour', default: '#4F46E5', source: 'color_info' },
  { id: 'star', label: 'Star', type: 'colour', section: 'colour', default: '#FFB400', source: 'color_star' },

  // ── TYPE ────────────────────────────────────────────────────────────────
  { id: 'display_font', label: 'Display Font', type: 'font', section: 'type', default: 'Inter', options: FONTS, source: null },
  { id: 'body_font', label: 'Body Font', type: 'font', section: 'type', default: 'Inter', options: FONTS, source: 'font_family' },
  { id: 'display_weight', label: 'Display Weight', type: 'select', section: 'type', default: '700', options: DECLARED_WEIGHTS, source: null },
  { id: 'body_weight', label: 'Body Weight', type: 'select', section: 'type', default: '400', options: DECLARED_WEIGHTS, source: 'font_weight' },
  { id: 'display_case', label: 'Display Case', type: 'select', section: 'type', default: 'none', options: ['none', 'uppercase'], source: null },
  { id: 'display_tracking', label: 'Display Tracking', type: 'number', section: 'type', min: -0.05, max: 0.2, step: 0.01, default: 0, unit: 'em', source: null },
  { id: 'base_size', label: 'Base Size', type: 'number', section: 'type', min: 12, max: 22, step: 1, default: 16, unit: 'px', source: 'font_size' },
  { id: 'scale', label: 'Type Scale', type: 'number', section: 'type', min: 1.1, max: 1.5, step: 0.05, default: 1.25, source: null },

  // ── SHAPE ───────────────────────────────────────────────────────────────
  { id: 'radius_card', label: 'Card Radius', type: 'number', section: 'shape', min: 0, max: 40, step: 1, default: 12, unit: 'px', source: 'card_border_radius' },
  { id: 'radius_button', label: 'Button Radius', type: 'number', section: 'shape', min: 0, max: 999, step: 1, default: 8, unit: 'px', source: null },
  { id: 'radius_chip', label: 'Chip Radius', type: 'number', section: 'shape', min: 0, max: 999, step: 1, default: 9999, unit: 'px', source: 'radius_chip' },
  { id: 'radius_image', label: 'Image Radius', type: 'number', section: 'shape', min: 0, max: 999, step: 1, default: 12, unit: 'px', source: null },
  { id: 'border_width', label: 'Border Width', type: 'number', section: 'shape', min: 0, max: 8, step: 1, default: 1, unit: 'px', source: 'shape_border_width' },
  { id: 'shadow', label: 'Shadow', type: 'select', section: 'shape', default: 'md', options: ['none', 'sm', 'md', 'lg'], source: null },
  { id: 'density', label: 'Density', type: 'select', section: 'shape', default: 'normal', options: DENSITY_OPTIONS, source: 'density' },
  { id: 'card_gap', label: 'Card Gap', type: 'number', section: 'shape', min: 0, max: 32, step: 1, default: 12, unit: 'px', source: 'card_gap' },
  { id: 'card_padding', label: 'Card Padding', type: 'number', section: 'shape', min: 0, max: 24, step: 1, default: 12, unit: 'px', source: 'card_padding' },
  { id: 'section_gap', label: 'Section Gap', type: 'number', section: 'shape', min: 0, max: 64, step: 2, default: 24, unit: 'px', source: 'section_gap' },

  // ── LAYOUT ─────────────────────────────────────────────────────────────
  { id: 'hero_style', label: 'Hero Style', type: 'select', section: 'layout', default: 'photo', options: ['photo', 'solid_band', 'gradient', 'split', 'minimal'], source: 'layout_hero_style' },
  { id: 'logo_style', label: 'Logo Style', type: 'select', section: 'layout', default: 'circle_overlap', options: ['circle_overlap', 'square_tile', 'inline_small', 'none'], source: 'layout_logo_style' },
  { id: 'header_style', label: 'Header Style', type: 'select', section: 'layout', default: 'sticky', options: ['sticky', 'static'], source: null },
  { id: 'category_style', label: 'Category Style', type: 'select', section: 'layout', default: 'circle_thumbs', options: ['circle_thumbs', 'text_tabs', 'sidebar_list', 'list_rows', 'grid_cards'], source: 'layout_category_style' },
  { id: 'section_header', label: 'Section Header', type: 'select', section: 'layout', default: 'plain', options: ['plain', 'banner_band'], source: null },
  { id: 'item_card_style', label: 'Item Card Style', type: 'select', section: 'layout', default: 'image_right', options: ['image_right', 'image_top', 'text_compact', 'large_photo'], source: 'layout_item_card_style' },
  { id: 'grid_columns', label: 'Grid Columns', type: 'select', section: 'layout', default: '2', options: ['1', '2', '3', 'auto'], source: null },
  { id: 'cart_style', label: 'Cart Style', type: 'select', section: 'layout', default: 'right_rail', options: ['right_rail', 'floating_fab', 'bottom_bar'], source: 'layout_cart_style' },
  { id: 'badge_style', label: 'Badge Style', type: 'select', section: 'layout', default: 'tag', options: ['tag', 'pill', 'none'], source: null },
];

export const THEME_TOKENS_BY_ID = THEME_TOKENS.reduce((acc, t) => {
  acc[t.id] = t;
  return acc;
}, {});

// The default theme — values reproduce the CURRENT web menu exactly. Derived
// tokens are null here and resolved by buildWebMenuTokens at render time.
export const DEFAULT_THEME = THEME_TOKENS.reduce((acc, t) => {
  acc[t.id] = t.default;
  return acc;
}, {});

export const THEME_SECTIONS = [
  { id: 'colour', label: 'Colour' },
  { id: 'type', label: 'Type' },
  { id: 'shape', label: 'Shape' },
  { id: 'layout', label: 'Layout' },
];

// Merge a partial theme (e.g. a vendor's stored design_config subset, or a
// hardcoded sample) over DEFAULT_THEME. Null/undefined keys keep the default.
export function resolveTheme(partial = {}) {
  const out = { ...DEFAULT_THEME };
  for (const key of Object.keys(DEFAULT_THEME)) {
    if (partial[key] != null && partial[key] !== '') out[key] = partial[key];
  }
  return out;
}