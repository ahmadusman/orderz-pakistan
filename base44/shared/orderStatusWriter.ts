import { releaseTableWhenOrderDone } from './tableOccupancy.ts';
import { clawbackOrderPoints } from './loyaltyClawback.ts';
import { isDeliveryFulfilment } from './fulfilment.ts';
import { enqueueStatusUpdate } from './whatsappOutbox.ts';
import { completeInHouseDispatch } from './riderMirror.ts';

// THE ONE writer of Order.status.
//
// Every channel — dashboard, POS, kiosk, kitchen board, rider app, customer
// cancel, payment gateways, partner webhooks — moves an order's status through
// setOrderStatus. The status key is written in exactly one place (here), so the
// same validation, the same side effects and the same audit trail apply
// whatever the channel. Rules are UNCHANGED: this module encodes the behaviour
// the call sites already had, it does not add new gates.
//
//   • toStatus omitted  → payment/metadata-only write (no status key at all).
//   • toStatus === current → no status key, patch still written (a verified
//     transfer on an already-'confirmed' order must still record 'paid').
//   • patch             → extra fields merged into the SAME write, so a paid
//     order is never paid-but-unworkable and a rider is never stamped without
//     the status moving (atomicity is preserved; no second write is introduced).
//   • sideEffects       → the transition hooks (table release, loyalty clawback
//     on cancel, Uber auto-dispatch on ready). Default FALSE so a caller that
//     already performs its own hooks never fires them twice; the dashboard
//     transition path (updateOrderStatus) opts in, exactly as before.
//   • audit             → a StaffActivityLog entry per real transition.

export const ORDER_STATUSES = [
  'scheduled', 'awaiting_payment', 'pending', 'confirmed', 'preparing',
  'ready', 'out_for_delivery', 'delivered', 'cancelled',
];

// A status the order has already finished in. Nothing moves out of these
// without saying so explicitly (force), so a late webhook or a stale board
// can't resurrect a cancelled or delivered order.
const TERMINAL_STATUSES = ['delivered', 'cancelled'];

export type OrderStatusActor = {
  id?: string;
  name?: string;
  type?: 'vendor' | 'admin' | 'customer' | 'pos' | 'rider' | 'partner' | 'system';
};

export type SetOrderStatusArgs = {
  base44: any;
  /** The order, when the caller already loaded it (avoids a second read). */
  order?: any;
  /** Otherwise the order id — loaded through the caller's own client (RLS). */
  orderId?: string;
  /** Target status. Omit for a payment/metadata-only write. */
  toStatus?: string | null;
  /** Fields written in the SAME update as the status. */
  patch?: Record<string, any>;
  actor?: OrderStatusActor;
  reason?: string;
  sideEffects?: boolean;
  audit?: boolean;
  force?: boolean;
};

export type SetOrderStatusResult = {
  changed: boolean;
  from: string;
  to: string;
  order: any;
};

