// Pure, testable decision for CustomerCheckoutDialog.handlePlaceOrder.
//
// validate() MUST return { ok: boolean, error?: string }. A raw boolean return
// (the shape that silently blocked 100% of customer orders — `true.ok` is
// undefined, so `!v.ok` was always true and the dialog showed a bare red-X
// toast) is detected and surfaced as an error instead of silently skipped.
// Keeping this pure lets the submit contract be unit-tested without rendering
// the dialog or the toast system.
export function resolveSubmitDecision(validateResult) {
  if (validateResult && typeof validateResult === 'object' && 'ok' in validateResult) {
    if (validateResult.ok) return { action: 'place' };
    return { action: 'block', error: validateResult.error || 'Please check your order details and try again.' };
  }
  // Raw boolean or any other shape — contract violation. Don't silently skip
  // (that was the original bug); surface a real message so the call site is findable.
  return { action: 'block', error: 'Order validation failed. Please try again.' };
}