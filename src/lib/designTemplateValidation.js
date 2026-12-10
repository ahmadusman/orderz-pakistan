// Frontend mirror of base44/shared/designTemplateValidation.ts.
//
// base44/shared/*.ts is server-side only — importing it from the browser is a
// 403 at module load, which broke the admin template editor, the design
// sections and the contrast checker. This is the SAME logic, kept in step with
// the shared module by hand; both serve the same purpose: the backend rejects
// broken templates before they reach a vendor, the admin editor surfaces the
// issues live. Pure, no runtime deps.
import { DESIGN_SETTINGS_BY_ID, FONTS } from '@/lib/designSettingsRegistry';

const HEX = /^#[0-9a-fA-F]{6}$/;
// A loose colour value that ended up as a setting KEY (e.g. "#FFFFF", "FFFFF").
// Used to tell stray colour-as-key apart from genuine typo field names, which
// have underscores / non-hex letters and so never match.
const COLOUR_LIKE_KEY = /^#?[0-9a-fA-F]{3,8}$/;

function hexToRgb(hex) {
  if (!HEX.test(hex)) return null;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// Coerce a loose colour value to canonical #RRGGBB, or null if it can't be
// safely normalised. Accepts 3- or 6-digit hex, with or without a leading '#'.
export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  let s = value.trim();
  if (!s) return null;
  if (!s.startsWith('#')) s = '#' + s;
  const h = s.slice(1);
  if (/^[0-9a-fA-F]{6}$/.test(h)) return ('#' + h).toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(h)) return ('#' + h[0] + h[0] + h[1] + h[1] + h[2] + h[2]).toUpperCase();
  return null;
}

function relLuminance(rgb) {
  const a = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}

export function contrastRatio(fg, bg) {
  const f = hexToRgb(fg), b = hexToRgb(bg);
  if (!f || !b) return null;
  const l1 = relLuminance(f), l2 = relLuminance(b);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

// Colour pairs that must remain readable. Warn (not block) when below WCAG AA.
const CONTRAST_PAIRS = [
  { fg: 'header_text_color', bg: 'header_bg', label: 'Header text on header background' },
  { fg: 'welcome_text_color', bg: 'welcome_bg_color', label: 'Welcome message text' },
  { fg: 'primary_color', bg: 'background_color', label: 'Primary colour on background' },
  { fg: 'primary_color', bg: 'card_bg_color', label: 'Primary colour on cards' },
];

// Values renamed by later registry revisions. Applied BEFORE validation in
// both validateTemplateConfig and clampTemplateConfig, so a vendor draft saved
// before the rename passes the gate (normalised) instead of hard-erroring on a
// stale value and blocking the whole save.
const LEGACY_VALUE_MAPPINGS = {
  featured_style: { scroll: 'strip' },
  web_nav_style: { 'sticky-nav': 'top-bar' },
  layout_action_bar_style: { stacked_full: 'classic', icon_row: 'classic' },
};

function normalizeLegacyValues(config) {
  const out = { ...(config || {}) };
  for (const [field, mapping] of Object.entries(LEGACY_VALUE_MAPPINGS)) {
    const v = out[field];
    if (typeof v === 'string' && mapping[v]) out[field] = mapping[v];
  }
  return out;
}

export function validateTemplateConfig(config) {
  const errors = [];
  const warnings = [];
  const cfg = normalizeLegacyValues(config || {});

  for (const [id, value] of Object.entries(cfg)) {
    const f = DESIGN_SETTINGS_BY_ID[id];
    if (!f) {
      if (DEPRECATED_KEYS.has(id)) {
        warnings.push({ field: id, message: `"${id}" is deprecated and will be removed on save.` });
        continue;
      }
      // A stray colour value saved as a key (e.g. "#FFFFF") is unactionable to
      // report as a field name — skip it here; clampTemplateConfig strips it.
      if (COLOUR_LIKE_KEY.test(id)) continue;
      // An unknown key holding null/undefined carries no vendor intent — warn
      // and strip on save instead of blocking the whole publish.
      if (value == null) {
        warnings.push({ field: id, message: `"${id}" is not a recognised design setting and was removed on save.` });
        continue;
      }
      errors.push({ field: id, message: `“${id}” is not a recognised design setting.` });
      continue;
    }
    if (value == null || value === '') continue;
    switch (f.type) {
      case 'colour':
        // Malformed colour values are normalised/reset by clampTemplateConfig
        // (warn, never block).
        break;
      case 'number':
        if (typeof value !== 'number' || isNaN(value)) { errors.push({ field: id, message: `“${f.label}” must be a number.` }); break; }
        if (f.min != null && value < f.min) errors.push({ field: id, message: `“${f.label}” is below the minimum of ${f.min}.` });
        if (f.max != null && value > f.max) errors.push({ field: id, message: `“${f.label}” exceeds the maximum of ${f.max}.` });
        break;
      case 'select':
        if (!f.options.includes(String(value))) errors.push({ field: id, message: `“${f.label}” must be one of: ${f.options.join(', ')}.` });
        break;
      case 'text':
      case 'image':
        if (typeof value !== 'string') errors.push({ field: id, message: `“${f.label}” must be text.` });
        break;
      case 'toggle':
        if (typeof value !== 'boolean') errors.push({ field: id, message: `“${f.label}” must be on or off.` });
        break;
      case 'object':
        if (typeof value !== 'object' || Array.isArray(value)) errors.push({ field: id, message: `“${f.label}” must be an object.` });
        break;
      case 'blocks':
        if (!Array.isArray(value)) {
          errors.push({ field: id, message: `“${f.label}” must be an ordered list of blocks.` });
          break;
        }
        for (const entry of value) {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)
            || typeof entry.block !== 'string' || !f.options.includes(entry.block)) {
            errors.push({ field: id, message: `“${f.label}” contains an unknown or malformed block.` });
          } else if (typeof entry.enabled !== 'boolean') {
            errors.push({ field: id, message: `“${f.label}” block “${entry.block}” must be on or off.` });
          }
        }
        break;
    }
    if (id === 'font_family' || id === 'welcome_message_font') {
      if (!FONTS.includes(String(value))) errors.push({ field: id, message: `Font “${value}” is not in the allowed font list.` });
    }
  }

  // WCAG AA contrast — warn, never block.
  for (const p of CONTRAST_PAIRS) {
    const fg = cfg[p.fg], bg = cfg[p.bg];
    if (typeof fg === 'string' && typeof bg === 'string' && HEX.test(fg) && HEX.test(bg)) {
      const ratio = contrastRatio(fg, bg);
      if (ratio != null && ratio < 4.5) {
        warnings.push({ field: p.fg, message: `${p.label}: contrast ratio ${ratio.toFixed(2)}:1 is below WCAG AA (4.5:1).` });
      }
    }
  }

  return { errors, warnings };
}

