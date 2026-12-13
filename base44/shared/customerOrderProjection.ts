// Customer-facing order projection. Order RLS no longer grants customers a
// raw read of the Order entity; customer surfaces read through
// getCustomerOrders, which runs this projection so vendor-internal
// annotations never reach the customer:
//   - whatsapp_updates (the vendor's internal outreach log) — dropped whole
//   - voided_lines[].reason / voided_by_* (staff void notes) — stripped,
//     the line_id + voided_at stay so the kitchen-facing fact survives
//   - cod_shortfall.reason / note / recorded_by_* (why the customer
//     underpaid, and who recorded it) — stripped; amount + recorded_at stay,
//     the customer still needs to know what they owe

export function sanitizeOrderForCustomer(order: any): any {
  if (!order) return order;
  const clean: any = { ...order };
  delete clean.whatsapp_updates;

  // An order awaiting an online gateway payment reads as "pending" to the
  // customer — the internal state only means "the gateway hasn't finished
  // yet". After capture it IS pending; if abandoned it becomes cancelled.
  if (clean.status === "awaiting_payment") clean.status = "pending";


  clean.voided_lines = (Array.isArray(order.voided_lines) ? order.voided_lines : []).map((v: any) => {
    const { reason, voided_by_id, voided_by_name, ...keep } = v || {};
    return keep;
  });

  if (order.cod_shortfall) {
    const { reason, note, recorded_by_id, recorded_by_name, ...keep } = order.cod_shortfall;
    clean.cod_shortfall = keep;
  }

  return clean;
}

// Identity for the customer order read route (getCustomerOrders). Only an
// authenticated platform user reads here, and only their OWN orders
// (optionally narrowed to one vendor). Guests never read orders through this
// route: tableside QR guests are authorised by their HMAC session token
// inside managePOSTerminal, which serves the check server-side and needs no
// Order entity read — so the RLS read tightening cannot lock them out.
export function resolveCustomerOrderAccess(
  user: any,
  params: { vendor_id?: string } = {}
): { authorized: boolean; query?: Record<string, any> } {
  if (!user || !user.id) return { authorized: false };
  return {
    authorized: true,
    query: {
      customer_user_id: user.id,
      ...(params.vendor_id ? { vendor_id: params.vendor_id } : {}),
    },
  };
}

/** Digits only, so "+1 (555) 010-0100" and "15550100100" compare equal. */
function phoneDigits(phone: any): string {
  return String(phone || '').replace(/\D/g, "");
}

/** The customer's OWN account phone — the only phone this route trusts. */
export function userAccountPhone(user: any): string {
  return phoneDigits(user?.customer_phone);
}

/**
 * True when an order carries the signed-in customer's own account phone.
 * Used ONLY to recover orders created before the session bound the order to
 * the account (older web/phone orders and guest orders placed with the same
 * number) — an order already bound to a DIFFERENT account is never matched.
 */
export function orderMatchesUserPhone(order: any, user: any): boolean {
  if (!order || order.customer_user_id) return false;
  const mine = userAccountPhone(user);
  const theirs = phoneDigits(order.customer_phone);
  if (!mine || !theirs) return false;
  if (mine === theirs) return true;
  // Different country-code / formatting prefixes: compare the last 10 digits.
  return mine.length >= 10 && theirs.length >= 10 && mine.slice(-10) === theirs.slice(-10);
}

// The single-order path: an authenticated customer may fetch an order only
// when it is bound to their own account, or when it is still unattributed and
// carries their own account phone.
export function isCustomerOwnOrder(order: any, user: any): boolean {
  if (!order || !user) return false;
  return order.customer_user_id === user.id || orderMatchesUserPhone(order, user);
}