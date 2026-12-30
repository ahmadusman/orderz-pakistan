// Canonical registry of EVERY design setting the Design Studio exposes.
//
// Single source of truth: the Design Studio sections AND the admin template
// editor both render from this registry, so a setting added here is available
// everywhere with no mirrored list to forget. Mirrors the `design_config`
// object stored on PublicVendorProfile. The parity test guarantees the
// Design Studio's SECTION_FIELDS and this registry never drift.
//
// Pure data + functions — safe in both the Deno backend and Vite. (The single
// import below is also pure data, from the same shared directory.)
import { DRILLIN_BLOCK_IDS, DEFAULT_DRILLIN_HOME_BLOCKS } from './drillinHomeBlocks.ts';

export const FONTS = [
  'Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins',
  'Raleway', 'Ubuntu', 'Nunito', 'Playfair Display', 'Merriweather',
  'Source Sans 3', 'Work Sans', 'DM Sans',
];

export const SURFACES = ['shared', 'web', 'mobile'] as const;

export const OPTION_SETS = {
  theme: ['light', 'dark'],
  font_family: FONTS,
  logo_shape: ['circle', 'rounded', 'square'],
  logo_position: ['center', 'left', 'right'],
  image_shape: ['circle', 'rounded', 'square'],
  button_style: ['filled', 'outline'],
  button_shape: ['pill', 'rounded', 'square'],
  icon_style: ['solid', 'outline'],
  search_style: ['rounded', 'square', 'pill', 'minimal'],
  category_style: ['circular', 'rounded', 'square', 'tab-bar', 'text'],
  category_card_size: ['small', 'medium', 'large'],
  menu_layout: ['grid', 'list', 'compact'],
  featured_style: ['strip', 'story'],
  card_border_style: ['none', 'solid'],
  density: ['compact', 'normal', 'comfortable', 'roomy'],
  splash_animation: ['fade', 'slide', 'zoom'],
  footer_menu_style: ['curved', 'flat', 'floating', 'pill', 'notch-dark', 'notch-pink', 'bold-red-bar', 'cherry-bar', 'orange-bar', 'crimson-bar', 'teal-bar', 'coral-bar', 'amber-bar', 'pakistan-notch'],
  web_max_width: ['narrow', 'standard', 'wide', 'full'],
  web_nav_style: ['top-bar', 'sidebar', 'centered'],
  web_search_placement: ['in-header', 'above-menu', 'sticky'],
  hero_text_position: ['center', 'left', 'right'],
  hero_text_align: ['left', 'center', 'right'],
  // layout-variant tokens (structural layout choices, shared across surfaces
  // unless a surface-specific override is warranted).
  layout_hero_style: ['classic', 'photo', 'solid_band', 'gradient', 'split', 'minimal'],
  layout_logo_style: ['classic', 'square_tile', 'circle_overlap', 'inline_small', 'none'],
  layout_action_bar_style: ['classic', 'segmented', 'pills'],
  layout_card_style: ['classic', 'elevated', 'outlined', 'flat', 'tinted'],
  layout_category_style: ['classic', 'circle_thumbs', 'text_tabs', 'sidebar_list', 'list_rows', 'grid_cards'],
  layout_item_card_style: ['classic', 'image_top', 'image_left', 'image_right', 'text_compact', 'large_photo'],
  layout_cart_style: ['classic', 'right_rail', 'floating_fab', 'bottom_bar'],
  layout_mobile_nav_style: ['classic', 'floating_pill', 'bottom_bar', 'none'],
  // section header treatment — a layout token presets use (Bold/Desi set
  // 'banner_band'). Not surface-specific.
  section_header: ['plain', 'banner_band'],
  // Drill-In home hero card (mobile-only layout) media type.
  drillin_hero_media: ['default', 'image', 'video'],
  // Drill-In home Banners block display mode.
  drillin_banner_display: ['carousel', 'stacked'],
  // Top-level layout template. 'classic' = the standard customisable menu;
  // 'foodgo' = the fixed app-style Foodgo dashboard (only colour, font and
  // columns apply — see FoodgoScopeNotice in the Design Studio);
  // 'drillin' = the quick-serve three-screen flow (Home → Categories → Items)
  // on mobile, with a promotional landing above the classic web menu
  // (see DrillInScopeNotice in the Design Studio).
  // 'showcase' = the full-width storefront web layout
  // (src/components/webmenu/variants/ShowcaseMenu.jsx). Web only: it is absent
  // from mobile_layout_variant because the mobile surface has no showcase
  // renderer, so the phone menu falls back to classic.
  layout_variant: ['classic', 'drillin', 'showcase', 'storefront'],
  // Surface-specific overrides of layout_variant (same web_* pattern as
  // web_columns etc.). Unset = inherit layout_variant, so existing vendors are
  // unaffected. An explicit 'classic' is a real choice: it opts that surface
  // out of a shared drill_in/foodgo (e.g. Drill-In on mobile, Classic on web).
  web_layout_variant: ['classic', 'drillin', 'showcase', 'storefront'],
  mobile_layout_variant: ['classic', 'drillin'],
  // Design of the Classic template on the MOBILE / customer-app surface only.
  // 'original' = today's classic menu (default, so existing vendors are
  // unchanged); 'design1' = the app-style home rendered by
  // src/components/classic/ClassicDesign1Menu.jsx. The selectable list lives
  // in src/lib/classicDesigns.js — a new design means a new component plus one
  // id here and one entry there (resolveClassicDesign validates against this).
  classic_design: ['original', 'design1', 'design2', 'spotlight', 'compact', 'gallery', 'rail', 'magazine', 'stories', 'menucard', 'carousel', 'bento', 'ticket', 'tabs', 'lookbook', 'counter', 'pocket', 'split', 'deck', 'market', 'ramadan', 'eidfitr', 'eidadha', 'independence', 'milad', 'shabebarat', 'muharram'],
  // Shape of the Classic Design 1 banner band (banners come from the Banner
  // entity; this only picks how that band lays them out).
  banner_orientation: ['horizontal', 'vertical'],
  // Curated welcome-strip type + size (Classic Design 1's brand-header strip).
  // Ids map to real font stacks / px in src/lib/welcomeStrip.js.
  welcome_strip_font: ['System', 'Rounded', 'Serif', 'Script', 'Condensed'],
  welcome_strip_size: ['Small', 'Medium', 'Large'],
} as const;

