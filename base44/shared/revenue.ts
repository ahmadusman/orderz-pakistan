// Single canonical definition of "revenue" for EVERY OrderFlow surface.
//
// CANONICAL DEFINITION
//   revenue = Σ over saleable orders of (total_amount − tip_kept − (refund_total − tip_refunded) − cod_shortfall.amount)
//
//   total_amount = the order grand total (subtotal + delivery + tax + packaging
//   + other fees + tip − discount). We never change what it means.
//
//   tip_amount = the voluntary customer tip, ALREADY INSIDE total_amount. Tips
//   are money collected on behalf of STAFF, not restaurant income, so revenue
//   EXCLUDES the tip that was kept (tip_kept = tip_amount − tip_refunded).
//   Orders with no tip (tip_amount absent/0) are untouched — byte-identical to
//   the pre-tip definition.
//
//   refund_total = the sum of SUCCEEDED refunds on the order (mirrors the Refund
//   records) and INCLUDES any refunded tip. The restaurant-side refund is
//   (refund_total − tip_refunded): a full refund returns the tip too
//   (tip_refunded = tip_amount), a partial refund leaves the tip alone unless
//   staff explicitly ticked "also refund the tip". Failed refunds never
//   increment refund_total, so they are excluded by construction.
//
//   cod_shortfall.amount = cash a customer did NOT hand over at a cash-on-
//   delivery (recorded on the order at delivery, with a reason). Money that was
//   never collected is not revenue. Only CRYSTALLIZED shortfalls deduct — an
//   ordinary unpaid/pending order has no cod_shortfall record and still counts
//   as expected revenue.
//
//   - A cancelled order contributes 0 and is excluded (its value is not "revenue").
//   - An order awaiting an ONLINE gateway payment (the `awaiting_payment`
//     state) is NOT a sale yet: it contributes 0 and is excluded entirely. It
//     becomes revenue only when the capture completes. Cash / COD orders are
//     unpaid but REAL — they still count as expected revenue, exactly as before.
//   - A fully-refunded order contributes 0 but is still COUNTED (order count and
//     revenue stay coherent — it was a real sale that was reversed).
//   - A partially-refunded order contributes total_amount − tip − (refund_total − tip_refunded).
//   - A short-collected order contributes what was actually collected.
//
// Tips are surfaced separately as `tipsCollected` — display it as its own line
// labelled "Tips collected". It is NOT added back into revenue anywhere.
//
// Every revenue-consuming surface (Dashboard, Analytics, Day End, Order Sources,
// Savings counter, Report downloads) calls computeRevenue / orderNetContribution
// here. No surface sums total_amount independently after this — if two surfaces
// could produce different numbers, the fix would be incomplete.
//
// This module is PURE: it takes an already-period-filtered order list. Period
// (business-day) filtering is the caller's responsibility via the shared
// businessDay module — revenue never reimplements period logic. Pure + no
// platform imports ⇒ the frontend mirror (src/lib/revenue.js) is byte-identical
// to this file; keep the two in sync.

// ALL arithmetic happens in integer cents and rounds half-up ONCE per quantity,
// so float drift (46.8 − 10 = 31.799999…) can never leak into a report.

// The customer tip on one order, clamped into reality (0 when absent/legacy,
// never negative, never above the order total).
function tipOf(o: any): number {
  return Math.min(Math.max(0, Math.round((Number(o?.tip_amount) || 0) * 100)), Math.max(0, Math.round((Number(o?.total_amount) || 0) * 100)));
}

// The portion of the tip already returned to the customer (≤ tip).
function tipRefundedOf(o: any): number {
  return Math.min(Math.max(0, Math.round((Number(o?.tip_refunded) || 0) * 100)), tipOf(o));
}

// The tip the staff KEEP, for one order (0 when absent/legacy or fully refunded).
export function tipKeptOf(o: any): number {
  return (tipOf(o) - tipRefundedOf(o)) / 100;
}

