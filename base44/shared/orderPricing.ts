// Server-side source of truth for what an order costs.
//
// The customer menu may compute totals client-side for instant display, but
// this engine is authoritative: backend functions call it to compute the real
// totals from stored menu prices, vendor settings and validated coupons —
// never from anything the client sent. The client supplies only *choices*
// (menu_item_id, quantity, variation name, option names, addon names) and
// the engine resolves every price from the vendor's own records.
//
// Reuses evaluateAvailability (shared/availability.ts) so availability rules
// are not duplicated.

import { evaluateAvailability } from "./availability.ts";
import { resolveTip, toCents, fromCents } from "./tipMath.ts";
import { taxAmountFor } from "./taxCalc.ts";

export interface OrderLineInput {
  menu_item_id: string;
  quantity: number;
  variation?: string;          // size-variation name
  addons?: string[];           // addon names
  customizations?: { group: string; option: string }[]; // customization option names
  preferences?: string[];      // preference names
}

export interface ComputeOptions {
  profile: any;
  menuItems: any[];
  categories: any[];
  schedules: any[];
  coupons: any[];
  orderItems: OrderLineInput[];
  deliveryType: string;        // pickup | delivery | dine_in | counter | kiosk
  deliveryLocation?: { lat: number; lng: number } | null;
  deliveryZones?: any[];       // named DeliveryZone records; replace the legacy zone when present
  scheduledForMs?: number | null;
  nowMs?: number;
  tip?: number;
  // Customer tip choice (online checkout). The server recomputes the dollar
  // amount from the percent + the vendor's stored tip settings; a client
  // supplied dollar figure is only honoured for tip_type "fixed" (custom).
  tipRequest?: { tip_type?: string; tip_percent?: number | null; tip_fixed?: number | null } | null;
  tipSettings?: any;
}

export interface ComputeLine {
  menu_item_id: string;
  name: string;
  quantity: number;
  price: number;       // unit price (server-computed)
  subtotal: number;     // price * quantity
  variation: string;
  addons: string[];
  customizations: { group: string; option: string }[];
  section: string;
  item_status: string;
}

export interface ComputeResult {
  ok: boolean;
  errors: string[];
  lines: ComputeLine[];
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  packagingFee: number;
  otherFees: number;
  discountAmount: number;
  couponCode: string;
  tip: number;
  tipPercent: number | null;
  tipType: "percent" | "fixed" | "none";
  total: number;
  coupon: any | null;
  distanceKm: number | null;
}

const ROUND = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Haversine distance in km between two lat/lng points.
export function haversineKm(
  lat1: number, lng1: number, lat2: number, lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Point-in-polygon (ray casting). polygon: array of [lat, lng] or {lat,lng}.
export function pointInPolygon(lat: number, lng: number, polygon: any[]): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  const pts = polygon.map((p) =>
    Array.isArray(p) ? { lat: p[0], lng: p[1] } : { lat: p.lat, lng: p.lng }
  );
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].lng, yi = pts[i].lat;
    const xj = pts[j].lng, yj = pts[j].lat;
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function resolveDistanceKm(profile: any, deliveryLocation: any): number | null {
  const loc = profile?.vendor_location;
  if (!loc || typeof loc.lat !== "number" || typeof loc.lng !== "number") return null;
  if (!deliveryLocation || typeof deliveryLocation.lat !== "number") return null;
  return haversineKm(loc.lat, loc.lng, deliveryLocation.lat, deliveryLocation.lng);
}

// --- Multi-zone delivery -----------------------------------------------------
// A vendor may define any number of named DeliveryZone records (radius circles
// or polygons). When active zones exist they REPLACE the legacy single zone:
// an address is deliverable inside ANY zone and the fee is the cheapest matching
// zone. With no zones, the legacy single-zone config applies.

export function activeDeliveryZones(deliveryZones: any[]): any[] {
  return (deliveryZones || []).filter((z: any) => z && z.is_active !== false);
}

// Is the address inside this one zone? Radius zones fall back to the store
// location when no explicit center is set.
export function isLocationInZone(
  zone: any, deliveryLocation: any, storeLocation: any
): boolean {
  if (!zone || !deliveryLocation) return false;
  if (zone.zone_type === "polygon") {
    return pointInPolygon(deliveryLocation.lat, deliveryLocation.lng, zone.polygon || []);
  }
  const centerLat = typeof zone.center_lat === "number" ? zone.center_lat : storeLocation?.lat;
  const centerLng = typeof zone.center_lng === "number" ? zone.center_lng : storeLocation?.lng;
  if (typeof centerLat !== "number" || typeof centerLng !== "number") return false;
  return haversineKm(centerLat, centerLng, deliveryLocation.lat, deliveryLocation.lng) <= (zone.radius_km || 5);
}