// Field groups mirror the Design Studio editing tabs. Order = render order.
export const SECTION_FIELDS: Record<string, string[]> = {
  brand: ['primary_color', 'secondary_color', 'accent_color', 'background_color', 'theme', 'page_padding', 'font_family', 'font_size', 'font_weight', 'custom_background_enabled', 'custom_background_url', 'custom_background_pattern', 'show_logo', 'show_store_name', 'web_seo_title', 'web_seo_description', 'web_seo_og_image', 'web_favicon_url', 'color_star', 'color_success', 'color_danger', 'color_warning', 'color_info'],
  header: ['header_bg', 'header_text_color', 'header_text_size', 'header_bg_opacity', 'hero_enabled', 'hero_headline', 'hero_subheadline', 'hero_text_color', 'hero_text_position', 'hero_text_align', 'hero_height', 'hero_overlay_opacity', 'hero_cta_enabled', 'hero_cta_text', 'hero_cta_url', 'header_video_enabled', 'header_video_url', 'header_video_poster', 'header_video_height', 'header_video_overlay', 'header_video_muted', 'header_video_cuisine', 'header_video_region', 'header_video_style', 'drillin_hero_media', 'drillin_hero_image', 'drillin_hero_video', 'drillin_hero_overlay', 'drillin_hero_headline', 'drillin_show_location_row', 'logo_shape', 'logo_position', 'logo_size', 'sticky_header', 'show_store_description', 'show_rating_in_header', 'show_operating_hours', 'web_sticky_header', 'web_hero_height', 'web_nav_style', 'web_header_bg_image', 'showcase_promo_text', 'showcase_tagline', 'showcase_hero_image', 'showcase_bg_image', 'showcase_banners', 'showcase_show_payment_badges'],
  menu: ['menu_layout', 'menu_columns', 'image_shape', 'image_overlay_opacity', 'show_most_liked_badge', 'show_halal_badge', 'show_vege_badge', 'show_discount_badge', 'show_item_description', 'show_prep_time', 'show_calories', 'show_allergens', 'show_featured', 'featured_title', 'featured_style', 'featured_max', 'show_special_offers', 'special_offers_title', 'card_bg_color', 'card_border_radius', 'card_shadow', 'card_border_style', 'shadow_intensity', 'density', 'card_gap', 'section_gap', 'card_padding', 'sticky_categories', 'show_categories', 'category_style', 'category_card_size', 'show_banner_carousel', 'carousel_interval', 'web_columns', 'web_max_width', 'web_hover_effects', 'web_search_placement', 'shape_border_width'],
  app: ['splash_enabled', 'splash_bg_color', 'splash_bg_image', 'splash_logo_size', 'splash_show_store_name', 'splash_text_color', 'splash_tagline', 'splash_tagline_size', 'splash_duration', 'splash_animation', 'footer_menu_style', 'footer_menu_items', 'footer_show_labels', 'footer_active_color', 'footer_bg_color', 'show_search_bar', 'search_style', 'show_welcome_message', 'welcome_message', 'welcome_message_size', 'welcome_message_weight', 'welcome_bg_color', 'welcome_text_color', 'welcome_message_font', 'button_style', 'button_shape', 'icon_style', 'drillin_home_blocks', 'drillin_about_text', 'drillin_banner_display'],
  layout: ['layout_variant', 'web_layout_variant', 'mobile_layout_variant', 'classic_design', 'banner_orientation', 'welcome_strip_enabled', 'welcome_strip_text', 'welcome_strip_image', 'welcome_strip_color', 'welcome_strip_font', 'welcome_strip_size', 'layout_hero_style', 'layout_logo_style', 'layout_action_bar_style', 'layout_card_style', 'layout_category_style', 'layout_item_card_style', 'layout_cart_style', 'layout_mobile_nav_style', 'section_header', 'branch_label', 'branch_links', 'branch_selector_enabled'],
};

