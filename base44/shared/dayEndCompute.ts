// Day End compute engine — derives EVERY figure from order records (never
// estimated/cached). Used by the dayEndReport backend function for both the
// live "compute" preview and the frozen "close" record, so the two can never
// disagree.
import {
  businessDayWindow, windowFromStart, localHour, wallParts,
  resolveSettings, parseRollover, formatMoney,
  type DaySettings, type Rollover, type DayWindow,
} from "./businessDay.ts";
import { computeRevenue, orderNetContribution, tipKeptOf } from "./revenue.ts";
import { riderFloats, cashNet, isPhysicalCash, isCashSaleSplit, paymentMethodKind } from "./cashCompute.ts";
import { commissionSavedFor } from "./orderSources.ts";
import { channelOf } from "./orderChannel.ts";
import { sumOverrideValue } from "./overrideAudit.ts";
import { orderFulfilment } from "./fulfilment.ts";

type AnyBase44 = any;

export type ComputeInput = {
  vendorId: string;
  now: Date;
  timezone: string;
  currency: string;
  settings?: DaySettings;
  rates?: any; // vendor's aggregator_commission_rates — the ONE rates registry (shared with Order Sources)
  targetDayStart?: Date; // when computing a specific past business day (history)
};

const CHANNEL_LABELS: Record<string, string> = {
  web_menu: "Web menu",
  whatsapp: "WhatsApp",
  qr_table: "QR / table",
  kiosk: "Kiosk",
  pos_counter: "POS / counter",
  aggregator: "Aggregator",
};

function money(currency: string, n: number | null | undefined): number {
  if (n === null || n === undefined || isNaN(n)) return 0;
  return n;
}

function mapChannel(order: any): string {
  // The CANONICAL channel (order.source), not the coarse legacy mirror — so a
  // WhatsApp or aggregator sale is attributed to its own bucket instead of
  // being flattened into "web menu".
  const src = channelOf(order);
  if (src === "pos") return "pos_counter";
  if (src === "kiosk") return "kiosk";
  if (src === "table_ordering" || src === "qr_table") return "qr_table";
  if (src === "whatsapp") return "whatsapp";
  if (src === "aggregator") return "aggregator";
  // Everything customer-facing that is not separately bucketed (web menu, app,
  // phone, generic QR) is the direct web channel.
  return "web_menu";
}

// ONE mapping, shared with cashCompute (paymentMethodKind): cash means money
// physically handed over (cash, COD); cards in person → card_stripe; wallets /
// gift cards / bank transfers follow their own buckets. Never per-surface ad
// hoc lists — they drift.
function paymentBucket(pm: string): string {
  const kind = paymentMethodKind(pm);
  if (kind === "cash") return "cash";
  if (kind === "card") return "card_stripe";
  const p = (pm || "cash").toLowerCase();
  if (p === "paypal") return "paypal";
  if (p === "bank_transfer" || p === "bank" || p === "bank_debit") return "bank_transfer";
  return "other";
}