// Keys removed from the registry (dead controls).
export const DEPRECATED_KEYS = new Set([
  'card_hover_effect', 'header_layout',
  'web_spacing_multiplier', 'web_item_hover', 'web_quick_view_modal',
  'web_header_transparent_scroll',
  'web_about_enabled', 'web_about_title', 'web_about_text', 'web_about_image',
  'web_banner_aspect', 'web_banner_placement',
  'web_footer_layout', 'web_footer_enabled', 'web_footer_show_powered_by', 'web_footer_social',
  'scroll_animations', 'loading_skeleton', 'category_scroll', 'carousel_autoplay',
  'footer_menu_enabled', 'footer_nav_enabled', 'footer_fixed',
  'background_pattern', 'web_logo_size', 'web_background_behaviour',
  'item_image_height', 'add_btn_position', 'add_btn_text',
  'footer_nav_style', 'footer_nav_items',
  'header_gradient_enabled', 'gradient_start', 'gradient_end', 'gradient_direction',
  'button_gradient_enabled', 'category_active_color', 'category_text_color',
  'price_color', 'item_name_color', 'item_desc_color',
  'sticky_header_bg', 'sticky_header_text',
]);

// Vendor-specific fields that must never be captured into a reusable template.
export const VENDOR_SPECIFIC_FIELDS = new Set([
  'vendor_logo_url', 'vendor_logo_bg_color', 'vendor_header_bg_image', 'vendor_store_name',
  'custom_background_url', 'web_header_bg_image', 'web_about_image', 'web_seo_og_image',
  'web_favicon_url', 'header_video_url', 'header_video_poster', 'splash_bg_image',
  '_applied_template',
]);

