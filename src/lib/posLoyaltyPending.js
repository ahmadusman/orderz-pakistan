// PENDING loyalty points for the cart being rung at the till.
//
// The SAME formula creditOrderPoints applies when the sale is paid:
//   floor(points_per_currency × subtotal × tier multiplier)
// and nothing at all below the program's earning minimum. The rate and the
// multiplier come from the server with the customer (posLoyalty
// customer_lookup / register_customer), so the till never invents an earn rate.
//
// This only DISPLAYS what the order will earn. Points are credited by the order
// path when the order is paid — never here.

export function pendingPointsFor(member, subtotal) {
  if (!member) return 0;
  const rate = Number(member.effective_rate) || 0;
  const minimum = Number(member.minimum_order_amount) || 0;
  const base = Number(subtotal) || 0;
  if (rate <= 0 || base <= 0 || base < minimum) return 0;
  return Math.floor(rate * base);
}

/** True when the cart is still under the program's earning minimum. */
export function belowEarnMinimum(member, subtotal) {
  if (!member) return false;
  const minimum = Number(member.minimum_order_amount) || 0;
  return minimum > 0 && (Number(subtotal) || 0) < minimum;
}