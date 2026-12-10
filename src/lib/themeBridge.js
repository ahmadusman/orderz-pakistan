// Bridges a vendor's resolved design_config (already through resolveLayoutConfig)
// into the web-menu theme shape (themeRegistry). Reuses existing design_config
// fields — no new entity, no new backend function.
//
// PIXEL-SAFETY: every value defaults to what TODAY's classic menu renders, so
// the default token set reproduces the live menu exactly. Two deliberate
// choices to stay byte-identical:
//   1. Fonts are passed as a comma stack so buildWebMenuTokens does NOT inject a
//      Google Font — today's customer menu does not load Inter from Google
//      Fonts (mapCustomerMenuConfig did the same). Injection is deferred until
//      the picker lands.
//   2. text / text_muted are pinned to today's values (#0a0a0a / #6b7280) rather
//      than derived, so the wrapper's inherited colour does not shift.
//
// Layout tokens map the existing layout_* fields onto the new variant names,
// where the "today's" variant is the default (photo, circle_overlap, …).

import { resolveTheme } from '@/lib/themeRegistry';

const SYSTEM_STACK = 'ui-sans-serif, system-ui, -apple-system, sans-serif';

function commaStack(font) {
  const f = font || 'Inter';
  return f.includes(',') ? f : `${f}, ${SYSTEM_STACK}`;
}

const mapHero = (v) => (!v || v === 'classic' || v === 'photo' ? 'photo' : v);
const mapLogo = (v) => (!v || v === 'classic' || v === 'circle_overlap' ? 'circle_overlap' : v);
function mapCategory(v) {
  if (!v || v === 'classic' || v === 'circle_thumbs' || v === 'circular') return 'circle_thumbs';
  if (v === 'text_tabs' || v === 'tabs' || v === 'text' || v === 'tab-bar') return 'text_tabs';
  if (v === 'sidebar_list' || v === 'sidebar') return 'sidebar_list';
  if (v === 'list_rows') return 'list_rows';
  if (v === 'grid_cards' || v === 'rounded' || v === 'square') return 'grid_cards';
  return 'circle_thumbs';
}
function mapItem(v) {
  if (!v || v === 'classic' || v === 'image_left' || v === 'image_right') return 'image_right';
  return v; // image_top | text_compact | large_photo
}
function mapCart(v) {
  if (!v || v === 'classic' || v === 'right_rail' || v === 'header_button') return 'right_rail';
  return v; // floating_fab | bottom_bar
}

export function mapDesignToTheme(design = {}) {
  const fontStack = commaStack(design.font_family);
  const densityRaw = design.density || 'normal';
  const density = ['compact', 'normal', 'roomy'].includes(densityRaw) ? densityRaw : 'normal';

  const theme = resolveTheme({
    // Colour (reused from design_config)
    primary: design.primary_color || '#3B82F6',
    accent: design.accent_color || '#F59E0B',
    secondary: design.secondary_color,
    page_bg: design.background_color || '#FFFFFF',
    card_bg: design.card_bg_color || '#FFFFFF',
    card_border: design.card_border_color || '#F3F4F6',
    header_bg: design.header_bg || '#E5E7EB',
    header_fg: design.header_text_color || '#000000',
    success: design.color_success || '#16A34A',
    danger: design.color_danger || '#DC2626',
    warning: design.color_warning || '#EA580C',
    info: design.color_info || '#4F46E5',
    star: design.color_star || '#FFB400',
    // Pinned to today's values so the wrapper's inherited colour does not shift
    text: '#0a0a0a',
    text_muted: '#6b7280',
    // Type
    display_font: fontStack,
    body_font: fontStack,
    base_size: design.font_size || 16,
    body_weight: design.font_weight,
    // Shape
    radius_card: design.card_border_radius || 12,
    border_width: design.shape_border_width || 1,
    density,
    card_gap: design.card_gap,
    card_padding: design.card_padding,
    section_gap: design.section_gap,
    // Card effects — strictly opt-in. card_shadow OFF passes undefined so
    // resolveTheme keeps the registry default 'md': the square-tile logo box
    // and the variant rails consume --of-shadow-card unconditionally and a
    // 'none' default would strip their shadow. When ON, shadow_intensity
    // (0-30) picks the level.
    shadow: design.card_shadow === true
      ? (design.shadow_intensity == null ? 'md'
        : design.shadow_intensity <= 0 ? 'none'
        : design.shadow_intensity <= 10 ? 'sm'
        : design.shadow_intensity <= 20 ? 'md' : 'lg')
      : undefined,
    // Layout
    hero_style: mapHero(design.layout_hero_style),
    logo_style: mapLogo(design.layout_logo_style),
    category_style: mapCategory(design.layout_category_style),
    item_card_style: mapItem(design.layout_item_card_style),
    cart_style: mapCart(design.layout_cart_style),
    grid_columns: String(design.web_columns || design.menu_columns || '2'),
    section_header: design.section_header || 'plain',
    badge_style: 'tag',
  });
  // page_padding is not a THEME_TOKENS entry (the type/shape picker doesn't
  // expose it), so resolveTheme drops it — attach it after resolving so
  // buildWebMenuTokens can emit --of-page-padding from the SpacingCard value
  // (default 16 = the pre-token hardcoded token value).
  theme.page_padding = design.page_padding;
  return theme;
}