export function findMatchingDeliveryZones(
  deliveryZones: any[], deliveryLocation: any, storeLocation: any
): any[] {
  return activeDeliveryZones(deliveryZones).filter((z: any) =>
    isLocationInZone(z, deliveryLocation, storeLocation)
  );
}

// Fee for one zone: base + per-km store distance, clamped to min/max, free over
// a subtotal threshold.
export function zoneDeliveryFee(zone: any, subtotal: number, distanceKm: number | null): number {
  let fee = (zone.base_fee || 0) + (zone.per_km_rate || 0) * (distanceKm || 0);
  if (typeof zone.min_fee === "number") fee = Math.max(fee, zone.min_fee);
  if (typeof zone.max_fee === "number") fee = Math.min(fee, zone.max_fee);
  if (typeof zone.free_delivery_over === "number" && subtotal >= zone.free_delivery_over) fee = 0;
  return ROUND(Math.max(0, fee));
}

export function isWithinDeliveryZone(
  profile: any, deliveryLocation: any, deliveryZones?: any[]
): boolean {
  if (!deliveryLocation) return false;
  const zones = activeDeliveryZones(deliveryZones);
  if (zones.length > 0) {
    return zones.some((z: any) => isLocationInZone(z, deliveryLocation, profile?.vendor_location));
  }
  if (profile?.vendor_delivery_zone_type === "polygon") {
    return pointInPolygon(deliveryLocation.lat, deliveryLocation.lng, profile.vendor_delivery_zone_polygon || []);
  }
  const dist = resolveDistanceKm(profile, deliveryLocation);
  if (dist == null) return false;
  return dist <= (profile?.vendor_delivery_radius || 5);
}

// Delivery fee from the vendor's own config, resolved from distance — never a
// client-supplied figure. Handles none | fixed | free_on_minimum | distance | dynamic.
export function computeDeliveryFee(
  config: any,
  subtotal: number,
  distanceKm: number | null,
  matchedZones?: any[]
): number {
  // Multi-zone: the fee is the cheapest matching zone; the legacy config is
  // ignored while named zones are configured.
  const zones = activeDeliveryZones(matchedZones || []);
  if (zones.length > 0) {
    return Math.min(...zones.map((z: any) => zoneDeliveryFee(z, subtotal, distanceKm)));
  }
  if (!config || config.type === "none") return 0;
  if (config.type === "fixed") return config.fixed_amount || 0;
  if (config.type === "free_on_minimum") {
    return subtotal >= (config.minimum_order || 0) ? 0 : config.fixed_amount || 0;
  }
  if (config.type === "distance") {
    if (distanceKm == null) return 0;
    return ROUND((config.per_km_rate || 0) * distanceKm);
  }
  if (config.type === "dynamic") {
    const dyn = config.dynamic_config || {};
    let fee = (dyn.base_fee || 0) + (dyn.per_km_rate || 0) * (distanceKm || 0);
    if (dyn.peak_hours_enabled && Array.isArray(dyn.peak_hours) && dyn.peak_hours.length) {
      // Surge applies per configured window; we apply the max surge as a
      // conservative bound when any peak window is active "now" — but the engine
      // is timezone-agnostic here, so the simple per-km + base is the base case.
      fee = fee; // peak resolution is done client-display side; server uses base.
    }
    if (typeof dyn.min_fee === "number") fee = Math.max(fee, dyn.min_fee);
    if (typeof dyn.max_fee === "number") fee = Math.min(fee, dyn.max_fee);
    if (typeof dyn.free_delivery_over === "number" && subtotal >= dyn.free_delivery_over) fee = 0;
    return ROUND(fee);
  }
  return 0;
}

