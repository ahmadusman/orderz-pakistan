// Customer-tip math. PURE (no platform imports) so the frontend mirror in
// src/lib/tipMath.js stays byte-identical and vitest can run it directly.
//
// RULES (Canada: a voluntary tip is NOT subject to GST/HST):
//   - tip is calculated on subtotal - discount (pre_tax) or
//     subtotal - discount + tax (post_tax). NEVER on delivery, packaging,
//     other fees.
//   - ALL arithmetic is integer cents; round half-up ONCE at the end.
//   - tax_amount is never touched by a tip.

export type TipBasis = "pre_tax" | "post_tax";
export type TipType = "percent" | "fixed" | "none";

export const DEFAULT_TIP_SETTINGS = {
  tips_enabled_online: false,
  tip_presets: [10, 15, 18, 20],
  tip_presets_pickup: [0, 5, 10],
  tip_default: null as number | null,
  tip_basis: "pre_tax" as TipBasis,
  allow_custom_tip: true,
};

export const MAX_TIP_CENTS = 1_000_000; // $10,000 — matches the engine's sanity bound

export function toCents(amount: number): number {
  // Round half-up on the cent boundary; EPSILON guards 0.285 * 100 = 28.499999…
  return Math.round(((Number(amount) || 0) + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

// Tip base in cents.
export function tipBaseCents(
  subtotal: number, discountAmount: number, taxAmount: number, basis: TipBasis
): number {
  let base = toCents(subtotal) - toCents(discountAmount);
  if (basis === "post_tax") base += toCents(taxAmount);
  return Math.max(0, base);
}

// round_half_up(base * percent / 100) in integer cents. percent may be
// fractional (e.g. 12.5): scale to basis points so no float multiply happens.
export function tipCentsForPercent(baseCents: number, percent: number): number {
  const p = Number(percent);
  if (!isFinite(p) || p <= 0 || baseCents <= 0) return 0;
  const bp = Math.round(p * 100); // percent in 1/100ths of a percent
  // base * bp / 10000, half-up, integers only.
  return Math.floor((baseCents * bp + 5000) / 10000);
}

export interface TipRequest {
  tip_type?: string;          // "percent" | "fixed" | "none"
  tip_percent?: number | null;
  tip_fixed?: number | null;  // dollars, only for tip_type "fixed"
}

export interface TipResult {
  tip_amount: number;               // dollars, 2dp
  tip_percent: number | null;
  tip_type: TipType;
  error?: string;
}

// Resolve what the customer asked for into a validated tip. The server calls
// this with the vendor's stored settings — client-supplied dollar amounts are
// never trusted for percent tips (the server recomputes from the percent).
export function resolveTip(opts: {
  request: TipRequest | null | undefined;
  settings: Partial<typeof DEFAULT_TIP_SETTINGS> | null | undefined;
  subtotal: number; discountAmount: number; taxAmount: number;
}): TipResult {
  const none: TipResult = { tip_amount: 0, tip_percent: null, tip_type: "none" };
  const s = { ...DEFAULT_TIP_SETTINGS, ...(opts.settings || {}) };
  const req = opts.request;
  if (!req || !s.tips_enabled_online) return none;
  const type = req.tip_type;
  if (type !== "percent" && type !== "fixed") return none;

  if (type === "percent") {
    const pct = Number(req.tip_percent);
    if (!isFinite(pct) || pct <= 0) return none;
    if (pct > 100) return { ...none, error: "Tip percentage is unreasonably high" };
    const base = tipBaseCents(opts.subtotal, opts.discountAmount, opts.taxAmount, s.tip_basis as TipBasis);
    const cents = tipCentsForPercent(base, pct);
    if (cents <= 0) return none;
    return { tip_amount: fromCents(cents), tip_percent: pct, tip_type: "percent" };
  }

  // fixed (custom amount) — only when the vendor allows it
  if (!s.allow_custom_tip) return { ...none, error: "Custom tips are not enabled for this store" };
  const cents = toCents(Number(req.tip_fixed));
  if (!isFinite(cents) || cents <= 0) return none;
  if (cents > MAX_TIP_CENTS) return { ...none, error: "Tip amount is unreasonably high" };
  return { tip_amount: fromCents(cents), tip_percent: null, tip_type: "fixed" };
}

// Which preset list applies to the order type.
export function presetsFor(settings: any, deliveryType: string): number[] {
  const s = { ...DEFAULT_TIP_SETTINGS, ...(settings || {}) };
  const list = deliveryType === "pickup" ? s.tip_presets_pickup : s.tip_presets;
  return (Array.isArray(list) ? list : []).map(Number).filter((n) => isFinite(n) && n >= 0);
}