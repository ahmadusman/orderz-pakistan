// Frontend mirror of base44/shared/orderSources.ts. Pure attribution + report
// math shared by the Order Sources report and the dashboard compact card so
// both agree with the backend export. Keep in sync with the shared module.

import { businessDayWindow, parseRollover, wallParts, localWallToInstant } from "@/lib/businessDay";
import { orderNetContribution, orderNetSubtotal } from "@/lib/revenue";

export const DIRECT_SOURCES = ["mobile_app", "web_menu", "whatsapp", "qr_table", "qr_general", "kiosk", "table_ordering", "pos", "phone"];
export const ALL_SOURCES = [...DIRECT_SOURCES, "aggregator", "unknown"];

export const DEFAULT_RATES = { ubereats: 28, doordash: 27, skiptheddishes: 25, foodpanda: 30, other: 15 };

export const SOURCE_LABELS = {
  mobile_app: "Mobile App", web_menu: "Web Menu", whatsapp: "WhatsApp",
  qr_table: "QR — Table", qr_general: "QR — General", kiosk: "Kiosk",
  table_ordering: "Table Ordering", pos: "POS (Counter)", phone: "Phone",
  aggregator: "Aggregator", unknown: "Unknown",
};

export const PLATFORM_LABELS = {
  ubereats: "Uber Eats", doordash: "DoorDash", skiptheddishes: "SkipTheDishes",
  foodpanda: "Foodpanda", other: "Other",
};

export const DIRECT_COLOR = "#2563EB";    // accent blue (Pass C: one accent for direct)
export const AGGREGATOR_COLOR = "#94A3B8"; // neutral slate (Pass C: neutral for aggregator)

export function familyOf(source) {
  if (source === "aggregator") return "aggregator";
  if (!source || source === "unknown") return "unknown";
  return DIRECT_SOURCES.includes(source) ? "direct" : "unknown";
}

export function resolveRates(r) {
  return { ...DEFAULT_RATES, ...(r || {}) };
}

// Country default commission rate: 30% Pakistan (Foodpanda), 28% Canada/most.
export function countryDefault(currency) {
  return currency === "PKR" ? 30 : 28;
}

// Rate applied to direct order value for the savings estimate. Prefers the
// vendor's configured rate for their most-used aggregator platform (by
// subtotal); falls back to the country default when no aggregator is known.
export function applicableRate(orders, rates, currency) {
  const platRev = {};
  for (const o of orders) {
    if (familyOf(o.source) !== "aggregator") continue;
    const plat = mapPlatform(o.aggregator_platform);
    if (plat === "other") continue;
    platRev[plat] = (platRev[plat] || 0) + (o.subtotal || o.total_amount || 0);
  }
  let top = null, topRev = 0;
  for (const p of Object.keys(platRev)) { if (platRev[p] > topRev) { top = p; topRev = platRev[p]; } }
  if (top) {
    const rate = rates[top] ?? DEFAULT_RATES[top] ?? countryDefault(currency);
    return { rate, basis: `${PLATFORM_LABELS[top] || top} (${rate}%)` };
  }
  const rate = countryDefault(currency);
  return { rate, basis: `typical ${currency} rate (${rate}%)` };
}

// Commission-saved from ONE rates registry — the vendor's per-platform
// aggregator_commission_rates (editable in Order Sources). Day End calls this
// with its in-window orders so its "commission saved" figure is IDENTICAL to
// the Order Sources report's for the same day: one registry, one basis
// (direct net subtotal × applicable rate).
export function commissionSavedFor(orders, rates, currency) {
  const resolved = resolveRates(rates);
  const ar = applicableRate(orders, resolved, currency);
  let directSubtotal = 0;
  for (const o of orders) {
    if (familyOf(o.source) !== 'direct') continue;
    directSubtotal += orderNetSubtotal(o);
  }
  return {
    appliedRate: ar.rate,
    rateBasis: ar.basis,
    directSubtotal,
    commissionSaved: (directSubtotal * ar.rate) / 100,
  };
}

