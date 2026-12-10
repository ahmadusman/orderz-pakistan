// Classic Design 1 — welcome strip tokens.
//
// The strip sits inside the brand header, between the customer address row and
// the search bar. Its copy, image, colour, font and size are vendor settings
// (design_config.welcome_strip_*), curated here so the Design Studio picker, the
// phone preview and the live menu all read the SAME font stack and px size —
// the stored value is a stable id ('Rounded'), never a raw CSS string.
//
// Colour is optional: an empty value means "auto", i.e. the header's derived
// on-brand colour (white on a dark brand, near-black on a light one), which is
// already computed by buildBrandTokens() and exposed as --on-brand.

export const WELCOME_FONT_STACKS = {
  System: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  Rounded: "'Plus Jakarta Sans', ui-rounded, system-ui, sans-serif",
  Serif: "Georgia, 'Times New Roman', serif",
  Script: "'Snell Roundhand', 'Segoe Script', 'Brush Script MT', cursive",
  Condensed: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', sans-serif",
};

export const WELCOME_SIZE_PX = { Small: 14, Medium: 17, Large: 21 };

export const DEFAULT_WELCOME_FONT = 'System';
export const DEFAULT_WELCOME_SIZE = 'Medium';

export const WELCOME_IMAGE_HEIGHT = 48;

// Normalises whatever is stored (including a legacy/unknown value) to a real
// font stack and px size, so a bad value can never blank the strip.
export function welcomeStripTextStyle(design = {}) {
  const font = WELCOME_FONT_STACKS[design?.welcome_strip_font] || WELCOME_FONT_STACKS[DEFAULT_WELCOME_FONT];
  const size = WELCOME_SIZE_PX[design?.welcome_strip_size] || WELCOME_SIZE_PX[DEFAULT_WELCOME_SIZE];
  const colour = String(design?.welcome_strip_color || '').trim();
  return {
    fontFamily: font,
    fontSize: size,
    // 'auto' = the header's derived on-brand colour.
    color: colour || 'var(--on-brand)',
  };
}

export function welcomeStripContent(design = {}) {
  const text = String(design?.welcome_strip_text || '').trim();
  const image = String(design?.welcome_strip_image || '').trim();
  const enabled = design?.welcome_strip_enabled === true;
  return { enabled, text, image, visible: enabled && (!!text || !!image) };
}