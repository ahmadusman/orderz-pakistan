// Tax base for order totals — SHARED by the server engine (orderPricing.ts)
// and the client surfaces via the byte-identical mirror src/lib/taxCalc.js.
//
// RULE (CRA): a vendor's own discount (coupon or till discount) is deducted
// from the selling price BEFORE tax — GST/HST applies to the actual selling
// price. Tax is never charged on delivery, packaging or other fees, and never
// on a voluntary tip.
//
// PURE (no platform imports). tests/taxParity.test.js imports BOTH copies and
// fails if the server and the client ever diverge on the taxable base again.

export function taxBaseAmount(subtotal: number, discountAmount: number): number {
  return Math.max(0, (Number(subtotal) || 0) - (Number(discountAmount) || 0));
}

// Tax amount in dollars, rounded half-up to 2dp once, on the discounted base.
export function taxAmountFor(subtotal: number, discountAmount: number, ratePct: number): number {
  const rate = Number(ratePct) || 0;
  if (rate <= 0) return 0;
  return Math.round(taxBaseAmount(subtotal, discountAmount) * (rate / 100) * 100) / 100;
}