export function orderNetContribution(o: any): number {
  if (!o) return 0;
  if (o.status === "awaiting_payment") return 0; // not yet a sale — promoted at capture
  if (o.status === "cancelled") return 0;
  // Identity (in cents): revenue = (total − tip) − (refund − refunded-tip) − shortfall
  //   gross−tip  = the restaurant-side money that moved in
  //   refund−tip_refunded = the restaurant-side money returned (a refunded tip
  //     was staff money going back, not restaurant revenue reversing)
  const grossC = Math.round((Number(o.total_amount) || 0) * 100);
  const tipC = tipOf(o);
  const tipRefundedC = tipRefundedOf(o);
  const refundC = Math.min(Math.max(0, Math.round((Number(o.refund_total) || 0) * 100)), grossC);
  const restaurantRefundC = Math.min(Math.max(0, refundC - tipRefundedC), grossC - tipC);
  const shortfallC = Math.min(Math.max(0, Math.round((Number(o.cod_shortfall?.amount) || 0) * 100)), grossC - tipC - restaurantRefundC);
  return (grossC - tipC - restaurantRefundC - shortfallC) / 100;
}

// Net subtotal for one order (used by the savings basis, which is built on
// subtotal, not the grand total). Cancelled → 0; refund_total deducted up to
// the subtotal so a refund that also reversed fees/tax doesn't over-deduct;
// cod_shortfall deducted the same way. Awaiting-payment → 0.
export function orderNetSubtotal(o: any): number {
  if (!o) return 0;
  if (o.status === "awaiting_payment") return 0;
  if (o.status === "cancelled") return 0;
  const subC = Math.round((Number(o.subtotal != null ? o.subtotal : o.total_amount) || 0) * 100);
  const refundC = Math.min(Math.max(0, Math.round((Number(o.refund_total) || 0) * 100)), subC);
  const shortfallC = Math.min(Math.max(0, Math.round((Number(o.cod_shortfall?.amount) || 0) * 100)), subC - refundC);
  return (subC - refundC - shortfallC) / 100;
}

export interface RevenueBreakdown {
  gross: number;            // Σ total_amount of saleable (non-cancelled, non-awaiting) orders
  refundsDeducted: number;  // Σ refund_total of saleable orders (succeeded only)
  shortfallDeducted: number;// Σ cod_shortfall.amount of saleable orders
  cancelledExcluded: number;// Σ total_amount of cancelled orders
  tipsCollected: number;    // Σ (tip_amount − tip_refunded) — NOT part of net; own "Tips collected" line
  net: number;              // gross − refundsDeducted − shortfallDeducted − tipsCollected
  orderCount: number;       // count of saleable orders (fully-refunded counted)
}

export function computeRevenue(orders: any[] | null | undefined): RevenueBreakdown {
  // Same identity as orderNetContribution, in integer cents so the sum can never
  // drift by a fraction of a cent:
  //   net = Σ (total − tip) − (refund − refunded-tip) − shortfall
  let grossC = 0, refundsC = 0, shortfallC = 0, cancelledC = 0, tipsKeptC = 0, netC = 0, orderCount = 0;
  for (const o of orders || []) {
    const gC = Math.round((Number(o?.total_amount) || 0) * 100);
    if (o?.status === "awaiting_payment") continue; // not yet a sale — excluded entirely
    if (o?.status === "cancelled") { cancelledC += gC; continue; }
    const tipC = tipOf(o);
    const tipRefundedC = tipRefundedOf(o);
    const refundC = Math.min(Math.max(0, Math.round((Number(o?.refund_total) || 0) * 100)), gC);
    const restaurantRefundC = Math.min(Math.max(0, refundC - tipRefundedC), gC - tipC);
    const shortC = Math.min(Math.max(0, Math.round((Number(o?.cod_shortfall?.amount) || 0) * 100)), gC - tipC - restaurantRefundC);
    grossC += gC;
    refundsC += refundC;
    shortfallC += shortC;
    tipsKeptC += tipC - tipRefundedC;
    netC += gC - tipC - restaurantRefundC - shortC;
    orderCount += 1;
  }
  const r100 = (c: number) => c / 100;
  return {
    gross: r100(grossC),
    refundsDeducted: r100(refundsC),
    shortfallDeducted: r100(shortfallC),
    cancelledExcluded: r100(cancelledC),
    tipsCollected: r100(tipsKeptC),
    net: r100(netC),
    orderCount,
  };
}