// Detect the vendor's own app (installed PWA) vs the web menu on a browser.
export function detectWebSource() {
  try {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    return standalone ? "mobile_app" : "web_menu";
  } catch {
    return "web_menu";
  }
}

// Pull ?ref= / utm_source / utm_medium / utm_campaign off the menu URL.
export function referringChannelFromURL() {
  try {
    const u = new URL(window.location.href);
    const ref = u.searchParams.get("ref") || u.searchParams.get("utm_source");
    if (!ref) return null;
    const medium = u.searchParams.get("utm_medium");
    const campaign = u.searchParams.get("utm_campaign");
    return [ref, medium, campaign].filter(Boolean).join(" / ");
  } catch {
    return null;
  }
}

// Derive source from the legacy coarse order_source enum (unambiguous only).
export function deriveFromLegacy(orderSource) {
  switch (orderSource) {
    case "counter": return "pos";
    case "kiosk": return "kiosk";
    case "table": return "table_ordering";
    default: return "unknown";
  }
}

export function mapPlatform(p) {
  const k = (p || "").toLowerCase();
  if (k.includes("uber")) return "ubereats";
  if (k.includes("doordash") || k.includes("door dash")) return "doordash";
  if (k.includes("skip")) return "skiptheddishes";
  if (k.includes("panda") || k.includes("foodpanda")) return "foodpanda";
  return "other";
}

function customerKey(o) {
  return o.customer_phone || o.customer_user_id || null;
}

// Period windows using the vendor's business-day rollover so "Today" matches
// Day End boundaries exactly.
export function periodFromPreset(preset, tz, rolloverTime, customStart, customEnd) {
  const rollover = parseRollover(rolloverTime);
  const now = new Date();
  if (preset === "today") {
    const w = businessDayWindow(now, tz, rollover);
    const prev = businessDayWindow(new Date(w.start.getTime() - 1), tz, rollover);
    return { start: w.start, end: w.end, prevStart: prev.start, prevEnd: prev.end };
  }
  if (preset === "week") {
    const end = businessDayWindow(now, tz, rollover).end;
    const start = new Date(end.getTime() - 7 * 86400000);
    return { start, end, prevStart: new Date(start.getTime() - 7 * 86400000), prevEnd: new Date(start.getTime()) };
  }
  if (preset === "month") {
    const end = businessDayWindow(now, tz, rollover).end;
    const start = new Date(end.getTime() - 30 * 86400000);
    return { start, end, prevStart: new Date(start.getTime() - 30 * 86400000), prevEnd: new Date(start.getTime()) };
  }
  const start = new Date(customStart);
  const end = new Date(customEnd);
  const len = end.getTime() - start.getTime();
  return { start, end, prevStart: new Date(start.getTime() - len), prevEnd: new Date(start.getTime()) };
}