// Human labels for fields without an obvious name.
const LABELS: Record<string, string> = {
  primary_color: 'Primary Colour', secondary_color: 'Secondary Colour', accent_color: 'Accent Colour',
  background_color: 'Background Colour', theme: 'Theme',
  page_padding: 'Page Padding', font_family: 'Font Family', font_size: 'Font Size', font_weight: 'Font Weight',
  custom_background_enabled: 'Custom Background', custom_background_url: 'Custom Background Image',
  custom_background_pattern: 'Custom Pattern', show_logo: 'Show Logo', show_store_name: 'Show Store Name',
  web_seo_title: 'Web SEO Title', web_seo_description: 'Web SEO Description', web_seo_og_image: 'Web OG Image', web_favicon_url: 'Web Favicon',
  header_bg: 'Header Background', header_text_color: 'Header Text Colour',
  header_text_size: 'Header Text Size', header_bg_opacity: 'Header BG Opacity',
  hero_enabled: 'Hero Section', hero_headline: 'Hero Headline', hero_subheadline: 'Hero Subheadline',
  hero_cta_enabled: 'Hero Call-to-Action', hero_cta_text: 'Hero CTA Text', hero_cta_url: 'Hero CTA Link',
  hero_text_color: 'Hero Text Colour', hero_text_position: 'Hero Text Position', hero_text_align: 'Hero Text Align',
  hero_height: 'Hero Height', hero_overlay_opacity: 'Hero Overlay Opacity',
  header_video_enabled: 'Header Video', header_video_url: 'Header Video URL', header_video_poster: 'Header Video Poster', header_video_height: 'Header Video Height',
  header_video_overlay: 'Header Video Overlay', header_video_muted: 'Header Video Muted',
  drillin_hero_media: 'Drill-In Card Media', drillin_hero_image: 'Drill-In Card Image', drillin_hero_video: 'Drill-In Card Video',
  drillin_hero_overlay: 'Drill-In Card Overlay', drillin_hero_headline: 'Drill-In Card Greeting',
  drillin_show_location_row: 'Drill-In Location Row',
  drillin_home_blocks: 'Drill-In Home Blocks', drillin_about_text: 'Drill-In About Text',
  drillin_banner_display: 'Drill-In Banner Display',
  logo_shape: 'Logo Shape', logo_position: 'Logo Position', logo_size: 'Logo Size',
  sticky_header: 'Sticky Header', show_store_description: 'Show Store Description',
  show_rating_in_header: 'Show Rating in Header', show_operating_hours: 'Show Operating Hours',
  web_sticky_header: 'Web Sticky Header', web_hero_height: 'Web Hero Height', web_nav_style: 'Web Nav Style',
  web_header_bg_image: 'Web Header BG Image',
  menu_layout: 'Menu Layout', menu_columns: 'Mobile Cards per Row', image_shape: 'Image Shape',
  image_overlay_opacity: 'Image Overlay Opacity',
  show_most_liked_badge: 'Most Loved Badge', show_halal_badge: 'Halal Badge', show_vege_badge: 'Vegetarian Badge',
  show_discount_badge: 'Discount Badge', show_item_description: 'Item Description', show_prep_time: 'Prep Time',
  show_calories: 'Calories', show_allergens: 'Allergens',
  show_featured: 'Featured Section', featured_title: 'Featured Title',
  show_special_offers: 'Special Offers', special_offers_title: 'Special Offers Title',
  featured_style: 'Featured Style', featured_max: 'Featured Story Dishes',
  card_bg_color: 'Card Background', card_border_radius: 'Card Border Radius',
  card_shadow: 'Card Shadow', card_border_style: 'Card Border Style', shadow_intensity: 'Shadow Intensity',
  density: 'Density', card_gap: 'Card Gap', section_gap: 'Section Gap', card_padding: 'Card Padding',
  sticky_categories: 'Sticky Categories',
  show_categories: 'Show Categories', category_style: 'Category Style',
  category_card_size: 'Category Card Size', show_banner_carousel: 'Banner Carousel',
  carousel_interval: 'Carousel Autoplay (sec)',
  web_columns: 'Web Cards per Row', web_max_width: 'Web Max Width',
  web_hover_effects: 'Web Hover Effects',
  web_search_placement: 'Web Search Placement',
  splash_enabled: 'Splash Screen', splash_bg_color: 'Splash Background', splash_bg_image: 'Splash BG Image',
  splash_logo_size: 'Splash Logo Size', splash_show_store_name: 'Splash Show Store Name', splash_text_color: 'Splash Text Colour',
  splash_tagline: 'Splash Tagline', splash_tagline_size: 'Splash Tagline Size', splash_duration: 'Splash Duration', splash_animation: 'Splash Animation',
  footer_menu_style: 'Bottom Bar Style', footer_menu_items: 'Bottom Bar Items',
  footer_show_labels: 'Bottom Bar Labels',
  footer_active_color: 'Bottom Bar Active Colour', footer_bg_color: 'Bottom Bar Background',
  show_search_bar: 'Search Bar', search_style: 'Search Style', show_welcome_message: 'Welcome Message',
  welcome_message: 'Welcome Message Text', welcome_message_size: 'Welcome Message Size', welcome_message_weight: 'Welcome Message Weight',
  welcome_bg_color: 'Welcome BG Colour', welcome_text_color: 'Welcome Text Colour', welcome_message_font: 'Welcome Message Font',
  button_style: 'Button Style', button_shape: 'Button Shape', icon_style: 'Icon Style',
  layout_variant: 'Layout Template', web_layout_variant: 'Web Layout', mobile_layout_variant: 'Mobile Layout', layout_hero_style: 'Hero Style', layout_logo_style: 'Logo Layout', layout_action_bar_style: 'Action Bar Style',
  layout_card_style: 'Card Style', layout_category_style: 'Category Layout', layout_item_card_style: 'Item Card Layout',
  classic_design: 'Classic Design',
  welcome_strip_enabled: 'Welcome Strip', welcome_strip_text: 'Welcome Strip Message',
  welcome_strip_image: 'Welcome Strip Image', welcome_strip_color: 'Welcome Strip Text Colour',
  welcome_strip_font: 'Welcome Strip Font', welcome_strip_size: 'Welcome Strip Size',
  layout_cart_style: 'Cart Layout', layout_mobile_nav_style: 'Mobile Nav Style', section_header: 'Section Header Style', shape_border_width: 'Border Width',
  branch_label: 'This Location Name', branch_links: 'Other Locations', branch_selector_enabled: 'Location Picker',
  color_star: 'Star Colour', color_success: 'Success Colour', color_danger: 'Danger Colour',
  color_warning: 'Warning Colour', color_info: 'Info Colour',
  showcase_promo_text: 'Showcase Promo Bar Text', showcase_tagline: 'Showcase Tagline',
  showcase_hero_image: 'Showcase Hero Image', showcase_bg_image: 'Showcase Page Background',
  showcase_banners: 'Showcase Banners', showcase_show_payment_badges: 'Showcase Payment Badges',
};

