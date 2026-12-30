// Resolves the opt-in `layout_*` variant tokens from the Design Studio's Layout
// section into the concrete design_config fields the menu renderers already
// consume (category_style, menu_layout, menu_columns, card_shadow, footer_menu_style,
// logo_shape, cart_style, order_type_tabs, …).
//
// "classic" (the default) NEVER overrides — so a vendor who never opens the
// Layout section sees today's menu unchanged. Only an explicitly chosen variant
// takes effect, and it wins over the equivalent concrete field.
//
// Applied in the live CustomerMenu and both Design Studio previews
// (MenuMobilePreview, WebMenuPreview) so a selection is visible everywhere.

const blendWithWhite = (hex, primaryAmount) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return '#FFFFFF';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (c) => Math.round(c * (1 - primaryAmount) + 255 * primaryAmount);
  return `#${[mix(r), mix(g), mix(b)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
};

export function resolveLayoutConfig(input = {}) {
  const out = { ...input };
  const isClassic = (v) => !v || v === 'classic';

  // --- Card style ----------------------------------------------------------
  const card = out.layout_card_style;
  if (!isClassic(card)) {
    if (card === 'elevated') { out.card_shadow = true; out.card_border_style = 'none'; }
    else if (card === 'outlined') { out.card_shadow = false; out.card_border_style = 'solid'; }
    else if (card === 'flat') { out.card_shadow = false; out.card_border_style = 'none'; }
    else if (card === 'tinted') {
      out.card_shadow = false; out.card_border_style = 'none';
      out.card_bg_color = blendWithWhite(out.primary_color || '#3B82F6', 0.08);
    }
  }

  // --- Item card layout ----------------------------------------------------
  const item = out.layout_item_card_style;
  if (!isClassic(item)) {
    if (item === 'image_top') { out.menu_layout = 'grid'; out.menu_columns = 2; out.item_image_display = 'show'; }
    else if (item === 'image_left') { out.menu_layout = 'list'; out.menu_columns = 1; out.item_image_display = 'show'; }
    else if (item === 'text_compact') { out.menu_layout = 'list'; out.menu_columns = 1; out.item_image_display = 'hide'; }
    else if (item === 'large_photo') { out.menu_layout = 'grid'; out.menu_columns = 1; out.item_image_display = 'show'; }
  }

  // --- Category layout ----------------------------------------------------
  const cat = out.layout_category_style;
  if (!isClassic(cat)) {
    if (cat === 'circle_thumbs') out.category_style = 'circular';
    else if (cat === 'text_tabs') out.category_style = 'tabs';
    else if (cat === 'grid_cards') out.category_style = 'rounded';
    else if (cat === 'sidebar_list') { out.category_style = 'circular'; out.web_nav_style = 'sidebar'; }
    else if (cat === 'list_rows') out.category_style = 'list_rows';
  }

  // --- Mobile nav style ----------------------------------------------------
  const mnav = out.layout_mobile_nav_style;
  if (!isClassic(mnav)) {
    if (mnav === 'floating_pill') out.footer_menu_style = 'pill';
    else if (mnav === 'bottom_bar') out.footer_menu_style = 'flat';
    // 'none' is honoured by the renderer gating the footer nav off.
  }

  // --- Logo layout ---------------------------------------------------------
  const logo = out.layout_logo_style;
  if (!isClassic(logo)) {
    if (logo === 'none') out.show_logo = false;
    else {
      // Layout owns the logo's shape/position/size — NOT its visibility.
      // The Brand "Show Logo" toggle (show_logo) owns visibility, so we must
      // not force it true here. Forcing it silently overrode the toggle for any
      // vendor who had set a layout_logo_style (e.g. circle_overlap).
      if (logo === 'square_tile') out.logo_shape = 'square';
      else if (logo === 'circle_overlap') { out.logo_shape = 'circle'; out.logo_position = 'center'; }
      else if (logo === 'inline_small') { out.logo_position = 'left'; out.logo_size = 36; }
    }
  }

  // --- Hero style ----------------------------------------------------------
  const hero = out.layout_hero_style;
  if (!isClassic(hero)) {
    if (hero === 'solid_band' || hero === 'gradient') {
      out.header_bg = out.primary_color || '#3B82F6';
      out.header_bg_opacity = 100;
    } else if (hero === 'minimal') out.header_layout = 'minimal-bar';
    else if (hero === 'split') out.header_layout = 'split';
    else if (hero === 'photo') out.header_layout = 'overlay';
  }

  // --- Cart layout (consumed via mapCustomerMenuConfig style flags) --------
  const cart = out.layout_cart_style;
  if (!isClassic(cart)) {
    if (cart === 'right_rail') { out.cart_style = 'header_button'; out.right_rail = 'sidebar_rail'; }
    else if (cart === 'floating_fab') { out.cart_style = 'floating_fab'; out.right_rail = 'none'; }
    else if (cart === 'bottom_bar') { out.cart_style = 'bottom_bar'; out.right_rail = 'none'; }
  }

  // --- Action bar (order-type tabs) ---------------------------------------
  const bar = out.layout_action_bar_style;
  if (!isClassic(bar)) out.order_type_tabs = 'pills';

  return out;
}

// --- Surface-specific layout resolution ------------------------------------
// layout_variant is the shared default; web_layout_variant /
// mobile_layout_variant are optional per-surface overrides (same pattern as
// web_columns / web_max_width). Resolution order per surface is ALWAYS
// override → shared → 'classic'. An override equal to 'classic' is a real
// choice — it deliberately opts that surface out of a shared drill_in/foodgo
// (e.g. Drill-In on mobile, Classic on web). Unset overrides inherit, so
// every vendor with only layout_variant set sees exactly what they see today.
//
// The resolved value is then VALIDATED against the registry's registered
// options (single source of truth: base44/shared/designSettingsRegistry.ts,
// re-exported here). Anything unrecognised, empty or absent coerces to
// 'classic' — the always-working default — so a typo'd or retired stored
// token can never dispatch the menu into a broken layout. The drift assertion
// in tests/designConfigConsistency.test.js (d) ties this list to the registry.
import { OPTION_SETS } from './designSettingsRegistry';

const LAYOUT_VARIANTS = OPTION_SETS.layout_variant || ['classic', 'foodgo', 'drillin'];

export function resolveLayoutVariant(config = {}, surface = 'web') {
  const overrideKey = surface === 'web' ? 'web_layout_variant' : 'mobile_layout_variant';
  // Default template per surface: the WEB menu now defaults to 'storefront' for
  // every store (it replaces the old classic web menu); mobile stays 'classic'.
  // A vendor can still override the web surface to any other variant via
  // web_layout_variant / layout_variant. Unrecognised/retired tokens coerce to
  // the surface default so a bad stored value can never break the layout.
  const surfaceDefault = surface === 'web' ? 'storefront' : 'classic';
  const resolved = config[overrideKey] || config.layout_variant || surfaceDefault;
  return LAYOUT_VARIANTS.includes(resolved) ? resolved : surfaceDefault;
}

// True when EITHER surface resolves to the variant. The Design Studio uses
// this (not a raw layout_variant check) to show variant-specific editors and
// scope notices even when the variant comes from a surface override rather
// than the shared key — otherwise a mobile-only Drill-In vendor would have no
// way to reach the Drill-In home-card editor.
export function usesLayoutVariant(config = {}, variant) {
  return resolveLayoutVariant(config, 'web') === variant
    || resolveLayoutVariant(config, 'mobile') === variant;
}

export default resolveLayoutConfig;