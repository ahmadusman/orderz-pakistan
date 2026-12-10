// Template validation shared by the backend (reject broken templates before
// they reach a vendor) and the admin editor (surface issues live). Pure, no
// imports — safe in Deno and Vite.
import { DESIGN_SETTINGS_BY_ID, OPTION_SETS, FONTS } from "./designSettingsRegistry.ts";

export type ValidationIssue = { field: string; message: string };
export type ValidationResult = { errors: ValidationIssue[]; warnings: ValidationIssue[] };

const HEX = /^#[0-9a-fA-F]{6}$/;
// A loose colour value that ended up as a setting KEY (e.g. "#FFFFF", "FFFFF").
// Used to tell stray colour-as-key apart from genuine typo field names, which
// have underscores / non-hex letters and so never match.
const COLOUR_LIKE_KEY = /^#?[0-9a-fA-F]{3,8}$/;

function hexToRgb(hex: string): [number, number, number] | null {
  if (!HEX.test(hex)) return null;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// Coerce a loose colour value to canonical #RRGGBB, or null if it can't be
// safely normalised. Accepts 3- or 6-digit hex, with or without a leading '#'.
// Used by clampTemplateConfig and the AI-palette writer so a malformed stored
// or LLM-generated hex (e.g. "#000", "FFF", "#FFFFF") never blocks a save —
// it's expanded or reset with a warning instead.
export function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let s = value.trim();
  if (!s) return null;
  if (!s.startsWith('#')) s = '#' + s;
  const h = s.slice(1);
  if (/^[0-9a-fA-F]{6}$/.test(h)) return ('#' + h).toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(h)) return ('#' + h[0] + h[0] + h[1] + h[1] + h[2] + h[2]).toUpperCase();
  return null;
}

function relLuminance(rgb: [number, number, number]): number {
  const a = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}

