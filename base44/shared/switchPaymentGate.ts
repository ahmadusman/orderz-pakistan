// The server gate behind the customer's "Pay another way" action. Called by
// updateOrderStatus's 'switch_payment_method' action:
//
//   customer presses "Pay another way" on the failed-payment panel
//     -> updateOrderStatus switch_payment_method
//       -> switchPaymentMethodGate(order, user, method, profile)
//         -> the SAME order continues under a method the vendor enables
//            (payment_method switched, failure reason cleared) — no new
//            order, no changed amounts.
//
// BOUNDARIES:
//   1. ONLY the customer's own order (customer_user_id === user.id) — anyone
//      else gets a bare not-found, no existence leak.
//   2. ONLY a genuinely failed card payment (payment_status 'failed') with no
//      money collected (amount_paid 0) — cash, card-on-delivery and
//      bank-transfer orders are normal live orders and never switch here.
//   3. ONLY to a non-capture method the vendor has ENABLED — never 'square'
//      (a fresh card charge is Try Again's job, not a silent status flip).
//   4. NOT once the order is cancelled.

export const CUSTOMER_SWITCHABLE_PAYMENT_METHODS = ['cash', 'card_on_delivery', 'bank_transfer'];

export interface GateBlock {
  code: string;
  error: string;
}

const ENABLED_KEY: Record<string, string> = {
  cash: 'cash_on_delivery',
  card_on_delivery: 'card_on_delivery',
  bank_transfer: 'bank_transfer',
};

export function switchPaymentMethodGate(
  order: any,
  user: any,
  method: any,
  profile: any
): GateBlock | null {
  if (!order || !user || order.customer_user_id !== user.id) {
    return { code: 'not_found', error: 'Order not found' };
  }
  if (String(order.payment_status || 'pending') !== 'failed') {
    return {
      code: 'not_failed',
      error: 'Only an order whose card payment failed can be paid another way.',
    };
  }
  if (Number(order.amount_paid) > 0) {
    return { code: 'already_paid', error: 'This order was already paid.' };
  }
  if (order.status === 'cancelled') {
    return { code: 'cancelled', error: 'This order was cancelled.' };
  }
  const m = String(method || '');
  if (!CUSTOMER_SWITCHABLE_PAYMENT_METHODS.includes(m)) {
    return { code: 'bad_method', error: 'That payment method is not available here.' };
  }
  const pm = profile?.vendor_payment_methods || {};
  if (!pm?.[ENABLED_KEY[m]]?.enabled) {
    return { code: 'unavailable', error: 'That payment method is not available for this store.' };
  }
  return null;
}