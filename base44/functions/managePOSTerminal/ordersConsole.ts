import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import {
  kitchenPaymentVisible,
  kitchenPaymentQueryClause,
  failedPaymentWorkGate,
} from '../../shared/cardPending.ts';
import { isOrderDoneStatus } from '../../shared/tableOccupancy.ts';

// THE POS ORDERS CONSOLE (terminal-token auth).
//
// A cashier must be able to see and manage the live queue without leaving the
// till, and the till has no vendor session — so every read and every write here
// runs on the service role after the terminal token is proved, exactly like the
// rest of managePOSTerminal.
//
// Two actions:
//   get_orders_console   → the live queue + the new-and-waiting count (badge).
//   order_console_action → accept / reject / advance, all through
//                          setOrderStatus so the till applies the same
//                          validation, side effects and audit trail as the
//                          dashboard. Nothing writes Order.status directly.

export const ORDERS_CONSOLE_ACTIONS = new Set([
  'get_orders_console',
  'order_console_action',
]);

export async function handleOrdersConsoleAction({
  base44, action, body, findTerminal, assertPOSEntitled,
}: {
  base44: any;
  action: string;
  body: any;
  findTerminal: (token: string) => Promise<any>;
  assertPOSEntitled: (terminal: any) => Promise<{ ok: boolean; response?: Response }>;
}) {
  const { terminal_token } = body;
  if (!terminal_token)
    return Response.json({ error: 'Token required' }, { status: 400 });

  const terminal = await findTerminal(terminal_token);
  if (!terminal || !terminal.is_activated || !terminal.is_active)
    return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

  const entitled = await assertPOSEntitled(terminal);
  if (!entitled.ok) return entitled.response;

  // ── The live queue ──
  // Every customer-placed channel in a live status. The till's own sources are
  // excluded for the same reason get_online_orders excludes them: counter sales
  // ring up here and table checks live in Open Checks, so listing them again
  // would put the same work in two places.
  if (action === 'get_orders_console') {
    const live = await base44.asServiceRole.entities.Order.filter(
      {
        vendor_id: terminal.vendor_id,
        order_source: { $nin: ['counter', 'table'] },
        status: { $nin: ['completed', 'delivered', 'cancelled'] },
        payment_status: { $ne: 'failed' },
        ...kitchenPaymentQueryClause(),
      },
      '-created_date',
      50
    );

    const visible = live.filter((o: any) => kitchenPaymentVisible(o));
    return Response.json({
      success: true,
      // An order nobody has confirmed yet is the cashier's action item — that
      // is what the shell badge counts.
      new_count: visible.filter((o: any) => o.status === 'pending').length,
      orders: visible.map((o: any) => ({
        id: o.id,
        order_number: o.order_number,
        customer_name: o.customer_name,
        customer_phone: o.customer_phone,
        items: o.items || [],
        subtotal: o.subtotal,
        total_amount: o.total_amount,
        order_type: o.order_type,
        delivery_type: o.delivery_type,
        source: o.source,
        status: o.status,
        payment_status: o.payment_status,
        payment_method: o.payment_method,
        table_number: o.table_number,
        scheduled_for: o.scheduled_for,
        notes: o.notes || '',
        created_date: o.created_date,
      })),
    });
  }

  // ── One action on one order ──
  const { order_id, op, reason, note } = body;
  if (!order_id || !op)
    return Response.json({ error: 'Missing required fields' }, { status: 400 });

  const order: any = await base44.asServiceRole.entities.Order.get(order_id);
  if (!order || order.vendor_id !== terminal.vendor_id)
    return Response.json({ error: 'Order not found' }, { status: 404 });

  if (isOrderDoneStatus(order.status)) {
    return Response.json(
      { error: `Order ${order.order_number || ''} is already ${order.status}`.replace(/\s+/g, ' ') },
      { status: 409 }
    );
  }

  const isDelivery = (order.delivery_type || order.order_type) === 'delivery';
  // The same lifecycle the dashboard's OrderRow advances along.
  const nextOf: Record<string, string> = {
    scheduled: 'confirmed',
    pending: 'confirmed',
    confirmed: 'preparing',
    preparing: 'ready',
    ready: isDelivery ? 'out_for_delivery' : 'delivered',
    out_for_delivery: 'delivered',
  };

  let toStatus: string;
  if (op === 'accept') toStatus = 'confirmed';
  else if (op === 'reject') toStatus = 'cancelled';
  else if (op === 'advance') {
    toStatus = nextOf[order.status] || '';
    if (!toStatus)
      return Response.json({ error: 'Nothing left to advance on this order' }, { status: 409 });
  } else {
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  }

  if (op === 'reject' && !reason)
    return Response.json({ error: 'A reason is required to reject an order' }, { status: 400 });

  // The failed-payment work gate, server-side — the same one the dashboard and
  // the till's status tab enforce. A declined card never reaches the kitchen.
  const failedGate = failedPaymentWorkGate(order, toStatus);
  if (failedGate) return Response.json({ error: failedGate.error }, { status: 409 });

  const cancellation =
    op === 'reject'
      ? {
          reason,
          note: note || '',
          initiator: 'vendor',
          cancelled_by_id: terminal.id,
          cancelled_by_name: terminal.terminal_name || 'POS Terminal',
          cancelled_at: new Date().toISOString(),
          share_reason_with_customer: true,
        }
      : null;

  const { order: updated } = await setOrderStatus({
    base44: base44.asServiceRole,
    order,
    toStatus,
    patch: cancellation ? { cancellation } : {},
    actor: {
      id: terminal.id,
      name: terminal.terminal_name || 'POS Terminal',
      type: 'pos',
    },
    reason: cancellation?.reason || '',
    sideEffects: true,
  });

  return Response.json({ success: true, status: toStatus, order: updated });
}