export function contrastRatio(fg: string, bg: string): number | null {
  const f = hexToRgb(fg), b = hexToRgb(bg);
  if (!f || !b) return null;
  const l1 = relLuminance(f), l2 = relLuminance(b);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

// Colour pairs that must remain readable. Warn (not block) when below WCAG AA.
const CONTRAST_PAIRS: { fg: string; bg: string; label: string }[] = [
  { fg: 'header_text_color', bg: 'header_bg', label: 'Header text on header background' },
  { fg: 'welcome_text_color', bg: 'welcome_bg_color', label: 'Welcome message text' },
  { fg: 'primary_color', bg: 'background_color', label: 'Primary colour on background' },
  { fg: 'primary_color', bg: 'card_bg_color', label: 'Primary colour on cards' },
];

// Values renamed by later registry revisions. Applied BEFORE validation in
// both validateTemplateConfig and clampTemplateConfig, so a vendor draft saved
// before the rename passes the gate (normalised) instead of hard-erroring on a
// stale value and blocking the whole save.
const LEGACY_VALUE_MAPPINGS: Record<string, Record<string, string>> = {
  // featured_style lived briefly as an experimental 'scroll' key that Part 8
  // stripped; it is now registered with strip/story semantics.
  featured_style: { scroll: 'strip' },
  // Select values removed from the registry because they had no live render
  // path (wireframe-only sketches — the class the footer-nav audit caught).
  // Existing drafts normalise so the save gate passes instead of erroring on
  // a stale value.
  web_nav_style: { 'sticky-nav': 'top-bar' },
  layout_action_bar_style: { stacked_full: 'classic', icon_row: 'classic' },
};

function normalizeLegacyValues(config: any): any {
  const out: any = { ...(config || {}) };
  for (const [field, mapping] of Object.entries(LEGACY_VALUE_MAPPINGS)) {
    const v = out[field];
    if (typeof v === 'string' && mapping[v]) out[field] = mapping[v];
  }
  return out;
}

export function validateTemplateConfig(config: any): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const cfg = normalizeLegacyValues(config || {});

  for (const [id, value] of Object.entries(cfg)) {
    const f = DESIGN_SETTINGS_BY_ID[id];
    if (!f) {
      if (DEPRECATED_KEYS.has(id)) {
        // Removed-from-registry keys: warn and skip (the clamper strips them
        // from the saved config) so existing vendor drafts don't fail the gate.
        warnings.push({ field: id, message: `"${id}" is deprecated and will be removed on save.` });
        continue;
      }
      // A stray colour value saved as a key (e.g. "#FFFFF") is unactionable to
      // report as a field name — skip it here; clampTemplateConfig strips it
      // with a warning. Genuine typo keys still error (they name the field).
      if (COLOUR_LIKE_KEY.test(id)) continue;
      // An unknown key holding null/undefined carries no vendor intent — warn
      // and strip on save instead of blocking the whole publish. Unknown keys
      // with actual values still hard-error: they name a real mistake.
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
        // (warn, never block) so a bad stored or LLM-generated hex can't lock
        // the save.
        break;
      case 'number':
        if (typeof value !== 'number' || isNaN(value)) { errors.push({ field: id, message: `“${f.label}” must be a number.` }); break; }
        if (f.min != null && value < f.min) errors.push({ field: id, message: `“${f.label}” is below the minimum of ${f.min}.` });
        if (f.max != null && value > f.max) errors.push({ field: id, message: `“${f.label}” exceeds the maximum of ${f.max}.` });
        break;
      case 'select':
        if (!(f.options as readonly string[]).includes(String(value))) errors.push({ field: id, message: `“${f.label}” must be one of: ${(f.options as readonly string[]).join(', ')}.` });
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
            || typeof entry.block !== 'string' || !(f.options as readonly string[]).includes(entry.block)) {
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

  // WCAG AA contrast — warn, never block (Part 7).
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

// Keys removed from the registry (dead controls). validateTemplateConfig
// warns (not errors) so a vendor's existing draft still passes the save gate;
// the clamper deletes them so they don't persist. Once all stored drafts have
// been re-saved, these can be dropped entirely.
export const DEPRECATED_KEYS = new Set([
  'card_hover_effect', 'header_layout',
  'web_spacing_multiplier', 'web_item_hover', 'web_quick_view_modal',
  'web_header_transparent_scroll',
  'web_about_enabled', 'web_about_title', 'web_about_text', 'web_about_image',
  'web_banner_aspect', 'web_banner_placement',
  'web_footer_layout', 'web_footer_enabled', 'web_footer_show_powered_by', 'web_footer_social',
  // Dead toggles removed from the registry (Part 5): scroll/skeleton behaviour
  // is intrinsic to the chosen layout; footer_* flags are superseded by
  // layout_mobile_nav_style / footer_menu_style. Stripped on save (warning).
  'scroll_animations', 'loading_skeleton', 'category_scroll', 'carousel_autoplay',
  'footer_menu_enabled', 'footer_nav_enabled', 'footer_fixed',
  // Dead controls removed from the registry (Part 8): no render path reads
  // these, so they're stripped on save (warning) so existing vendor drafts
  // clear. footer_show_labels was re-wired (removed from this set).
  'background_pattern', 'web_logo_size', 'web_background_behaviour',
  'item_image_height', 'add_btn_position', 'add_btn_text',
  // featured_style / featured_max were re-registered (Featured Story section
  // style) and removed from this set; a stale 'scroll' value is normalised to
  // 'strip' by LEGACY_VALUE_MAPPINGS above instead of blocking the save.
  'footer_nav_style', 'footer_nav_items',
  // Unregistered hand-written controls with no render path. Their UI was
  // removed; deprecated so existing drafts warn+strip instead of hard-erroring
  // and blocking the entire save.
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
  // Analytics metadata written onto a vendor's design_config when they apply a
  // template — never part of a reusable template, so strip it on capture.
  '_applied_template',
]);

export function sanitizeCapturedConfig(config: any): any {
  const out: any = {};
  for (const [k, v] of Object.entries(config || {})) {
    if (VENDOR_SPECIFIC_FIELDS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

// --- Save-time normalisation ----------------------------------------------
// Unknown keys and out-of-range values are REJECTED by validateTemplateConfig
// above. These three tokens are CLAMPED instead (a value just past the guardrail
// is more useful auto-corrected than refused): radius 0-28, base_size 14-18,
// hero_overlay 0-0.7 (stored as 0-100 → 70). Then, if the page and card
// backgrounds sit within 3% relative luminance, the card background is nudged
// apart so cards stay visible against the page.
const CLAMP_RANGES: Record<string, [number, number]> = {
  card_border_radius: [0, 28],   // "radius"
  font_size: [14, 18],           // "base_size"
  hero_overlay_opacity: [0, 70], // "hero_overlay" (0.7 fraction → 70%)
};

function clampToRange(v: number, range: [number, number]): number {
  return Math.min(range[1], Math.max(range[0], v));
}

function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a), B = hexToRgb(b);
  if (!A || !B) return a;
  const ch = (i: number) => Math.round(A[i] * (1 - t) + B[i] * t);
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(ch(0))}${h(ch(1))}${h(ch(2))}`;
}

// If page and card backgrounds are within 3% relative luminance, nudge the card
// background away from the page (darker on a light page, lighter on a dark one)
// to reach exactly 3% separation. Returns the new card hex + whether it moved.
export function nudgeCardBackground(pageHex: string, cardHex: string): { card: string; nudged: boolean; darker: boolean } {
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

export function clampTemplateConfig(config: any): { config: any; warnings: ValidationIssue[] } {
  const cfg: any = normalizeLegacyValues(config || {});
  const warnings: ValidationIssue[] = [];
  // Strip deprecated keys so they don't persist on save (migration cleanup).
  for (const k of Object.keys(cfg)) {
    if (DEPRECATED_KEYS.has(k)) { delete cfg[k]; warnings.push({ field: k, message: `"${k}" was removed (deprecated).` }); }
  }
  // Strip stray colour values that became keys (e.g. "#FFFFF" saved as a
  // setting name) — unactionable to report as a field, so just remove.
  for (const k of Object.keys(cfg)) {
    if (!DESIGN_SETTINGS_BY_ID[k] && COLOUR_LIKE_KEY.test(k)) {
      delete cfg[k];
      warnings.push({ field: k, message: `Removed "${k}" — a stray colour value saved as a setting key.` });
    }
  }
  // Strip unknown keys holding null/undefined — validateTemplateConfig already
  // warned about them; carrying no vendor intent, they must not persist.
  for (const k of Object.keys(cfg)) {
    if (!DESIGN_SETTINGS_BY_ID[k] && !DEPRECATED_KEYS.has(k) && cfg[k] == null) {
      delete cfg[k];
    }
  }
  // Normalise malformed colour values on registered colour fields: expand
  // 3-digit hex to 6-digit, reset anything else uncoercible. Warns (never
  // blocks) and always names the field, never the bare value as a field.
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