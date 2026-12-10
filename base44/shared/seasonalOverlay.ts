// Seasonal overlay resolution + validation. Pure (only imports the shared,
// timezone-aware seasonal window) so it runs in Deno and Vite.
//
// An overlay sits on top of a vendor's base theme and may change ONLY: accent,
// primary, one decorative flourish and an optional banner line — never layout,
// fonts or radius. Outside its seasonal window it is ignored at render time and
// the base theme shows through with no vendor action. The window is resolved in
// the vendor's own timezone via isSeasonalWindowActive (MM-DD wall clock).

import { isSeasonalWindowActive } from "./seasonalWindow.ts";

// The ONLY keys an overlay config may carry.
export const OVERLAY_ALLOWED_KEYS = ["primary_color", "accent_color", "flourish", "banner_line"] as const;

// One decorative flourish. The overlay stores the key; the customer menu renders
// the motif. "none" means no flourish even if the field is present.
export const FLOURISH_OPTIONS = ["none", "snowflakes", "confetti", "hearts", "leaves", "stars"] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

export type OverlayTemplate = {
  template_type?: string;
  published?: boolean;
  sort_order?: number;
  seasonal_window?: any;
  name?: string;
  config?: any;
};

export type ValidationIssue = { field: string; message: string };

export function validateOverlayConfig(config: any): { errors: ValidationIssue[]; warnings: ValidationIssue[] } {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const cfg = config || {};
  for (const [k, v] of Object.entries(cfg)) {
    if (!(OVERLAY_ALLOWED_KEYS as readonly string[]).includes(k)) {
      errors.push({ field: k, message: `“${k}” is not allowed on an overlay — overlays may only set accent, primary, a flourish and a banner line.` });
      continue;
    }
    if (v == null || v === "") continue;
    if (k === "primary_color" || k === "accent_color") {
      if (!HEX.test(String(v))) errors.push({ field: k, message: `“${k}” must be a #RRGGBB colour.` });
    } else if (k === "flourish") {
      if (!(FLOURISH_OPTIONS as readonly string[]).includes(String(v))) errors.push({ field: k, message: `Flourish must be one of: ${FLOURISH_OPTIONS.join(", ")}.` });
    } else if (k === "banner_line") {
      if (typeof v !== "string") errors.push({ field: k, message: "Banner line must be text." });
    }
  }
  return { errors, warnings };
}

// Resolve the active overlay for a vendor at `now` in `tz`. Returns the merged
// design (base untouched when nothing is in season) and a trimmed active overlay
// record for rendering the flourish/banner. First in-season published overlay
// by sort_order wins — overlays never stack.
export function resolveOverlay(
  baseDesign: any,
  overlays: OverlayTemplate[],
  tz: string,
  now: number = Date.now(),
): { design: any; overlay: { name: string; config: any; seasonal_window: any } | null } {
  const base = baseDesign || {};
  const active = (overlays || [])
    .filter((o) => o && o.template_type === "overlay" && o.published)
    .filter((o) => isSeasonalWindowActive(o.seasonal_window, tz, now))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))[0];

  if (!active) return { design: base, overlay: null };

  const c = active.config || {};
  const design: any = { ...base };
  // Only accent + primary are overridden; flourish/banner are additive. Layout,
  // fonts and radius are deliberately never touched.
  if (HEX.test(String(c.primary_color || ""))) design.primary_color = c.primary_color;
  if (HEX.test(String(c.accent_color || ""))) design.accent_color = c.accent_color;
  const flourish = c.flourish && c.flourish !== "none" ? c.flourish : null;
  if (flourish) design.overlay_flourish = flourish;
  const banner = typeof c.banner_line === "string" && c.banner_line.trim() ? c.banner_line.trim() : null;
  if (banner) design.overlay_banner_line = banner;
  design.overlay_name = active.name || "";

  return { design, overlay: { name: active.name || "", config: c, seasonal_window: active.seasonal_window } };
}