export async function computeDayEnd(base44: AnyBase44, input: ComputeInput) {
  const settings = resolveSettings(input.settings);
  const rollover = parseRollover(settings.day_rollover_time);
  const tz = input.timezone || "UTC";
  const currency = input.currency || "USD";

  // The business day for "now" (live close) or the requested past window.
  const win: DayWindow = input.targetDayStart
    ? windowFromStart(input.targetDayStart, tz, rollover)
    : businessDayWindow(input.now, tz, rollover);

  // Same weekday last week = the business day that started 7 days before this one.
  const prevStart = new Date(win.start.getTime() - 7 * 86400000);
  const prevWin = windowFromStart(prevStart, tz, rollover);

  // Fetch the vendor's orders (mirrors generateSalesReport: filter then date-slice
  // in code so the business-day boundary — which the DB can't express — is exact).
  const allOrders: any[] = await base44.entities.Order.filter({ vendor_id: input.vendorId }, "-created_date", 2000);
  const inWin = (o: any, w: DayWindow) => {
    const d = new Date(o.created_date).getTime();
    return d >= w.start.getTime() && d < w.end.getTime();
  };
  const orders = allOrders.filter((o) => inWin(o, win));
  const prevOrders = allOrders.filter((o) => inWin(o, prevWin));

  // Refund records are the source of truth for WHY money left an order. The
  // refunded list reads the refund reason from here — never the customer's
  // order note ("no onions" is not a financial reason). Sorted newest-first
  // so the first record per order is the latest refund's reason.
  const allRefunds: any[] = await base44.entities.Refund.filter(
    { vendor_id: input.vendorId, status: "succeeded" },
    "-issued_at",
    1000
  );
  const refundReasonByOrder = new Map<string, string>();
  for (const r of allRefunds) {
    if (r.order_id && !refundReasonByOrder.has(r.order_id)) {
      refundReasonByOrder.set(r.order_id, r.reason || "—");
    }
  }

  // Canonical net revenue (excludes cancelled, deducts refund_total full+partial,
  // failed refunds excluded by construction). Shared with Dashboard/Analytics/
  // Order Sources so every surface shows the same figure for the same day.
  const rev = computeRevenue(orders);
  const prevRev = computeRevenue(prevOrders);
  const totalRevenue = rev.net;
  const totalOrders = rev.orderCount;
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const prevRevenue = prevRev.net;
  const prevOrderCount = prevRev.orderCount;
  const prevAvg = prevOrderCount > 0 ? prevRevenue / prevOrderCount : 0;
  const pct = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : undefined);

  // ── Orders by channel ──
  const channels: Record<string, { count: number; revenue: number; label: string; available: boolean }> = {
    web_menu: { count: 0, revenue: 0, label: CHANNEL_LABELS.web_menu, available: true },
    whatsapp: { count: 0, revenue: 0, label: CHANNEL_LABELS.whatsapp, available: false },
    qr_table: { count: 0, revenue: 0, label: CHANNEL_LABELS.qr_table, available: true },
    kiosk: { count: 0, revenue: 0, label: CHANNEL_LABELS.kiosk, available: true },
    pos_counter: { count: 0, revenue: 0, label: CHANNEL_LABELS.pos_counter, available: true },
    aggregator: { count: 0, revenue: 0, label: CHANNEL_LABELS.aggregator, available: false },
  };
  for (const o of orders) {
    const c = channels[mapChannel(o)];
    c.count += 1;
    c.revenue += orderNetContribution(o);
  }
  const directRevenue = totalRevenue; // channel attribution stays honest (aggregator flagged unavailable)
  // ONE rates registry: the vendor's per-platform aggregator_commission_rates —
  // the same registry (and the same basis: direct net subtotal × applicable
  // rate) the Order Sources report uses, so the two figures are identical.
  const cs = commissionSavedFor(orders, input.rates, currency);
  const commissionSaved = cs.commissionSaved;

  // ── Orders by fulfilment type ──
  const fulfilment = { delivery: 0, pickup: 0, dine_in: 0 };
  // Bucketed from the CANONICAL order_type (never the derived mirror), so a
  // counter or kiosk sale is a pickup and a seated table sale is dine-in —
  // the same split the dashboard's order-type band shows.
  for (const o of orders) {
    const f = orderFulfilment(o);
    if (f === "delivery") fulfilment.delivery += 1;
    else if (f === "dine_in") fulfilment.dine_in += 1;
    else fulfilment.pickup += 1;
  }

  // ── Orders by status ──
  const completed = orders.filter((o) => o.status === "delivered");
  const cancelled = orders.filter((o) => o.status === "cancelled");
  // Refunded = any order with a succeeded refund (full OR partial). The old
  // payment_status==='refunded' check missed partial refunds entirely.
  const refunded = orders.filter((o) => o.refund_status && o.refund_status !== "none");
  const inProgress = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
  const lineItem = (o: any) => ({
    order_number: o.order_number || "—",
    amount: money(currency, Math.min(Number(o.refund_total) || 0, Number(o.total_amount) || 0)),
    reason: o.notes || "—",
    customer_name: o.customer_name || "—",
    time: o.created_date,
  });
  // Refunded lines replace the order-note fallback with the refund reason.
  const refundedLineItem = (o: any) => ({
    ...lineItem(o),
    reason: refundReasonByOrder.get(o.id) || "—",
  });

  // ── Payments ──
  const payBuckets: Record<string, { count: number; amount: number; label: string }> = {
    cash: { count: 0, amount: 0, label: "Cash" },
    card_stripe: { count: 0, amount: 0, label: "Card / Stripe" },
    paypal: { count: 0, amount: 0, label: "PayPal" },
    bank_transfer: { count: 0, amount: 0, label: "Bank transfer" },
    other: { count: 0, amount: 0, label: "Other" },
  };
  for (const o of orders) {
    const b = payBuckets[paymentBucket(o.payment_method)];
    b.count += 1;
    b.amount += orderNetContribution(o);
  }
  const paymentsTotal = Object.values(payBuckets).reduce((s, b) => s + b.amount, 0);
  const paymentDiscrepancy = +(paymentsTotal - totalRevenue).toFixed(2);

  // ── Deductions ──
  const discounts = orders.reduce((s, o) => s + money(currency, o.discount_amount), 0);
  // refundsIssued = canonical sum of refund_total (full + partial, succeeded
  // only — failed refunds excluded). Already deducted from totalRevenue above;
  // shown here as a memo of what was reversed, not a second deduction.
  const refundsIssued = rev.refundsDeducted;
  // COD shortfalls recorded at delivery — cash the customer never handed
  // over. Netted out of revenue (orderNetContribution) and shown as their own
  // deduction line; never attributed to a rider or the drawer.
  const codShortfalls = orders.reduce((s, o) => s + money(currency, Number(o.cod_shortfall?.amount) || 0), 0);
  // Total value manually overridden at the POS (sum of |price_delta| across
  // overridden order lines). Shown alongside discounts and refunds in the Day
  // End report so a manager can see how much pricing discretion staff exercised.
  // Overrides: ONE source — the append-only POSPriceOverride log the POS
  // Overrides report sums (overrideAudit). The old parallel derivation from
  // order lines could drift from the audit log; both surfaces now read the log.
  let overridesValue = 0;
  try {
    const overrideLog: any[] = await base44.entities.POSPriceOverride.filter({ vendor_id: input.vendorId }, "-created_date", 2000);
    overridesValue = sumOverrideValue(overrideLog.filter((r) => {
      const t = new Date(r.created_date).getTime();
      return t >= win.start.getTime() && t < win.end.getTime();
    }));
  } catch { /* log unavailable → 0, matching the report's empty state */ }
  const deliveryFees = orders.reduce((s, o) => s + money(currency, o.delivery_fee), 0);
  const taxes = orders.reduce((s, o) => s + money(currency, o.tax_amount), 0);
  const packagingFees = orders.reduce((s, o) => s + money(currency, o.packaging_fee), 0);
  const otherFees = orders.reduce((s, o) => s + money(currency, o.other_fees), 0);
  const couponCodes: Record<string, number> = {};
  for (const o of orders) {
    if (o.coupon_code) couponCodes[o.coupon_code] = (couponCodes[o.coupon_code] || 0) + money(currency, o.discount_amount);
  }
  // Tips collected for the day: the voluntary customer tips the staff KEEP
  // (tip_amount − tip_refunded). Money collected on behalf of staff — it is
  // already EXCLUDED from revenue/net sales (revenue.ts) and shown here so the
  // day-end "Tips" row (previously "not tracked") reports the payout total.
  const tips = orders.reduce((s, o) => s + money(currency, tipKeptOf(o)), 0);

  // ── Top items ──
  const itemAgg: Record<string, { name: string; qty: number; revenue: number }> = {};
  for (const o of orders) {
    for (const it of o.items || []) {
      const key = it.name || it.menu_item_id || "Unknown";
      if (!itemAgg[key]) itemAgg[key] = { name: key, qty: 0, revenue: 0 };
      itemAgg[key].qty += it.quantity || 1;
      itemAgg[key].revenue += money(currency, it.subtotal);
    }
  }
  const topItems = Object.values(itemAgg).sort((a, b) => b.qty - a.qty).slice(0, 10);

  // ── Items unavailable (snapshot of items currently switched off) ──
  let unavailableItems: { name: string; duration: null }[] = [];
  try {
    const menuItems: any[] = await base44.entities.MenuItem.filter({ vendor_id: input.vendorId }, "-created_date", 1000);
    unavailableItems = menuItems
      .filter((m) => m.is_available === false)
      .map((m) => ({ name: m.name || "—", duration: null as null }));
  } catch { /* MenuItem may be inaccessible; leave empty */ }

  // ── Staff (orders handled per staff, derived from order.staff_id) ──
  const staffAgg: Record<string, { name: string; role: string; orders: number; revenue: number; hours: number | null }> = {};
  let staffShifts: Record<string, any> = {};
  try {
    const staff: any[] = await base44.entities.Staff.filter({ vendor_id: input.vendorId }, "-created_date", 500);
    for (const s of staff) {
      staffAgg[s.id] = { name: s.name || "—", role: s.role || "—", orders: 0, revenue: 0, hours: null };
      staffShifts[s.id] = s.shift_schedule;
    }
  } catch { /* staff module not enabled */ }
  const dayStartWall = wallParts(tz, win.start.getTime());
  const weekday = new Date(win.start.getTime()).toLocaleDateString("en-US", { weekday: "long", timeZone: tz });
  for (const o of orders) {
    if (!o.staff_id) continue;
    if (!staffAgg[o.staff_id]) staffAgg[o.staff_id] = { name: o.staff_name || "—", role: "—", orders: 0, revenue: 0, hours: null };
    staffAgg[o.staff_id].orders += 1;
    staffAgg[o.staff_id].revenue += orderNetContribution(o);
  }
  const staffRows = Object.values(staffAgg).filter((r) => r.orders > 0).map((r) => {
    const shift = staffShifts[Object.keys(staffAgg).find((k) => staffAgg[k] === r)!];
    if (shift && shift[weekday.toLowerCase()] && !shift[weekday.toLowerCase()].is_off) {
      const sh = shift[weekday.toLowerCase()];
      r.hours = sh.start && sh.end ? computeShiftHours(sh.start, sh.end) : null;
    }
    return r;
  });

  // ── Peak hours (vendor-local hourly counts) ──
  const hours: number[] = new Array(24).fill(0);
  for (const o of orders) {
    hours[localHour(tz, new Date(o.created_date).getTime())] += 1;
  }
  const peakHours = hours.map((count, hour) => ({ hour, count }));

  // ── Cash reconciliation (expected) ──
  // Canonical: net cash = Σ (total_amount − succeeded refunds) over cash orders
  // (cashNet). Partial cash refunds are netted exactly like revenue; delivery
  // fees are part of total_amount, so they are never added on top (the old
  // formula added cashDeliveryFees to totals that already included them).
  const cashOrders = orders.filter((o) => paymentBucket(o.payment_method) === "cash" && o.status !== "cancelled");
  const cashOrderTotal = cashOrders.reduce((s, o) => s + cashNet(o), 0);
  const cashDeliveryFees = cashOrders.reduce((s, o) => s + money(currency, o.delivery_fee), 0); // memo only
  const cashRefunds = cashOrders.reduce((s, o) => {
    return s + Math.min(Math.max(0, Number(o.refund_total) || 0), Number(o.total_amount) || 0);
  }, 0);

  // Rider floats DERIVE from orders − settlements − write-offs (cashCompute) —
  // the same ledger Cash Management uses. The legacy cash_in_hand counter is
  // never read here. Floats span business days, so they derive over ALL recent
  // orders, not just this window.
  let riders: { id: string; name: string; holds: number; returned: boolean }[] = [];
  let unreturnedRiderCash = 0;
  if (settings.rider_reconciliation_enabled) {
    try {
      const allRiders: any[] = await base44.entities.DeliveryRider.filter({ vendor_id: input.vendorId }, "-created_date", 200);
      let riderMovements: any[] = [];
      try {
        riderMovements = await base44.entities.CashMovement.filter({ vendor_id: input.vendorId }, "-created_date", 5000);
      } catch { riderMovements = []; }
      riders = riderFloats(allRiders, allOrders, riderMovements).map((r) => ({
        id: r.id,
        name: r.name,
        holds: r.outstanding,
        returned: r.outstanding <= 0,
      }));
      for (const r of riders) if (r.holds > 0) unreturnedRiderCash += r.holds;
    } catch { /* ignore */ }
  }
  const expectedCash = cashOrderTotal - unreturnedRiderCash;

  const summary = {
    headline: {
      totalRevenue, totalOrders, avgOrderValue,
      // Net-revenue breakdown (canonical). Surfaces that show only totalRevenue
      // use .net; Day End shows the full breakdown so the vendor can reconcile.
      gross: rev.gross, refundsDeducted: rev.refundsDeducted, cancelledExcluded: rev.cancelledExcluded,
      comparison: {
        revenueGrowthPct: pct(totalRevenue, prevRevenue),
        ordersGrowthPct: pct(totalOrders, prevOrderCount),
        avgGrowthPct: pct(avgOrderValue, prevAvg),
        prevRevenue, prevOrders: prevOrderCount, prevAvg,
      },
    },
    channels: Object.entries(channels).map(([key, v]) => ({
      key, label: v.label, count: v.count, revenue: v.revenue,
      revenuePct: totalRevenue > 0 ? (v.revenue / totalRevenue) * 100 : 0,
      available: v.available,
    })),
    directVsAggregator: { directRevenue, aggregatorRevenue: null, commissionSaved, appliedRate: cs.appliedRate, rateBasis: cs.rateBasis },
    fulfilment,
    status: {
      completed: completed.length,
      cancelled: cancelled.length,
      refunded: refunded.length,
      inProgress: inProgress.length,
      cancelledList: cancelled.map(lineItem),
      refundedList: refunded.map(refundedLineItem),
    },
    payments: Object.entries(payBuckets).map(([key, b]) => ({ key, label: b.label, count: b.count, amount: b.amount })),
    paymentDiscrepancy,
    deductions: {
      discounts, refundsIssued, codShortfalls, overridesValue, deliveryFees, taxes, packagingFees, otherFees, tips,
      couponCodes: Object.entries(couponCodes).map(([code, amount]) => ({ code, amount })),
    },
    topItems,
    unavailableItems,
    staffRows,
    peakHours,
  };

  return {
    businessDayStart: win.start.toISOString(),
    businessDayEnd: win.end.toISOString(),
    businessDate: win.start.toISOString(),
    timezone: tz,
    currency,
    settings,
    summary,
    cash: {
      expectedCash,
      cashOrderTotal, cashDeliveryFees, cashRefunds, unreturnedRiderCash,
      riders,
    },
    formatMoney: undefined as unknown, // removed before persist (functions can't serialize)
  };
}

function computeShiftHours(start: string, end: string): number | null {
  // "HH:MM" → decimal hours, handling overnight shifts (end < start).
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some(isNaN)) return null;
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60; // overnight
  return +(mins / 60).toFixed(2);
}

// Strip non-serializable helpers before persistence (kept out of the frozen record).
export function sanitizable(payload: any) {
  const { formatMoney, ...rest } = payload;
  void formatMoney;
  return rest;
}