export async function setOrderStatus({
  base44,
  order: given,
  orderId,
  toStatus = null,
  patch = {},
  actor = {},
  reason = '',
  sideEffects = false,
  audit = true,
  force = false,
}: SetOrderStatusArgs): Promise<SetOrderStatusResult> {
  const order = given || (orderId ? await base44.entities.Order.get(orderId) : null);
  if (!order || !order.id) throw new Error('setOrderStatus: order not found');

  const from = order.status || '';
  if (toStatus && !ORDER_STATUSES.includes(toStatus)) {
    throw new Error(`setOrderStatus: unknown status "${toStatus}"`);
  }
  if (toStatus && TERMINAL_STATUSES.includes(from) && toStatus !== from && !force) {
    throw new Error(
      `setOrderStatus: order ${order.order_number || order.id} is ${from} and cannot move to ${toStatus}`
    );
  }

  const changed = !!toStatus && toStatus !== from;
  const body: Record<string, any> = { ...patch, ...(changed ? { status: toStatus } : {}) };

  const updated = Object.keys(body).length
    ? await base44.entities.Order.update(order.id, body)
    : order;

  if (!changed) {
    return { changed: false, from, to: from, order: updated };
  }

  const to = String(toStatus);

  // Automatic customer update: queued for the vendor's WhatsApp bridge. In its
  // own try/catch — a notification can never block or fail the status change.
  try {
    await enqueueStatusUpdate({ base44, order: { ...order, status: to }, status: to });
  } catch (e) {
    console.error('orderStatusWriter: WhatsApp update enqueue failed:', (e as Error).message);
  }

  // Delivery finished: close the in-house dispatch and free the rider, WHATEVER
  // channel marked it delivered (the dashboard/POS path used to skip this, so
  // riders stayed stuck 'on_delivery' forever). Unconditional + best-effort so it
  // can never block the status change; idempotent so the rider-app path, which
  // already closes the dispatch, never double-counts.
  if (to === 'delivered') {
    try {
      await completeInHouseDispatch(base44, { vendorId: order.vendor_id, orderId: order.id });
    } catch (e) {
      console.error('orderStatusWriter: rider release on delivery failed:', (e as Error).message);
    }
  }

  if (sideEffects) {
    // A CANCELLED dine-in order frees its table — the sale was voided, so
    // nobody is seated for it. A 'delivered' order must NOT free the table:
    // the party is still seated once the kitchen serves them (prepaid OR
    // pay-at-end), so the table stays 'occupied' until the pointer is cleared
    // and staff clear the table — exactly what the settle_check path does,
    // which keeps the table 'occupied' after payment. Best-effort: never
    // blocks the status change.
    if (to === 'cancelled' && order.table_id) {
      await releaseTableWhenOrderDone(base44, order.vendor_id, order.table_id, order.id);
    }

    // Loyalty: a cancelled order gives back exactly the points it moved.
    // Idempotent and best-effort — it can never block the status change.
    if (to === 'cancelled') {
      await clawbackOrderPoints(base44, {
        order_id: order.id,
        order_number: order.order_number,
        reason: 'cancelled',
      }).catch(() => {});
    }

    // Auto-dispatch to Uber when an order is marked READY.
    if (to === 'ready') {
      try {
        const isDelivery = isDeliveryFulfilment(order);
        if (isDelivery && order.payment_status === 'paid') {
          const cfgs = await base44.entities.DeliveryPartnerConfig
            .filter({ vendor_id: order.vendor_id, partner: 'uber_direct' }).catch(() => []);
          const cfg = cfgs && cfgs[0];
          if (cfg && cfg.is_active && cfg.auto_dispatch) {
            const existing = await base44.entities.DeliveryDispatch
              .filter({ order_id: order.id, partner: 'uber_direct' }).catch(() => []);
            const active = (existing || []).some(
              (d: any) => !['failed', 'cancelled', 'delivered'].includes(d.status));
            if (!active) {
              await base44.functions.invoke('manageUberDelivery',
                { action: 'dispatch', order_id: order.id });
            }
          }
        }
      } catch (_) { /* swallow: never block the status change; failures are
                       already recorded as a DeliveryDispatch and shown in the
                       Uber Failed-alerts panel */ }
    }
  }

  if (audit) {
    await appendAudit(base44, order, { from, to, actor, reason });
  }

  return { changed: true, from, to, order: updated };
}

// Append-only trail. Never allowed to block or fail the status change itself.
async function appendAudit(
  base44: any,
  order: any,
  { from, to, actor, reason }: { from: string; to: string; actor: OrderStatusActor; reason: string }
) {
  try {
    const store = base44.asServiceRole?.entities?.StaffActivityLog || base44.entities.StaffActivityLog;
    const who = actor.name || actor.type || 'system';
    await store.create({
      vendor_id: order.vendor_id,
      staff_id: actor.id || '',
      staff_name: who,
      action_type: to === 'cancelled' ? 'order_cancelled' : 'order_modified',
      action_description:
        `Order ${order.order_number || order.id}: ${from || '—'} → ${to}` +
        (reason ? ` (${reason})` : ''),
      related_entity_type: 'Order',
      related_entity_id: order.id,
      metadata: {
        order_number: order.order_number || '',
        old_value: from,
        new_value: to,
        ...(actor.type ? { actor_type: actor.type } : {}),
      },
    });
  } catch (e) {
    console.error('orderStatusWriter: audit entry failed:', (e as Error).message);
  }
}