export function sanitizeCapturedConfig(config) {
  const out = {};
  for (const [k, v] of Object.entries(config || {})) {
    if (VENDOR_SPECIFIC_FIELDS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

// --- Save-time normalisation ----------------------------------------------
const CLAMP_RANGES = {
  card_border_radius: [0, 28],
  font_size: [14, 18],
  hero_overlay_opacity: [0, 70],
};

function clampToRange(v, range) {
  return Math.min(range[1], Math.max(range[0], v));
}

function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  if (!A || !B) return a;
  const ch = (i) => Math.round(A[i] * (1 - t) + B[i] * t);
  const h = (n) => n.toString(16).padStart(2, "0");
  return `#${h(ch(0))}${h(ch(1))}${h(ch(2))}`;
}

// If page and card backgrounds are within 3% relative luminance, nudge the card
// background away from the page to reach exactly 3% separation.
export function nudgeCardBackground(pageHex, cardHex) {
  const P = hexToRgb(pageHex), C = hexToRgb(cardHex);
  if (!P || !C) return { card: cardHex, nudged: false, darker: false };
  const Lp = relLuminance(P), Lc = relLuminance(C);
  if (Math.abs(Lp - Lc) >= 0.03) return { card: cardHex, nudged: false, darker: false };
  const darker = Lp > 0.5;
  const target = darker ? "#000000" : "#FFFFFF";
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) {
    const t = (lo + hi) / 2;
    const mixed = mixHex(cardHex, target, t);
    const Lm = relLuminance(hexToRgb(mixed) || C);
    const diff = darker ? (Lp - Lm) : (Lm - Lp);
    if (diff >= 0.03) hi = t; else lo = t;
  }
  return { card: mixHex(cardHex, target, hi), nudged: true, darker };
}

export function clampTemplateConfig(config) {
  const cfg = normalizeLegacyValues(config || {});
  const warnings = [];
  // Strip deprecated keys so they don't persist on save (migration cleanup).
  for (const k of Object.keys(cfg)) {
    if (DEPRECATED_KEYS.has(k)) { delete cfg[k]; warnings.push({ field: k, message: `"${k}" was removed (deprecated).` }); }
  }
  // Strip stray colour values that became keys.
  for (const k of Object.keys(cfg)) {
    if (!DESIGN_SETTINGS_BY_ID[k] && COLOUR_LIKE_KEY.test(k)) {
      delete cfg[k];
      warnings.push({ field: k, message: `Removed "${k}" — a stray colour value saved as a setting key.` });
    }
  }
  // Strip unknown keys holding null/undefined.
  for (const k of Object.keys(cfg)) {
    if (!DESIGN_SETTINGS_BY_ID[k] && !DEPRECATED_KEYS.has(k) && cfg[k] == null) {
      delete cfg[k];
    }
  }
  // Normalise malformed colour values on registered colour fields.
  for (const [k, f] of Object.entries(DESIGN_SETTINGS_BY_ID)) {
    if (f.type !== 'colour') continue;
    const v = cfg[k];
    if (typeof v !== 'string' || v === '' || HEX.test(v)) continue;
    const norm = normalizeHex(v);
    if (norm) {
      cfg[k] = norm;
      warnings.push({ field: k, message: `"${f.label}" colour was normalised from "${v}" to "${norm}".` });
    } else {
      delete cfg[k];
      warnings.push({ field: k, message: `"${f.label}" had an invalid colour and was reset.` });
    }
  }
  for (const [field, range] of Object.entries(CLAMP_RANGES)) {
    const v = cfg[field];
    if (typeof v === "number" && !isNaN(v)) {
      const clamped = clampToRange(v, range);
      if (clamped !== v) {
        cfg[field] = clamped;
        warnings.push({ field, message: `“${field}” was clamped from ${v} to ${clamped} (allowed ${range[0]}–${range[1]}).` });
      }
    }
  }
  const page = cfg.background_color, card = cfg.card_bg_color;
  if (typeof page === "string" && typeof card === "string" && HEX.test(page) && HEX.test(card)) {
    const n = nudgeCardBackground(page, card);
    if (n.nudged) {
      cfg.card_bg_color = n.card;
      warnings.push({ field: "card_bg_color", message: `Page and card backgrounds were within 3% luminance — card background nudged ${n.darker ? "darker" : "lighter"} so cards stay visible against the page.` });
    }
  }
  return { config: cfg, warnings };
}