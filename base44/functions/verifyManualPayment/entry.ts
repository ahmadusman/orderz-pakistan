import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { creditOrderPoints } from '../../shared/loyaltyEngine.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import {
  AWAITING_VERIFICATION_STATUS,
  auditEntry,
  appendAudit,
} from '../../shared/manualPayments.ts';

// THE vendor's end of a manual pay-by-transfer order (bank transfer / Raast /
// JazzCash / EasyPaisa).
//
// Nothing on the platform can see whether the money arrived — the customer sent
// it to the vendor's own bank account or wallet. So the vendor checks their
// statement for a transfer carrying the order number and answers here:
//
//   mark_paid  → the money arrived. amount_paid = total, payment_status 'paid',
//                and the order is accepted (or stays scheduled) so it enters the
//                normal flow: kitchen-visible, workable, points credited.
//   reject     → the money never arrived (or the wrong amount). payment_status
//                becomes 'failed' with the vendor's reason, which already keeps
//                the order off the kitchen and unworkable until staff
//                deliberately acknowledge or cancel it. Never silently accepted.
//
// Both decisions are frozen on the order (payment_verification) and appended to
// the append-only payment_audit trail, so a disputed transfer has a record.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id, action, reason, note } = body || {};
    if (!order_id || !action) {
      return Response.json({ error: 'order_id and action are required' }, { status: 400 });
    }
    if (!['mark_paid', 'reject'].includes(action)) {
      return Response.json({ error: 'Unknown action' }, { status: 400 });
    }

    const orders = await base44.entities.Order.filter({ id: order_id });
    const order = orders?.[0];
    if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

    // Only the store that owns the order (or an admin) may answer for it.
    if (order.vendor_id !== user.id && user.role !== 'admin') {
      return Response.json({ error: 'Order not found' }, { status: 404 });
    }

    if (String(order.payment_status) !== AWAITING_VERIFICATION_STATUS) {
      return Response.json({
        error: 'This order is not waiting for a payment check any more.',
        code: 'not_awaiting_verification',
        payment_status: order.payment_status,
      }, { status: 409 });
    }

    const actor = {
      id: user.id,
      name: user.full_name || user.vendor_store_name || 'Vendor',
      role: user.role === 'admin' && order.vendor_id !== user.id ? 'admin' : 'vendor',
    };
    const total = Number(order.total_amount) || 0;
    const nowIso = new Date().toISOString();

    if (action === 'mark_paid') {
      const nextStatus = order.status === 'scheduled' ? 'scheduled' : 'confirmed';
      // Paid + workable in ONE write through the canonical writer: an order is
      // never left paid but off the board.
      const { order: updated } = await setOrderStatus({
        base44,
        order,
        toStatus: nextStatus,
        actor: { id: actor.id, name: actor.name, type: actor.role as any },
        reason: 'manual transfer verified',
        force: true,
        patch: {
          payment_status: 'paid',
          amount_paid: total,
          payment_failure_reason: null,
          payment_verification: {
            action: 'verified',
            by_id: actor.id,
            by_name: actor.name,
            at: nowIso,
            reason: note ? String(note) : '',
          },
          payment_audit: appendAudit(order.payment_audit, auditEntry({
            action: 'verified',
            actor_id: actor.id,
            actor_name: actor.name,
            actor_role: actor.role as any,
            amount: total,
            method: order.payment_method,
            note: note ? String(note) : '',
          })),
        },
      });

      // Points are earned when the money is real, not when the order is placed.
      if (order.customer_phone) {
        await creditOrderPoints(base44, {
          vendor_id: order.vendor_id,
          customer_phone: order.customer_phone,
          customer_user_id: order.customer_user_id || undefined,
          customer_name: order.customer_name,
          subtotal: Number(order.subtotal) || 0,
          order_id: order.id,
          order_number: order.order_number,
        }).catch(() => {});
      }

      // Tell the customer their order is confirmed.
      await base44.functions.invoke('sendCustomerStatusNotification', {
        order_id: order.id,
        status: nextStatus,
      }).catch(() => {});

      return Response.json({ ok: true, order: updated, status: nextStatus });
    }

    // reject — the money did not arrive. 'failed' already keeps this order off
    // the kitchen and blocks forward moves until staff acknowledge or cancel it.
    const rejectReason = String(reason || '').trim() || 'Transfer not received';
    const updated = await base44.entities.Order.update(order.id, {
      payment_status: 'failed',
      payment_failure_reason: rejectReason,
      payment_verification: {
        action: 'rejected',
        by_id: actor.id,
        by_name: actor.name,
        at: nowIso,
        reason: rejectReason,
      },
      payment_audit: appendAudit(order.payment_audit, auditEntry({
        action: 'rejected',
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role as any,
        amount: total,
        method: order.payment_method,
        note: rejectReason,
      })),
    });

    await base44.functions.invoke('sendCustomerStatusNotification', {
      order_id: order.id,
      status: order.status,
    }).catch(() => {});

    return Response.json({ ok: true, order: updated });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}