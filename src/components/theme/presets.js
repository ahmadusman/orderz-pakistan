// Presets for the /theme-test switcher and the vendor landing page.
// Shape mirrors a PublicVendorProfile design_config subset; buildTokens fills
// defaults for anything omitted.
//
// `Midnight` reproduces the vendor landing page's original (pre-token) look
// exactly — every value matches the Tailwind/shadcn computed value that the
// page rendered before tokenization. It is the pixel-identity baseline.

// Tailwind's default sans stack, verbatim. Passing this through font_family
// makes the Midnight page render in the same system font as before (no Google
// Font is injected, matching the original page).
const TAILWIND_SANS =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif';

export const PRESETS = {
  Ocean: {
    primary_color: '#2563EB',
    secondary_color: '#7C3AED',
    accent_color: '#F59E0B',
    background_color: '#F8FAFC',
    card_bg_color: '#FFFFFF',
    font_family: 'Inter',
    font_size: 16,
    font_weight: 400,
    density: 'normal',
    page_padding: 20,
    card_border_radius: 14,
    button_shape: 'rounded',
    card_shadow: true,
    shadow_intensity: 12,
    shape_border_width: 1,
    theme: 'light',
  },
  Forest: {
    primary_color: '#16A34A',
    secondary_color: '#0D9488',
    accent_color: '#FACC15',
    background_color: '#F0FDF4',
    card_bg_color: '#FFFFFF',
    font_family: 'Inter',
    font_size: 17,
    font_weight: 400,
    density: 'roomy',
    page_padding: 28,
    card_border_radius: 20,
    button_shape: 'pill',
    card_shadow: true,
    shadow_intensity: 16,
    shape_border_width: 0,
    theme: 'light',
  },
  Sunset: {
    primary_color: '#DC2626',
    secondary_color: '#EA580C',
    accent_color: '#8B5CF6',
    background_color: '#FFF7ED',
    card_bg_color: '#FFFFFF',
    font_family: 'Inter',
    font_size: 16,
    font_weight: 500,
    density: 'normal',
    page_padding: 18,
    card_border_radius: 10,
    button_shape: 'rounded',
    card_shadow: true,
    shadow_intensity: 14,
    shape_border_width: 1,
    theme: 'light',
  },
  Mono: {
    primary_color: '#111827',
    secondary_color: '#4B5563',
    accent_color: '#6B7280',
    background_color: '#FFFFFF',
    card_bg_color: '#FFFFFF',
    font_family: 'Inter',
    font_size: 15,
    font_weight: 400,
    density: 'compact',
    page_padding: 14,
    card_border_radius: 6,
    button_shape: 'square',
    card_shadow: false,
    shadow_intensity: 0,
    shape_border_width: 1,
    theme: 'light',
  },

  // Pixel-identity baseline for the vendor landing page. Only the fields that
  // differ from buildTokens DEFAULTS are listed; the DEFAULTS already encode the
  // Midnight landing values (gray-50 page, gray-800 hero, per-card icon colours,
  // shadcn Card chrome, etc.).
  Midnight: {
    primary_color: '#171717',
    background_color: '#f9fafb',
    card_border_radius: 8,
    shadow_intensity: 0,
    card_shadow_value: '0 1px 2px 0 rgba(0,0,0,0.05)',
    font_family: TAILWIND_SANS,
    text_color: '#0a0a0a',
  },
};

export const PRESET_NAMES = Object.keys(PRESETS);