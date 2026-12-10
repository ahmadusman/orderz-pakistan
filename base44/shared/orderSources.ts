// Pure order-source attribution + reporting math. Shared by the orderSources
// backend function (create-time attribution, historical backfill, CSV export)
// so every figure is derived from one definition of "direct" vs "aggregator".
//
// The frontend mirrors this in src/lib/orderSources.js — keep the two in sync.

import { orderNetContribution, orderNetSubtotal } from "./revenue.ts";

export const DIRECT_SOURCES = ["mobile_app", "web_menu", "whatsapp", "qr_table", "qr_general", "kiosk", "table_ordering", "pos", "phone"];
export const ALL_SOURCES = [...DIRECT_SOURCES, "aggregator", "unknown"];

export const DEFAULT_RATES: Record<string, number> = {
  ubereats: 28,
  doordash: 27,
  skiptheddishes: 25,
  foodpanda: 30,
  other: 15,
};

export const SOURCE_LABELS: Record<string, string> = {
  mobile_app: "Mobile App", web_menu: "Web Menu", whatsapp: "WhatsApp",
  qr_table: "QR — Table", qr_general: "QR — General", kiosk: "Kiosk",
  table_ordering: "Table Ordering", pos: "POS (Counter)", phone: "Phone",
  aggregator: "Aggregator", unknown: "Unknown",
};

export const PLATFORM_LABELS: Record<string, string> = {
  ubereats: "Uber Eats", doordash: "DoorDash", skiptheddishes: "SkipTheDishes",
  foodpanda: "Foodpanda", other: "Other",
};

export function familyOf(source: string | undefined | null): "direct" | "aggregator" | "unknown" {
  if (source === "aggregator") return "aggregator";
  if (!source || source === "unknown") return "unknown";
  return DIRECT_SOURCES.includes(source) ? "direct" : "unknown";
}

export function resolveRates(r: any): Record<string, number> {
  return { ...DEFAULT_RATES, ...(r || {}) };
}

// Country default commission rate used when the vendor has no known
// aggregator platform to anchor the estimate: 30% for Pakistan (Foodpanda),
// 28% for Canada/most others.
export function countryDefault(currency: string): number {
  return currency === "PKR" ? 30 : 28;
}