// Validate + apply a coupon server-side. Returns { discount, coupon } or throws
// a descriptive error string via the returned `error` field.
export function applyCoupon(
  coupons: any[],
  code: string,
  subtotal: number,
  deliveryType: string,
  nowMs: number,
  vendorId?: string
): { discount: number; coupon: any | null; error?: string } {
  if (!code) return { discount: 0, coupon: null };
  const found = coupons.find(
    (c) => (c.code || "").toLowerCase() === code.toLowerCase()
  );
  if (!found) return { discount: 0, coupon: null, error: "Invalid coupon code" };
  if (!found.is_active) return { discount: 0, coupon: null, error: "This coupon is no longer active" };
  if (found.vendor_id && vendorId && found.vendor_id !== vendorId) {
    return { discount: 0, coupon: null, error: "Coupon does not belong to this store" };
  }
  if (found.applicable_to && found.applicable_to !== "all" && found.applicable_to !== deliveryType) {
    return { discount: 0, coupon: null, error: `Coupon is only valid for ${found.applicable_to.replace("_", " ")} orders` };
  }
  const now = new Date(nowMs);
  if (found.valid_from && new Date(found.valid_from) > now) {
    return { discount: 0, coupon: null, error: "This coupon is not yet active" };
  }
  if (found.valid_until && new Date(found.valid_until) < now) {
    return { discount: 0, coupon: null, error: "This coupon has expired" };
  }
  if (found.minimum_order && subtotal < found.minimum_order) {
    return { discount: 0, coupon: null, error: `Minimum order for this coupon is ${found.minimum_order}` };
  }
  if (typeof found.usage_limit === "number" && typeof found.usage_count === "number" && found.usage_count >= found.usage_limit) {
    return { discount: 0, coupon: null, error: "This coupon has reached its usage limit" };
  }
  let discount = 0;
  if (found.discount_type === "percentage") {
    discount = (subtotal * (found.discount_value || 0)) / 100;
    if (found.maximum_discount) discount = Math.min(discount, found.maximum_discount);
  } else {
    discount = found.discount_value || 0;
  }
  discount = Math.min(discount, subtotal);
  return { discount: ROUND(discount), coupon: found };
}

// Apply an item-level discount to the base price, matching the client logic.
export function discountedBase(item: any): number {
  let base = item.base_price || 0;
  if (item.has_discount && item.discount_value > 0) {
    if (item.discount_type === "percentage") {
      base = base - (base * item.discount_value) / 100;
    } else {
      base = base - item.discount_value;
    }
    base = Math.max(0, base);
  }
  return base;
}

// Authoritative expected line subtotal from stored menu data — the price a line
// *should* ring up at. Used by the POS override-audit path to detect manual
// price changes without rejecting them. Mirrors the per-line math inside
// computeOrderTotals, but skips availability (POS counter sales can ring up
// items regardless of online availability/schedules). Keep in sync with that
// inline math.
export interface ExpectedLineInput {
  variation?: string;
  addons?: string[];
  customizations?: { group: string; option: string }[];
  preferences?: string[];
  quantity?: number;
}

export function expectedLineSubtotal(item: any, line: ExpectedLineInput): number {
  let variationPrice = 0;
  if (line.variation) {
    const sv = (item.size_variations || []).find((v: any) => v.name === line.variation);
    if (sv) variationPrice = sv.price_adjustment || 0;
  }
  let customPrice = 0;
  for (const c of line.customizations || []) {
    const group = (item.customization_groups || []).find((g: any) => g.name === c.group);
    if (!group) continue;
    const opt = (group.options || []).find((o: any) => o.name === c.option);
    if (opt) customPrice += opt.price_adjustment || 0;
  }
  let addonPrice = 0;
  for (const aName of line.addons || []) {
    const a = (item.addons || []).find((x: any) => x.name === aName);
    if (a) addonPrice += a.price || 0;
  }
  let prefPrice = 0;
  for (const pName of line.preferences || []) {
    const p = (item.preferences || []).find((x: any) => x.name === pName);
    if (p) prefPrice += p.price_adjustment || 0;
  }
  const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
  const unit = ROUND(discountedBase(item) + variationPrice + customPrice + addonPrice + prefPrice);
  return ROUND(unit * qty);
}