// Explicit specs for non-inferred fields. Toggles/colours/objects are inferred.
const SPEC: Record<string, any> = {
  // selects
  theme: { type: 'select', options: OPTION_SETS.theme },
  font_family: { type: 'select', options: OPTION_SETS.font_family },
  logo_shape: { type: 'select', options: OPTION_SETS.logo_shape },
  logo_position: { type: 'select', options: OPTION_SETS.logo_position },
  image_shape: { type: 'select', options: OPTION_SETS.image_shape },
  button_style: { type: 'select', options: OPTION_SETS.button_style },
  button_shape: { type: 'select', options: OPTION_SETS.button_shape },
  icon_style: { type: 'select', options: OPTION_SETS.icon_style },
  search_style: { type: 'select', options: OPTION_SETS.search_style },
  category_style: { type: 'select', options: OPTION_SETS.category_style },
  category_card_size: { type: 'select', options: OPTION_SETS.category_card_size },
  menu_layout: { type: 'select', options: OPTION_SETS.menu_layout },
  card_border_style: { type: 'select', options: OPTION_SETS.card_border_style },
  density: { type: 'select', options: OPTION_SETS.density },
  splash_animation: { type: 'select', options: OPTION_SETS.splash_animation },
  footer_menu_style: { type: 'select', options: OPTION_SETS.footer_menu_style },
  web_max_width: { type: 'select', options: OPTION_SETS.web_max_width },
  web_nav_style: { type: 'select', options: OPTION_SETS.web_nav_style },
  web_search_placement: { type: 'select', options: OPTION_SETS.web_search_placement },
  hero_text_position: { type: 'select', options: OPTION_SETS.hero_text_position },
  hero_text_align: { type: 'select', options: OPTION_SETS.hero_text_align },
  // layout-variant tokens
  layout_hero_style: { type: 'select', options: OPTION_SETS.layout_hero_style },
  layout_logo_style: { type: 'select', options: OPTION_SETS.layout_logo_style },
  layout_action_bar_style: { type: 'select', options: OPTION_SETS.layout_action_bar_style },
  layout_card_style: { type: 'select', options: OPTION_SETS.layout_card_style },
  layout_category_style: { type: 'select', options: OPTION_SETS.layout_category_style },
  layout_item_card_style: { type: 'select', options: OPTION_SETS.layout_item_card_style },
  layout_cart_style: { type: 'select', options: OPTION_SETS.layout_cart_style },
  layout_mobile_nav_style: { type: 'select', options: OPTION_SETS.layout_mobile_nav_style },
  section_header: { type: 'select', options: OPTION_SETS.section_header },
  layout_variant: { type: 'select', options: OPTION_SETS.layout_variant },
  // Surface-specific layout overrides. Resolution per surface is
  // override → layout_variant → 'classic' (resolveLayoutVariant in
  // src/lib/layoutResolver.js). No default: unset = inherit the shared key.
  web_layout_variant: { type: 'select', options: OPTION_SETS.web_layout_variant },
  mobile_layout_variant: { type: 'select', options: OPTION_SETS.mobile_layout_variant },
  // Design of the Classic template — mobile surface only. Same ids as the
  // selectable list in src/lib/classicDesigns.js.
  classic_design: { type: 'select', options: OPTION_SETS.classic_design },
  // Classic Design 1 banner band shape. Banners are records (Banner entity);
  // this is layout only.
  banner_orientation: { type: 'select', options: OPTION_SETS.banner_orientation, default: 'horizontal' },
  welcome_strip_enabled: { type: 'toggle', default: false },
  welcome_strip_text: { type: 'text', default: '' },
  welcome_strip_image: { type: 'image', default: '' },
  welcome_strip_color: { type: 'colour', default: '' },
  welcome_strip_font: { type: 'select', options: OPTION_SETS.welcome_strip_font, default: 'System' },
  welcome_strip_size: { type: 'select', options: OPTION_SETS.welcome_strip_size, default: 'Medium' },
  // Showcase (web-only full-width layout) — every field optional; the renderer
  // hides each block when its value is empty, so an untouched Showcase vendor
  // still gets a complete page from their existing profile + design tokens.
  showcase_promo_text: { type: 'text', default: '' },
  showcase_tagline: { type: 'text', default: '' },
  showcase_hero_image: { type: 'image', default: '' },
  showcase_bg_image: { type: 'image', default: '' },
  // Array of { image_url, link } rendered between product sections. 'array' is
  // intentionally not in the validator's type switch: the list is a collector
  // control, so there is nothing per-entry to hard-error on (same as 'blocks'
  // minus the fixed id set).
  showcase_banners: { type: 'array', default: [] },
  showcase_show_payment_badges: { type: 'toggle', default: false },
  // Linked branches — presentation-only links between independent stores. Each
  // entry is { label, url }; the picker is ON unless the vendor turns it off.
  branch_label: { type: 'text', default: '' },
  branch_links: { type: 'array', default: [] },
  branch_selector_enabled: { type: 'toggle', default: true },
  // shape
  shape_border_width: { type: 'number', min: 0, max: 8, step: 1, default: 1 },
  // semantic colours
  color_star: { type: 'colour', default: '#FFB400' },
  color_success: { type: 'colour', default: '#16A34A' },
  color_danger: { type: 'colour', default: '#DC2626' },
  color_warning: { type: 'colour', default: '#EA580C' },
  color_info: { type: 'colour', default: '#4F46E5' },
  // Content-visibility toggles — default true (the content is shown today; the
  // toggle lets a vendor hide it). The render mirrors this with `!== false`.
  show_store_description: { type: 'toggle', default: true },
  show_rating_in_header: { type: 'toggle', default: true },
  show_operating_hours: { type: 'toggle', default: true },
  show_halal_badge: { type: 'toggle', default: true },
  show_vege_badge: { type: 'toggle', default: true },
  show_discount_badge: { type: 'toggle', default: true },
  show_item_description: { type: 'toggle', default: true },
  show_allergens: { type: 'toggle', default: true },
  sticky_categories: { type: 'toggle', default: true },
  // Opt-in content — default false (off until a vendor turns it on). The render
  // mirrors this with `=== true`.
  show_prep_time: { type: 'toggle', default: false },
  show_calories: { type: 'toggle', default: false },
  show_most_liked_badge: { type: 'toggle', default: false },
  // numbers
  page_padding: { type: 'number', min: 0, max: 48, step: 2, default: 16 },
  font_size: { type: 'number', min: 10, max: 28, step: 1, default: 16 },
  font_weight: { type: 'number', min: 100, max: 900, step: 100, default: 400 },
  header_text_size: { type: 'number', min: 12, max: 40, step: 1, default: 18 },
  header_bg_opacity: { type: 'number', min: 0, max: 100, step: 5, default: 100 },
  hero_height: { type: 'number', min: 80, max: 600, step: 10, default: 220 },
  hero_overlay_opacity: { type: 'number', min: 0, max: 100, step: 5, default: 20 },
  header_video_height: { type: 'number', min: 80, max: 600, step: 10, default: 220 },
  header_video_overlay: { type: 'number', min: 0, max: 100, step: 5, default: 0 },
  logo_size: { type: 'number', min: 20, max: 200, step: 2, default: 64 },
  image_overlay_opacity: { type: 'number', min: 0, max: 100, step: 5, default: 0 },
  card_border_radius: { type: 'number', min: 0, max: 40, step: 1, default: 12 },
  shadow_intensity: { type: 'number', min: 0, max: 30, step: 1, default: 10 },
  card_gap: { type: 'number', min: 0, max: 32, step: 1, default: 12 },
  section_gap: { type: 'number', min: 0, max: 64, step: 2, default: 24 },
  card_padding: { type: 'number', min: 0, max: 24, step: 1, default: 12 },
  menu_columns: { type: 'number', min: 1, max: 3, step: 1, default: 1 },
  web_columns: { type: 'number', min: 1, max: 6, step: 1, default: 2 },
  web_hero_height: { type: 'number', min: 80, max: 600, step: 10, default: null },
  splash_logo_size: { type: 'number', min: 20, max: 300, step: 5, default: 120 },
  splash_tagline_size: { type: 'number', min: 8, max: 40, step: 1, default: 16 },
  splash_duration: { type: 'number', min: 0, max: 10, step: 0.5, default: 2 },
  welcome_message_size: { type: 'number', min: 8, max: 40, step: 1, default: 20 },
  welcome_message_weight: { type: 'number', min: 100, max: 900, step: 100, default: 600 },
  carousel_interval: { type: 'number', min: 0, max: 30, step: 1, default: 0 },
  // text
  featured_title: { type: 'text', default: 'Featured Items' },
  special_offers_title: { type: 'text', default: 'Special Offers' },
  // Featured section treatment. 'strip' = the horizontal carousel (unchanged
  // default for every existing vendor); 'story' = large full-width hero cards,
  // one per dish, stacked at the top of the menu — capped by featured_max so
  // the band never pushes the rest of the menu six screens down.
  featured_style: { type: 'select', options: OPTION_SETS.featured_style, default: 'strip' },
  featured_max: { type: 'number', min: 3, max: 4, step: 1, default: 4 },
  welcome_message: { type: 'text', default: '' },
  welcome_message_font: { type: 'select', options: OPTION_SETS.font_family },
  hero_headline: { type: 'text', default: '' },
  hero_subheadline: { type: 'text', default: '' },
  hero_cta_enabled: { type: 'toggle', default: false },
  hero_cta_text: { type: 'text', default: '' },
  hero_cta_url: { type: 'text', default: '' },
  splash_tagline: { type: 'text', default: '' },
  web_seo_title: { type: 'text', default: '' },
  web_seo_description: { type: 'text', default: '' },
  // AI video-header generator metadata. The video itself is header_video_url;
  // these three remember the cuisine/region/style the owner chose so the
  // studio can show an "already generated" state instead of re-analysing.
  header_video_cuisine: { type: 'text', default: '' },
  header_video_region: { type: 'text', default: '' },
  header_video_style: { type: 'text', default: 'warm-rustic' },
  // Drill-In home hero card (mobile) — own background image or video.
  drillin_hero_media: { type: 'select', options: OPTION_SETS.drillin_hero_media, default: 'default' },
  drillin_hero_image: { type: 'image', default: '' },
  drillin_hero_video: { type: 'image', default: '' },
  drillin_hero_overlay: { type: 'number', min: 0, max: 80, step: 5, default: 20 },
  // Greeting rendered as real type over the Drill-In hero card media. AI
  // occasion headers never contain lettering — the greeting lives here.
  drillin_hero_headline: { type: 'text', default: '' },
  drillin_show_location_row: { type: 'toggle', default: true },
  // Drill-In home page blocks — ONE ordered { block, enabled } array (see
  // base44/shared/drillinHomeBlocks.ts), never a key per block. The Hero
  // card is always first and is NOT part of this list.
  drillin_home_blocks: { type: 'blocks', options: DRILLIN_BLOCK_IDS, default: DEFAULT_DRILLIN_HOME_BLOCKS },
  drillin_about_text: { type: 'text', default: '' },
  drillin_banner_display: { type: 'select', options: OPTION_SETS.drillin_banner_display, default: 'carousel' },
  // images
  custom_background_url: { type: 'image', default: '' },
  custom_background_pattern: { type: 'text', default: '' },
  web_seo_og_image: { type: 'image', default: '' },
  web_favicon_url: { type: 'image', default: '' },
  web_header_bg_image: { type: 'image', default: '' },
  header_video_url: { type: 'image', default: '' },
  header_video_poster: { type: 'image', default: '' },
  splash_bg_image: { type: 'image', default: '' },
  // objects (edited through dedicated editors, not simple controls)
  footer_menu_items: { type: 'object', default: {} },
  footer_show_labels: { type: 'toggle', default: true },
};

