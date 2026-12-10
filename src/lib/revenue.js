// Frontend mirror of base44/shared/revenue.ts — the SINGLE canonical definition
// of "revenue" for every OrderFlow surface. Pure (no platform imports); keep
// byte-identical with the shared module.
//
// CANONICAL DEFINITION (all arithmetic in integer cents)
//   revenue = Σ over saleable orders of ((total_amount − tip_amount) − (refund_total − tip_refunded) − cod_shortfall.amount)
//   - awaiting_payment (online gateway checkout not completed) → excluded entirely
//   - cancelled → 0 (excluded from revenue, value tracked in cancelledExcluded)
//   - fully refunded → 0 but still counted (coherent order count + revenue)
//   - partially refunded → (total − tip) − (refund − refunded-tip)
//   - short COD collection → only what was actually collected (cod_shortfall nets the gap)
//   - refund_total mirrors SUCCEEDED Refund records → failed refunds excluded
//   - TIPS: money collected on behalf of staff, NOT restaurant income — the tip
//     is EXCLUDED from revenue and the un-refunded part is surfaced as
//     tipsCollected (own "Tips collected" line). A refunded tip reduces
//     tipsCollected and reduces the restaurant-side refund by the same amount.
//     Orders without tips are byte-identical to the pre-tip definition.
//
// Pure: takes an already-period-filtered list. Business-day period filtering is
// the caller's job (src/lib/businessDay). See the shared module for full rationale.

function tipOf(o) {
  return Math.min(Math.max(0, Math.round((Number(o?.tip_amount) || 0) * 100)), Math.max(0, Math.round((Number(o?.total_amount) || 0) * 100)));
}

function tipRefundedOf(o) {
  return Math.min(Math.max(0, Math.round((Number(o?.tip_refunded) || 0) * 100)), tipOf(o));
}

// The tip the staff KEEP, for one order (0 when absent/legacy or fully refunded).
export function tipKeptOf(o) {
  return (tipOf(o) - tipRefundedOf(o)) / 100;
}

export function orderNetContribution(o) {
  if (!o) return 0;
  if (o.status === "awaiting_payment") return 0;
  if (o.status === "cancelled") return 0;
  // Identity (in cents): revenue = (total − tip) − (refund − refunded-tip) − shortfall
  const grossC = Math.round((Number(o.total_amount) || 0) * 100);
  const tipC = tipOf(o);
  const tipRefundedC = tipRefundedOf(o);
  const refundC = Math.min(Math.max(0, Math.round((Number(o.refund_total) || 0) * 100)), grossC);
  const restaurantRefundC = Math.min(Math.max(0, refundC - tipRefundedC), grossC - tipC);
  const shortfallC = Math.min(Math.max(0, Math.round((Number(o.cod_shortfall?.amount) || 0) * 100)), grossC - tipC - restaurantRefundC);
  return (grossC - tipC - restaurantRefundC - shortfallC) / 100;
}

// Net subtotal for one order (savings basis). Cancelled → 0; refunds and
// cod_shortfall deducted up to the subtotal. Awaiting-payment → 0.
export function orderNetSubtotal(o) {
  if (!o) return 0;
  if (o.status === "awaiting_payment") return 0;
  if (o.status === "cancelled") return 0;
  const subC = Math.round((Number(o.subtotal != null ? o.subtotal : o.total_amount) || 0) * 100);
  const refundC = Math.min(Math.max(0, Math.round((Number(o.refund_total) || 0) * 100)), subC);
  const shortfallC = Math.min(Math.max(0, Math.round((Number(o.cod_shortfall?.amount) || 0) * 100)), subC - refundC);
  return (subC - refundC - shortfallC) / 100;
}

export function computeRevenue(orders) {
  // Same identity as orderNetContribution, in integer cents so the sum can never
  // drift by a fraction of a cent.
  let grossC = 0, refundsC = 0, shortfallC = 0, cancelledC = 0, tipsKeptC = 0, netC = 0, orderCount = 0;
  for (const o of orders || []) {
    const gC = Math.round((Number(o?.total_amount) || 0) * 100);
    if (o?.status === "awaiting_payment") continue;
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
  const r100 = (c) => c / 100;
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