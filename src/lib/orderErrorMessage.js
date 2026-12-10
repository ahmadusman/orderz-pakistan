// Extracts the most actionable customer-facing message from a createOrder /
// managePOSTerminal function response.
//
// The backend returns { ok, order } on success. On failure it returns either
// { error } (presence validation / 429 rate limit / 500) or
// { error: 'Order could not be placed', errors: [...] } (computeOrderTotals /
// availability rejections). Prefer the specific per-item errors[] over the
// generic top-level string so the customer sees WHY the order failed, not just
// that it did — and never the bare red-X icon that an empty message produced.
export function orderErrorMessage(res, fallback = 'Failed to place order. Please try again.') {
  const data = res?.data || {};
  if (Array.isArray(data.errors) && data.errors.length) {
    return data.errors
      .map((e) => (typeof e === 'string' ? e : (e?.message || e?.reason || JSON.stringify(e))))
      .join('; ');
  }
  return data.error || fallback;
}

// When a functions.invoke call THROWS (non-2xx status), the SDK surfaces an
// axios-style error whose .message is the useless "Request failed with status
// code 400". The server's real reason (error / errors[]) lives on
// error.response.data — extract it so the customer sees WHY, not the HTTP code.
export function invokeErrorMessage(error, fallback = 'Failed to place order. Please try again.') {
  const data = error?.response?.data || {};
  if (Array.isArray(data.errors) && data.errors.length) {
    return data.errors
      .map((e) => (typeof e === 'string' ? e : (e?.message || e?.reason || JSON.stringify(e))))
      .join('; ');
  }
  return data.error || error?.message || fallback;
}