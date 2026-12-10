// Maps a vendor's PublicVendorProfile.design_config into:
//   - `config`: a ThemeProvider token config. Each token value mirrors today's
//     `design.X || <todayDefault>` inline fallback, so the customer menu can
//     swap `design.X || default` → `var(--of-*)` as a no-op.
//   - `style`: the variant-style flags. Every flag defaults to the value that
//     reproduces TODAY's single-column customer menu, so the Midnight render is
//     pixel-identical to the pre-token page BY CONSTRUCTION — the classic
//     branch IS today's code path, and the new variant branches render null.
//
// New design_config fields (hero_style, order_type_tabs, right_rail, …) are
// opt-in: a vendor who doesn't set them gets today's layout.
//
// IMPORTANT: the font is passed as a comma-separated stack so buildTokens does
// NOT inject a Google Font — today's customer menu does not load Inter, and
// injecting it would change the rendered font and break pixel-identity.

export function mapCustomerMenuConfig(design = {}) {
  const vendorFont = design.font_family || 'Inter';
  // Comma stack → injectGoogleFont skips (family.includes(',')) → no network
  // font load, matching today's behaviour. The vendor family stays first in
  // the stack so variant components pick it up once a font is actually loaded.
  const fontFamilyStack = vendorFont.includes(',')
    ? vendorFont
    : `${vendorFont}, ui-sans-serif, system-ui, sans-serif`;

  const config = {
    primary_color: design.primary_color || '#3B82F6',
    accent_color: design.accent_color || '#F59E0B',
    background_color: design.background_color || '#FFFFFF',
    card_bg_color: design.card_bg_color || '#FFFFFF',
    header_bg: design.header_bg || '#E5E7EB',
    header_fg: design.header_text_color || '#000000',
    // Inherited text colour — matches today's body (text-foreground ≈ #0a0a0a).
    text_color: '#0a0a0a',
    text_heading: '#111827', // gray-900
    text_body: '#4b5563',    // gray-600
    text_muted: '#6b7280',   // gray-500
    card_border_color: '#f3f4f6', // gray-100 (menu grid gutters)
    color_border: '#e5e7eb',         // gray-200 (sticky bar / dividers)
    font_family: fontFamilyStack,
    font_size: design.font_size || 16,
    font_weight: design.font_weight || 400,
    card_border_radius: 12,   // rounded-xl
    radius_pill: 9999,         // full pill
    fs_header_title: design.header_text_size || 24,
    theme: 'light',
  };

  const style = {
    hero_style: design.hero_style || 'classic',
    order_type_tabs: design.order_type_tabs || 'hidden',
    book_a_table: design.book_a_table === true,
    item_card_style: design.item_card_style || 'classic',
    category_style: design.category_style || 'classic',
    cart_style: design.cart_style || 'header_button',
    right_rail: design.right_rail || 'none',
    mobile_nav_style: design.mobile_nav_style || 'classic',
  };

  return { config, style };
}