// The rate applied to direct order value for the commission-saved estimate.
// Prefers the vendor's configured rate for their most-used aggregator platform
// (by subtotal); falls back to the country default when no aggregator is known.
export function applicableRate(orders: any[], rates: Record<string, number>, currency: string): { rate: number; basis: string } {
  const platRev: Record<string, number> = {};
  for (const o of orders) {
    if (familyOf(o.source) !== "aggregator") continue;
    const plat = mapPlatform(o.aggregator_platform);
    if (plat === "other") continue;
    platRev[plat] = (platRev[plat] || 0) + (o.subtotal || o.total_amount || 0);
  }
  let top: string | null = null, topRev = 0;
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
export function commissionSavedFor(orders: any[], rates: any, currency: string) {
  const resolved = resolveRates(rates);
  const ar = applicableRate(orders, resolved, currency);
  let directSubtotal = 0;
  for (const o of orders) {
    if (familyOf(o.source) !== "direct") continue;
    directSubtotal += orderNetSubtotal(o);
  }
  return {
    appliedRate: ar.rate,
    rateBasis: ar.basis,
    directSubtotal,
    commissionSaved: (directSubtotal * ar.rate) / 100,
  };
}

// Derive a source from the legacy coarse order_source enum. Only maps the
// unambiguous cases; "online" cannot be split into web_menu / mobile_app /
// whatsapp from existing data, so it stays unknown (honest, never guessed).
export function deriveFromLegacy(orderSource: string | undefined | null): string {
  switch (orderSource) {
    case "counter": return "pos";
    case "kiosk": return "kiosk";
    case "table": return "table_ordering";
    default: return "unknown";
  }
}

export function mapPlatform(p: string | undefined | null): string {
  const k = (p || "").toLowerCase();
  if (k.includes("uber")) return "ubereats";
  if (k.includes("doordash") || k.includes("door dash")) return "doordash";
  if (k.includes("skip")) return "skiptheddishes";
  if (k.includes("panda") || k.includes("foodpanda")) return "foodpanda";
  return "other";
}

function customerKey(o: any): string | null {
  return o.customer_phone || o.customer_user_id || null;
}

export interface ReportOpts {
  start: Date; end: Date; prevStart: Date; prevEnd: Date;
  rates: Record<string, number>; currency: string;
}

export function computeReport(allOrders: any[], opts: ReportOpts) {
  const { start, end, prevStart, prevEnd, rates, currency } = opts;
  const inPeriod = allOrders.filter((o) => {
    const t = new Date(o.created_date).getTime();
    return t >= start.getTime() && t < end.getTime();
  });
  const inPrev = allOrders.filter((o) => {
    const t = new Date(o.created_date).getTime();
    return t >= prevStart.getTime() && t < prevEnd.getTime();
  });

  // Earliest order per customer key (across ALL orders) → new vs returning.
  const firstSeen = new Map<string, number>();
  for (const o of allOrders) {
    const key = customerKey(o);
    if (!key) continue;
    const t = new Date(o.created_date).getTime();
    if (!firstSeen.has(key) || t < firstSeen.get(key)!) firstSeen.set(key, t);
  }

  const bucket = (list: any[]) => {
    const bySource: Record<string, any> = {};
    const byPlatform: Record<string, any> = {};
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
  const directSubtotal = inPeriod.reduce((s, o) => familyOf(o.source) === "direct" ? s + orderNetSubtotal(o) : s, 0);
  const ar = applicableRate(inPeriod, rates, currency);
  const appliedRate = ar.rate; const rateBasis = ar.basis;
  const typicalRate = appliedRate;
  const savings = directSubtotal * appliedRate / 100;
  const aggCommission = platformRows.reduce((s, r) => s + r.commission, 0);

  // Trend: stack direct vs aggregator across the period, bucketed by day.
  const trend: any[] = [];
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

  // New vs returning by source.
  const nr: Record<string, { new: number; returning: number }> = {};
  for (const o of inPeriod) {
    const src = o.source || "unknown";
    const key = customerKey(o);
    const isNew = !key || (firstSeen.get(key) ?? new Date(o.created_date).getTime()) >= start.getTime() && firstSeen.get(key) === new Date(o.created_date).getTime();
    // Simpler & honest: new if this order is the customer's first ever order.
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

export function reportToCsv(report: any): string {
  const lines: string[] = [];
  lines.push("Order Sources Report");
  lines.push(`Direct orders,${report.headline.directOrders},Direct revenue,${report.headline.directRev.toFixed(2)},Direct share,${(report.headline.directPct * 100).toFixed(1)}%`);
  lines.push(`Aggregator orders,${report.headline.aggOrders},Aggregator revenue,${report.headline.aggRev.toFixed(2)},Aggregator share,${(report.headline.aggPct * 100).toFixed(1)}%`);
  lines.push(`Estimated commission retained (direct),${report.headline.savings.toFixed(2)},at ${report.headline.typicalRate}%`);
  lines.push("");
  lines.push("Breakdown by source");
  lines.push("Source,Family,Orders,Revenue,Share %,Avg order value,Revenue change %");
  for (const r of report.rows) {
    lines.push(`${r.label},${r.family},${r.orders},${r.revenue.toFixed(2)},${(r.share * 100).toFixed(1)}%,${r.aov.toFixed(2)},${r.revChange === null ? "—" : r.revChange.toFixed(1)}`);
  }
  if (report.platformRows.length) {
    lines.push("");
    lines.push("Aggregator platforms");
    lines.push("Platform,Orders,Revenue,Rate %,Est. commission");
    for (const p of report.platformRows) {
      lines.push(`${p.label},${p.orders},${p.revenue.toFixed(2)},${p.rate},${p.commission.toFixed(2)}`);
    }
  }
  lines.push("");
  lines.push("New vs returning by source");
  lines.push("Source,New,Returning");
  for (const n of report.newReturning) lines.push(`${n.label},${n.new},${n.returning}`);
  return lines.join("\n");
}