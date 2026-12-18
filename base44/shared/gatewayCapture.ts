// Single source of truth for marking a gateway order PAID and promoting it
// onto the vendor's board. THREE paths converge here — the browser capture
// (vendorPayment capture_paypal / confirm via webhook), the PayPal webhook,
// and the sweep's "PayPal says it was paid" path — so all three behave
// identically: idempotent, alert exactly once, loyalty credited exactly once.
// (Stripe's confirm_stripe keeps its own inline promotion for now.)

import { awaitingTransition } from './awaitingPayment.ts';
import { sendFcmToVendorDevices } from './fcm.ts';
import { creditOrderPoints } from './loyaltyEngine.ts';
import { clearNeedsBillOnPayment } from './clearNeedsBillOnPayment.ts';
import { setOrderStatus } from './orderStatusWriter.ts';

// The new-order alert fired when an awaiting-payment order becomes real.
export async function fireNewOrderAlert(base44: any, vendorId: string, order: any, extraBody = '') {
  try {
    await sendFcmToVendorDevices(base44, vendorId, {
      title: '🛎️ New Order Received!',
      body: `Order #${order.order_number || 'N/A'} from ${order.customer_name || 'Customer'} — ${Number(order.total_amount || 0).toFixed(2)}${extraBody ? ` (${extraBody})` : ''}`,
      data: {
        order_id: order.id || '',
        order_number: order.order_number || 'N/A',
        vendor_id: vendorId
      },
      link: '/OrderManagement'
    });
  } catch { /* the alert must never block the payment */ }
}

// Loyalty earning for a captured awaiting-payment order (the create path
// skipped it). Best-effort — loyalty failures never block payment.
export async function creditLoyaltyOnCapture(base44: any, order: any) {
  if (!order?.customer_phone) return;
  try {
    await creditOrderPoints(base44, {
      vendor_id: order.vendor_id,
      customer_phone: order.customer_phone,
      customer_user_id: order.customer_user_id || null,
      customer_name: order.customer_name,
      subtotal: Number(order.subtotal) || 0,
      order_id: order.id,
      order_number: order.order_number,
    });
  } catch { /* non-critical */ }
}

// Promote an unpaid gateway order to paid + on the board. Idempotent: an
// already-paid order is skipped (no second alert, no double loyalty credit),
// an auto-cancelled order is refused. `arrived_late` marks payments confirmed
// by the webhook or the sweep AFTER the customer's browser failed to report
// back — the vendor's alert says so.
export async function promoteOrderPaid(
  base44: any,
  order: any,
  opts: { payment_reference?: string; paypal_capture_id?: string | null; arrived_late?: boolean } = {}
): Promise<{ promoted: boolean; order: any; cancelled?: true }> {
  const { payment_reference, paypal_capture_id = null, arrived_late = false, late_note } = opts;
  if (!order || order.payment_status === 'paid') return { promoted: false, order };
  const trans = awaitingTransition(order);
  if (trans && 'cancelled' in trans) return { promoted: false, order, cancelled: true };

  const patch: any = {
    payment_status: 'paid',
    payment_reference: payment_reference || order.payment_reference || '',
    amount_paid: Number(order.total_amount) || 0,
    payment_failure_reason: null, // a paid order has no failure to show
  };
  if (paypal_capture_id) patch.paypal_capture_id = paypal_capture_id;

  // Paid + on the board in ONE write through the canonical writer: the status
  // rides the payment write, so an order is never paid but unworkable.
  const { order: updated } = await setOrderStatus({
    base44: base44.asServiceRole,
    order,
    toStatus: trans?.toStatus || null,
    patch,
    actor: { name: 'payment gateway', type: 'partner' },
    reason: arrived_late ? 'payment captured (arrived late)' : 'payment captured',
    force: true,
  });
  // Table paid via QR / online checkout: clear its "needs bill" flag.
  // Best-effort — never blocks or fails the payment.
  await clearNeedsBillOnPayment(base44, order.vendor_id, order.table_id, order.id);
  // Exactly once, at the moment the order becomes real: new-order alert.
  if (trans?.shouldAlert) {
    await fireNewOrderAlert(
      base44,
      order.vendor_id,
      updated,
      arrived_late ? (late_note || 'confirmed by PayPal after checkout — arrived late') : ''
    );
    await creditLoyaltyOnCapture(base44, updated);
  }
  return { promoted: true, order: updated };
}