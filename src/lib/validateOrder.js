// Pure, testable customer-order validation extracted from CustomerMenu so the
// { ok, error } contract is enforced in one place and cannot drift back to a
// boolean return (which silently blocked 100% of customer orders).
//
// Returns { ok: true } or { ok: false, error: string } — never a raw boolean.
export function validateCustomerOrder({ cart, orderForm }) {
  if (!cart || cart.length === 0) return { ok: false, error: 'Your cart is empty' };
  if (!orderForm?.customer_name?.trim()) return { ok: false, error: 'Please enter your name' };
  if (!orderForm?.customer_phone?.trim()) return { ok: false, error: 'Please enter your phone number' };
  if (orderForm?.delivery_type === 'delivery' && !orderForm?.customer_address?.trim())
    return { ok: false, error: 'Please enter your delivery address' };
  // A scheduled order is only real once it carries its slot: without one the
  // submission would not match the order type the customer was shown.
  if (orderForm?.is_scheduled && !orderForm?.scheduled_for)
    return { ok: false, error: 'Please choose a date and time for your scheduled order' };
  return { ok: true };
}