export function computeReport(allOrders, opts) {
  const { start, end, prevStart, prevEnd, rates, currency } = opts;
  const inPeriod = allOrders.filter((o) => {
    const t = new Date(o.created_date).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  const inPrev = allOrders.filter((o) => {
    const t = new Date(o.created_date).getTime();
    return t >= prevStart.getTime() && t < prevEnd.getTime();
  });

  const firstSeen = new Map();
  for (const o of allOrders) {
    const key = customerKey(o);
    if (!key) continue;
    const t = new Date(o.created_date).getTime();
    if (!firstSeen.has(key) || t < firstSeen.get(key)) firstSeen.set(key, t);
  }

  const bucket = (list) => {
    const bySource = {};
    const byPlatform = {};
    let revenue = 0, count = 0;
    for (const o of list) {
      const src = o.source || "unknown";
      const rev = orderNetContribution(o); // canonical net (cancelled/refunds handled)
      revenue += rev; count++;
      const s = bySource[src] || (bySource[src] = { source: src, orders: 0, revenue: 0 });
      s.orders++; s.revenue += rev;
      if (src === "aggregator") {
        const plat = mapPlatform(o.aggregator_platform);
        const p = byPlatform[plat] || (byPlatform[plat] = { platform: plat, orders: 0, revenue: 0 });
        p.orders++; p.revenue += rev;
      }
    }
    return { bySource, byPlatform, revenue, count };
  };

  const cur = bucket(inPeriod);
  const prev = bucket(inPrev);

  const sources = new Set([...Object.keys(cur.bySource), ...Object.keys(prev.bySource)]);
  const rows = [...sources].map((src) => {
    const c = cur.bySource[src] || { orders: 0, revenue: 0 };
    const p = prev.bySource[src] || { orders: 0, revenue: 0 };
    const aov = c.orders ? c.revenue / c.orders : 0;
    const revChange = p.revenue > 0 ? ((c.revenue - p.revenue) / p.revenue) * 100 : null;
    return {
      source: src, label: SOURCE_LABELS[src] || src, family: familyOf(src),
      orders: c.orders, revenue: c.revenue,
      share: cur.revenue > 0 ? c.revenue / cur.revenue : 0,
      aov, revChange,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  const platformRows = Object.keys(cur.byPlatform).map((plat) => {
    const c = cur.byPlatform[plat];
    const rate = rates[plat] ?? rates.other ?? 15;
    return {
      platform: plat, label: PLATFORM_LABELS[plat] || plat,
      orders: c.orders, revenue: c.revenue, rate,
      commission: c.revenue * rate / 100,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  const directRev = DIRECT_SOURCES.reduce((s, src) => s + (cur.bySource[src]?.revenue || 0), 0);
  const directOrders = DIRECT_SOURCES.reduce((s, src) => s + (cur.bySource[src]?.orders || 0), 0);
  const aggRev = cur.bySource.aggregator?.revenue || 0;
  const aggOrders = cur.bySource.aggregator?.orders || 0;
  const totalRev = cur.revenue;
  const totalOrders = cur.count;
  // Savings basis = net subtotal of direct orders (cancelled excluded, partial
  // AND full refunds deducted via refund_total). Replaces the old full-refund-
  // only payment_status gate so partials aren't counted at full value.
  const directSubtotal = inPeriod.reduce((s, o) => familyOf(o.source) === "direct" ? s + orderNetSubtotal(o) : s, 0);
  const ar = applicableRate(inPeriod, rates, currency);
  const appliedRate = ar.rate; const rateBasis = ar.basis;
  const typicalRate = appliedRate;
  const savings = directSubtotal * appliedRate / 100;
  const aggCommission = platformRows.reduce((s, r) => s + r.commission, 0);

  const trend = [];
  const dayMs = 86400000;
  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / dayMs));
  for (let i = 0; i < days; i++) {
    const dStart = new Date(start.getTime() + i * dayMs);
    const dEnd = new Date(dStart.getTime() + dayMs);
    let d = 0, a = 0;
    for (const o of inPeriod) {
      const t = new Date(o.created_date).getTime();
      if (t >= dStart.getTime() && t < dEnd.getTime()) {
        const net = orderNetContribution(o);
        if (familyOf(o.source) === "aggregator") a += net;
        else if (familyOf(o.source) === "direct") d += net;
      }
    }
    trend.push({
      date: dStart.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      direct: Math.round(d), aggregator: Math.round(a),
    });
  }

  const nr = {};
  for (const o of inPeriod) {
    const src = o.source || "unknown";
    const key = customerKey(o);
    const firstTs = key ? firstSeen.get(key) : null;
    const isNewCust = !key ? true : firstTs === new Date(o.created_date).getTime();
    if (!nr[src]) nr[src] = { new: 0, returning: 0 };
    if (isNewCust) nr[src].new++; else nr[src].returning++;
  }
  const newReturning = Object.keys(nr).map((src) => ({
    source: src, label: SOURCE_LABELS[src] || src,
    new: nr[src].new, returning: nr[src].returning,
  })).sort((a, b) => (b.new + b.returning) - (a.new + a.returning));

  return {
    currency,
    headline: {
      directOrders, directRev, aggOrders, aggRev,
      totalOrders, totalRev,
      directPct: totalRev > 0 ? directRev / totalRev : 0,
      aggPct: totalRev > 0 ? aggRev / totalRev : 0,
      savings, typicalRate, appliedRate, rateBasis, directSubtotal, aggCommission,
    },
    rows, platformRows, trend, newReturning,
    unknownOrders: cur.bySource.unknown?.orders || 0,
    unknownRev: cur.bySource.unknown?.revenue || 0,
  };
}

// Calendar-aware window for the commission-savings card. "This year" = Jan 1 →
// now in the vendor's timezone; "This month" = first of month → now; "All time"
// = subscription start → now. Boundaries use the same tz math as Day End.
export function periodWindowForSavings(period, tz, startDate) {
  const now = new Date();
  if (period === "month") {
    const w = wallParts(tz, now.getTime());
    return { start: new Date(localWallToInstant(tz, w.year, w.month, 1, 0, 0)), end: now };
  }
  if (period === "year") {
    const w = wallParts(tz, now.getTime());
    return { start: new Date(localWallToInstant(tz, w.year, 1, 1, 0, 0)), end: now };
  }
  const start = startDate ? new Date(startDate) : new Date(now.getTime() - 365 * 86400000);
  return { start, end: now };
}

function monthLabel(d) {
  try { return d.toLocaleDateString(undefined, { month: "short" }); } catch { return ""; }
}

function monthBuckets(inPeriod, start, end, period, monthsSubscribed, rate, subscriptionMonthly) {
  const count = period === "month" ? 1 : period === "year" ? 12 : Math.min(12, Math.max(1, monthsSubscribed));
  const buckets = [];
  const e = new Date(end);
  for (let i = count - 1; i >= 0; i--) {
    const bEnd = new Date(e.getFullYear(), e.getMonth() - i + 1, 1);
    const bStart = new Date(e.getFullYear(), e.getMonth() - i, 1);
    buckets.push({ start: bStart, end: bEnd, label: monthLabel(bStart) });
  }
  if (buckets.length) {
    if (buckets[0].start < start) buckets[0].start = new Date(start.getTime());
    buckets[buckets.length - 1].end = new Date(end.getTime());
  }
  return buckets.map((b) => {
    let sub = 0, ord = 0;
    for (const o of inPeriod) {
      const t = new Date(o.created_date).getTime();
      if (t >= b.start.getTime() && t < b.end.getTime() && familyOf(o.source) === "direct") {
        const ns = orderNetSubtotal(o);
        if (ns > 0 || o.status !== "cancelled") { sub += ns; ord++; }
      }
    }
    return { label: b.label, orders: ord, value: sub, commission: sub * rate / 100, kept: sub * rate / 100 - (subscriptionMonthly || 0) };
  });
}

// savings = Σ(direct subtotal × applicable rate) − OrderFlow subscription cost
// for the same period. Direct orders only, subtotal (not total), excluding
// cancelled/refunded. Subscription is shown as a visible line, never a silent
// adjustment. Never rounds up. Derived from order records — no cached totals.
export function computeSavings(allOrders, opts) {
  const { start, end, rates, currency, subscriptionMonthly, period, monthsSubscribed } = opts;
  const inPeriod = allOrders.filter((o) => {
    const t = new Date(o.created_date).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  const ar = applicableRate(inPeriod, rates, currency);
  const rate = ar.rate;
  const direct = inPeriod.filter((o) => familyOf(o.source) === "direct" && o.status !== "cancelled");
  const directSubtotal = direct.reduce((s, o) => s + orderNetSubtotal(o), 0);
  const directOrders = direct.length;
  const commissionWouldHavePaid = directSubtotal * rate / 100;
  const monthsCost = period === "month" ? 1 : period === "year" ? 12 : Math.max(1, monthsSubscribed);
  const subscriptionCost = (subscriptionMonthly || 0) * monthsCost;
  const kept = commissionWouldHavePaid - subscriptionCost;
  const monthly = monthBuckets(inPeriod, start, end, period, monthsSubscribed, rate, subscriptionMonthly);
  return {
    currency, period, directOrders, directSubtotal,
    appliedRate: rate, rateBasis: ar.basis,
    commissionWouldHavePaid, subscriptionCost,
    subscriptionMonthly: subscriptionMonthly || 0, kept, monthly,
  };
}