const TOGGLE_IDS = new Set([
  'show_logo', 'show_store_name', 'custom_background_enabled', 'sticky_header', 'show_store_description',
  'show_rating_in_header', 'show_operating_hours', 'web_sticky_header',
  'header_video_enabled', 'header_video_muted', 'show_most_liked_badge', 'show_halal_badge', 'show_vege_badge',
  'show_discount_badge', 'show_item_description', 'show_prep_time', 'show_calories', 'show_allergens',
  'show_featured', 'show_special_offers', 'card_shadow', 'sticky_categories',
  'show_categories', 'show_banner_carousel',
  'web_hover_effects', 'show_search_bar', 'show_welcome_message', 'footer_show_labels',
  'splash_enabled', 'splash_show_store_name', 'hero_enabled', 'hero_cta_enabled',
]);

const COLOR_IDS = new Set([
  'primary_color', 'secondary_color', 'accent_color', 'background_color', 'header_bg', 'header_text_color',
  'hero_text_color', 'card_bg_color', 'welcome_bg_color', 'welcome_text_color', 'splash_bg_color', 'splash_text_color',
  'footer_active_color', 'footer_bg_color',
]);

function inferSurface(id: string): 'shared' | 'web' | 'mobile' {
  if (id.startsWith('web_')) return 'web';
  // Showcase is a web-only layout variant.
  if (id.startsWith('showcase_')) return 'web';
  if (id.startsWith('splash_') || id.startsWith('footer_menu') || id.startsWith('footer_nav')) return 'mobile';
  // Mobile-only layout token (bottom navigation on the customer app).
  if (id.startsWith('layout_mobile_')) return 'mobile';
  // Drill-In is a mobile-only layout variant.
  if (id.startsWith('drillin_')) return 'mobile';
  return 'shared';
}

