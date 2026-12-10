// Byte-identical frontend mirror of base44/shared/taxCalc.ts — the shared tax
// base rule: a vendor's own discount is deducted from the selling price BEFORE
// tax (CRA). tests/taxParity.test.js imports BOTH copies and fails on drift.

export function taxBaseAmount(subtotal, discountAmount) {
  return Math.max(0, (Number(subtotal) || 0) - (Number(discountAmount) || 0));
}

export function taxAmountFor(subtotal, discountAmount, ratePct) {
  const rate = Number(ratePct) || 0;
  if (rate <= 0) return 0;
  return Math.round(taxBaseAmount(subtotal, discountAmount) * (rate / 100) * 100) / 100;
}