export function computeOrderTotals(opts: ComputeOptions): ComputeResult {
  const {
    profile, menuItems, categories, schedules, coupons,
    orderItems, deliveryType, deliveryLocation, deliveryZones = [],
    scheduledForMs = null, nowMs = Date.now(), tip = 0,
  } = opts;

  const errors: string[] = [];
  const lines: ComputeLine[] = [];

  const itemMap = new Map<string, any>();
  for (const it of menuItems) itemMap.set(it.id, it);
  const catMap = new Map<string, any>();
  for (const c of categories) catMap.set(c.id, c);
  const schedMap = new Map<string, any>();
  for (const s of schedules) schedMap.set(s.id, s);

  const tz = profile?.vendor_timezone || "UTC";
  const operatingHours = profile?.vendor_operating_hours;
  const pausedUntilMs = profile?.orders_paused_until
    ? new Date(profile.orders_paused_until).getTime()
    : null;

  let subtotal = 0;

  for (const line of orderItems) {
    const item = itemMap.get(line.menu_item_id);
    if (!item) {
      errors.push(`"${line.menu_item_id}" is not available from this store`);
      continue;
    }
    // Availability (reuses the shared engine).
    const category = catMap.get(item.category_id) || null;
    const scheduleItem = item.schedule_id ? schedMap.get(item.schedule_id) : null;
    const scheduleCat = category?.schedule_id ? schedMap.get(category.schedule_id) : null;
    const avail = evaluateAvailability({
      item, category, scheduleItem, scheduleCat, tz, operatingHours,
      pausedUntilMs, nowMs, scheduledForMs,
    });
    if (!avail.available && !(avail.behavior === "preorder" && scheduledForMs)) {
      errors.push(`${item.name || line.menu_item_id}: ${avail.reason}`);
      continue;
    }

    // Variation
    let variationPrice = 0;
    const variationName = line.variation || "";
    if (variationName) {
      const sv = (item.size_variations || []).find((v: any) => v.name === variationName);
      if (!sv) {
        errors.push(`${item.name}: variation "${variationName}" is not offered`);
        continue;
      }
      variationPrice = sv.price_adjustment || 0;
    }

    // Customizations
    let customPrice = 0;
    const matchedCustomizations: { group: string; option: string }[] = [];
    for (const c of line.customizations || []) {
      const group = (item.customization_groups || []).find((g: any) => g.name === c.group);
      if (!group) {
        errors.push(`${item.name}: option group "${c.group}" does not exist`);
        continue;
      }
      const opt = (group.options || []).find((o: any) => o.name === c.option);
      if (!opt) {
        errors.push(`${item.name}: option "${c.option}" is not available in ${c.group}`);
        continue;
      }
      customPrice += opt.price_adjustment || 0;
      matchedCustomizations.push({ group: c.group, option: c.option });
    }
    if (errors.length && errors[errors.length - 1]?.includes("does not exist")) {
      // still accumulate but skip line below
    }
    // Enforce required groups (min_selections).
    for (const g of item.customization_groups || []) {
      if (g.is_required && (g.min_selections || 0) > 0) {
        const selected = (line.customizations || []).filter((c) => c.group === g.name).length;
        if (selected < (g.min_selections || 0)) {
          errors.push(`${item.name}: "${g.name}" requires at least ${g.min_selections} selection(s)`);
        }
      }
    }

    // Addons
    let addonPrice = 0;
    const matchedAddons: string[] = [];
    for (const aName of line.addons || []) {
      const a = (item.addons || []).find((x: any) => x.name === aName);
      if (!a) {
        errors.push(`${item.name}: addon "${aName}" is not offered`);
        continue;
      }
      addonPrice += a.price || 0;
      matchedAddons.push(aName);
    }

    // Preferences
    let prefPrice = 0;
    for (const pName of line.preferences || []) {
      const p = (item.preferences || []).find((x: any) => x.name === pName);
      if (!p) continue; // unknown preference: ignore, don't fail
      prefPrice += p.price_adjustment || 0;
    }

    const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
    const unit = ROUND(discountedBase(item) + variationPrice + customPrice + addonPrice + prefPrice);
    const lineSubtotal = ROUND(unit * qty);
    subtotal += lineSubtotal;

    lines.push({
      menu_item_id: item.id,
      name: item.name,
      quantity: qty,
      price: unit,
      subtotal: lineSubtotal,
      variation: variationName,
      addons: matchedAddons,
      customizations: matchedCustomizations,
      section: "general",
      item_status: "pending",
    });
  }

  subtotal = ROUND(subtotal);

  // Delivery
  let deliveryFee = 0;
  let distanceKm: number | null = null;
  if (deliveryType === "delivery") {
    distanceKm = resolveDistanceKm(profile, deliveryLocation);
    // Reject delivery outside every active zone — or, when the vendor has no
    // named zones, outside the legacy single zone.
    if (deliveryLocation && !isWithinDeliveryZone(profile, deliveryLocation, deliveryZones)) {
      errors.push("Delivery address is outside the store's delivery zone");
    }
    // Fee: cheapest matching zone when zones are configured, else the legacy config.
    const matchedZones = findMatchingDeliveryZones(deliveryZones, deliveryLocation, profile?.vendor_location);
    deliveryFee = computeDeliveryFee(profile?.vendor_delivery_config, subtotal, distanceKm, matchedZones);
  }

  // Packaging + other fees from vendor settings
  const packagingFee = profile?.vendor_packaging_fee || 0;
  const otherFees = ROUND((profile?.vendor_other_fees || []).reduce((s: number, f: any) => s + (f.amount || 0), 0));

  // Coupon FIRST (server-validated). The vendor context is passed explicitly so
  // the vendor-match check works for every caller, not only computeOrderTotals.
  // A vendor's own discount is deducted from the selling price BEFORE tax
  // (CRA: GST/HST applies to the actual selling price) — matching
  // CustomerMenu, WebMenu, Kiosk and the POS till. NEVER tax the full
  // subtotal when a discount is present.
  const couponCode = (opts as any).couponCode || "";
  const couponRes = applyCoupon(coupons, couponCode, subtotal, deliveryType, nowMs, profile?.vendor_id);
  let discountAmount = 0;
  let appliedCoupon: any = null;
  if (couponRes.error) {
    errors.push(couponRes.error);
  } else {
    discountAmount = couponRes.discount;
    appliedCoupon = couponRes.coupon;
  }

  // Tax on the DISCOUNTED subtotal, via the shared tax module (frontend mirror
  // src/lib/taxCalc.js). tests/taxParity.test.js fails if the server and any
  // client surface diverge on this base again.
  // A resolved tax-authority rate (PRA 8% digital / 16% cash) overrides the
  // store's configured percentage; without one, behaviour is unchanged.
  const overrideRate = (opts as any).taxRate;
  const taxPct = overrideRate != null ? Number(overrideRate) : (profile?.vendor_tax?.percentage || 0);
  const taxAmount = taxAmountFor(subtotal, discountAmount, taxPct);

  // Tip: customer's choice, but bounded.
  //   - tipRequest (online checkout): recomputed HERE from the vendor's stored
  //     settings, in integer cents, on subtotal - discount (pre_tax) or
  //     + tax (post_tax). Never on delivery / packaging / other fees. Tax is
  //     already final above and is NOT recalculated — a voluntary tip is not
  //     taxable.
  //   - legacy flat `tip` dollars: unchanged behaviour for existing callers.
  let safeTip = 0;
  let tipPercent: number | null = null;
  let tipType: "percent" | "fixed" | "none" = "none";
  const tipRequest = opts.tipRequest;
  if (tipRequest && (tipRequest.tip_type === "percent" || tipRequest.tip_type === "fixed")) {
    const resolved = resolveTip({
      request: tipRequest,
      settings: opts.tipSettings,
      subtotal, discountAmount, taxAmount,
    });
    if (resolved.error) errors.push(resolved.error);
    safeTip = resolved.tip_amount;
    tipPercent = resolved.tip_percent;
    tipType = resolved.tip_type;
  } else {
    safeTip = Number(tip) || 0;
    if (!isFinite(safeTip) || safeTip < 0) safeTip = 0;
    if (safeTip > 10000) {
      errors.push("Tip amount is unreasonably high");
    }
    safeTip = ROUND(safeTip);
    if (safeTip > 0) tipType = "fixed";
  }

  // Everything except the tip is summed exactly as it always was (float ROUND),
  // so a no-tip order is byte-identical to before. The tip is then added in
  // integer cents so it can never introduce a float artefact.
  const preTipTotal = ROUND(
    Math.max(0, subtotal + deliveryFee + taxAmount + packagingFee + otherFees - discountAmount)
  );
  const total = safeTip > 0
    ? fromCents(toCents(preTipTotal) + toCents(safeTip))
    : preTipTotal;

  return {
    ok: errors.length === 0,
    errors,
    lines,
    subtotal,
    deliveryFee,
    taxAmount,
    packagingFee,
    otherFees,
    discountAmount,
    couponCode: appliedCoupon?.code || "",
    tip: safeTip,
    tipPercent,
    tipType,
    total,
    coupon: appliedCoupon,
    distanceKm,
  };
}