function humanize(id: string): string {
  return id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildEntry(section: string, id: string) {
  const spec = SPEC[id];
  let type: string;
  let extra: any = {};
  if (spec) {
    type = spec.type;
    extra = spec;
  } else if (TOGGLE_IDS.has(id)) {
    type = 'toggle'; extra = { default: false };
  } else if (COLOR_IDS.has(id)) {
    type = 'colour'; extra = { default: '#FFFFFF' };
  } else {
    type = 'text'; extra = { default: '' };
  }
  return {
    id,
    label: LABELS[id] || humanize(id),
    type,
    section,
    surface: inferSurface(id),
    ...(extra.options ? { options: extra.options } : {}),
    ...(extra.min != null ? { min: extra.min } : {}),
    ...(extra.max != null ? { max: extra.max } : {}),
    ...(extra.step != null ? { step: extra.step } : {}),
    ...(extra.default != null ? { default: extra.default } : {}),
  };
}

export type DesignSetting = ReturnType<typeof buildEntry>;

export const DESIGN_SETTINGS: { section: string; label: string; fields: DesignSetting[] }[] = [
  { section: 'brand', label: 'Brand & Background', fields: SECTION_FIELDS.brand.map((id) => buildEntry('brand', id)) },
  { section: 'header', label: 'Header & Hero', fields: SECTION_FIELDS.header.map((id) => buildEntry('header', id)) },
  { section: 'menu', label: 'Menu, Cards & Layout', fields: SECTION_FIELDS.menu.map((id) => buildEntry('menu', id)) },
  { section: 'app', label: 'Mobile App, Footer & Search', fields: SECTION_FIELDS.app.map((id) => buildEntry('app', id)) },
  { section: 'layout', label: 'Layout Variants', fields: SECTION_FIELDS.layout.map((id) => buildEntry('layout', id)) },
];

export const DESIGN_SETTINGS_BY_ID: Record<string, DesignSetting> = DESIGN_SETTINGS.reduce((acc, g) => {
  g.fields.forEach((f) => { acc[f.id] = f; });
  return acc;
}, {} as Record<string, DesignSetting>);

export function getRegistryField(id: string): DesignSetting | undefined {
  return DESIGN_SETTINGS_BY_ID[id];
}

export function registryFieldIds(): string[] {
  return Object.keys(DESIGN_SETTINGS_BY_ID);
}

export function isValidValue(id: string, value: any): boolean {
  const f = DESIGN_SETTINGS_BY_ID[id];
  if (!f) return false;
  if (value == null) return true; // partial templates may omit
  switch (f.type) {
    case 'toggle': return typeof value === 'boolean';
    case 'colour': return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
    case 'number': {
      if (typeof value !== 'number' || isNaN(value)) return false;
      if (f.min != null && value < f.min) return false;
      if (f.max != null && value > f.max) return false;
      return true;
    }
    case 'select': return Array.isArray(f.options) && (f.options as readonly string[]).includes(String(value));
    case 'text':
    case 'image': return typeof value === 'string';
    case 'object': return typeof value === 'object';
    default: return true;
  }
}