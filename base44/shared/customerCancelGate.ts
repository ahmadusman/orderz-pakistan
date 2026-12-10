// The server gate behind the customer's end of the failed-payment loop.
// Called by updateOrderStatus's 'customer_cancel' action:
//
//   customer presses "Cancel this order" on the red failed-payment panel
//     -> updateOrderStatus customer_cancel
//       -> customerCancelFailedGate(order, user)
//         -> order resolves (status 'cancelled', frozen customer-initiated
//            cancellation record) and the red card leaves the vendor's board
//            without staff touching anything.
//
// BOUNDARIES (mirror of the paymentBadge / cardPending rules):
//   1. ONLY the customer's own order (customer_user_id === user.id). Anyone
//      else gets a bare not-found — no existence leak.
//   2. ONLY a genuinely failed card payment (payment_status 'failed'). Cash,
//      card-on-delivery and bank-transfer orders are normal live orders and
//      NEVER cancel through this path.
//   3. ONLY unpaid money (amount_paid 0). A paid order can only be refunded
//      through the central refund workflow — never vanished by a cancel.
//   4. NOT once the order is on its way or delivered.

export interface GateBlock {
  code: string;
  error: string;
}

export function customerCancelFailedGate(
  order: any,
  user: any
): GateBlock | null {
  if (!order || !user || order.customer_user_id !== user.id) {
    return { code: 'not_found', error: 'Order not found' };
  }
  if (String(order.payment_status || 'pending') !== 'failed') {
    return {
      code: 'not_failed',
      error: 'Only an order whose card payment failed can be cancelled here.',
    };
  }
  if (Number(order.amount_paid) > 0) {
    return {
      code: 'already_paid',
      error: 'This order was already paid — contact the restaurant for a refund.',
    };
  }
  if (['out_for_delivery', 'delivered'].includes(String(order.status))) {
    return {
      code: 'too_late',
      error: 'This order is already on its way — contact the restaurant.',
    };
  }
  return null;
}