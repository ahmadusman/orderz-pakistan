import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import {
  kitchenPaymentVisible,
  kitchenPaymentQueryClause,
  failedPaymentWorkGate,
} from '../../shared/cardPending.ts';
import { isOrderDoneStatus } from '../../shared/tableOccupancy.ts';
import { requireManagerPin } from '../../shared/managerPin.ts';
import {
  performCancel, performRefund, reportOrderIssue, resolveOrderIssue,
} from '../../shared/orderIssueActions.ts';
import { assignRiderToOrder } from '../../shared/riderAssign.ts';
import { loadUberConfig, isUberConfigActive } from '../../shared/uberDirect.ts';

// The sensitive till actions. Every one of them moves money, ends a sale or
// commits a courier, so each requires a manager PIN verified SERVER-side
// (shared/managerPin.ts) and leaves a StaffActivityLog entry naming the manager
// who approved it. They all reuse the dashboard's own implementations — the
// refund maths, loyalty clawback, inventory restore and rider stamp exist once,
// in shared/orderIssueActions.ts and shared/riderAssign.ts.
const SENSITIVE_OPS = new Set([
  'cancel', 'refund', 'issue', 'resolve_issue', 'dispatch', 'dispatch_uber',
]);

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

// One order as the till needs it — shared by the live queue and the recent
// list, so the two can never drift apart.
function projectOrder(o: any, issuesByOrder: Record<string, any[]>) {
  return {
    id: o.id,
    order_number: o.order_number,
    customer_name: o.customer_name,
    customer_phone: o.customer_phone,
    items: o.items || [],
    subtotal: o.subtotal,
    total_amount: o.total_amount,
    // Money actually collected / returned, so the row's paid-vs-due figure is
    // honest on a finished order too (a short COD sale or a refunded one).
    amount_paid: o.amount_paid,
    refund_total: o.refund_total,
    tip_amount: o.tip_amount,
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
    issues: issuesByOrder[o.id] || [],
  };
}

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
        // Canonical channel only — the legacy mirror is never queried.
        source: { $nin: ['pos', 'table_ordering', 'qr_table'] },
        status: { $nin: ['completed', 'delivered', 'cancelled'] },
        payment_status: { $ne: 'failed' },
        ...kitchenPaymentQueryClause(),
      },
      '-created_date',
      50
    );

    const visible = live.filter((o: any) => kitchenPaymentVisible(o));

    // What a manager can dispatch to, and the open issues a manager can
    // resolve — read alongside the queue so choosing a sensitive action needs
    // no extra round trip. Best-effort: the queue must render even if one of
    // these reads fails.
    const [riders, openIssues, uberConfig] = await Promise.all([
      base44.asServiceRole.entities.DeliveryRider
        .filter({ vendor_id: terminal.vendor_id, is_active: true }).catch(() => []),
      base44.asServiceRole.entities.OrderIssue
        .filter({ vendor_id: terminal.vendor_id, is_resolved: false }).catch(() => []),
      loadUberConfig(base44.asServiceRole, terminal.vendor_id).catch(() => null),
    ]);
    const issuesByOrder: Record<string, any[]> = {};
    for (const issue of openIssues || []) {
      (issuesByOrder[issue.order_id] ||= []).push({
        id: issue.id, type: issue.type, note: issue.note, created_at: issue.created_at,
      });
    }

    // The recent (finished) orders — the cashier's lookup, deliberately kept
    // OUT of the live queue so the queue keeps meaning "work to do". This is
    // what the till opens to reprint a receipt, check what was sold or refund,
    // and it includes every channel (the till's own counter sales too) because
    // it is history, not a work list.
    const recent = await base44.asServiceRole.entities.Order
      .filter(
        {
          vendor_id: terminal.vendor_id,
          status: { $in: ['delivered', 'completed', 'cancelled'] },
        },
        '-created_date',
        25
      )
      .catch(() => []);

    return Response.json({
      success: true,
      // An order nobody has confirmed yet is the cashier's action item — that
      // is what the shell badge counts.
      new_count: visible.filter((o: any) => o.status === 'pending').length,
      // Uber dispatch stays on the dashboard (it re-quotes and can refund the
      // difference); the till offers it disabled, with that reason, rather than
      // a button that would fail.
      uber_available: isUberConfigActive(uberConfig),
      riders: (riders || [])
        .filter((r: any) => r.current_status !== 'on_delivery')
        .map((r: any) => ({ id: r.id, name: r.name, phone: r.phone })),
      orders: visible.map((o: any) => projectOrder(o, issuesByOrder)),
      recent: (recent || []).map((o: any) => projectOrder(o, issuesByOrder)),
    });
  }

  // ── One action on one order ──
  const { order_id, op, reason, note } = body;
  if (!order_id || !op)
    return Response.json({ error: 'Missing required fields' }, { status: 400 });

  // One read per action, shared with the sensitive cores below (they re-resolve
  // the order to keep their own authorisation contract).
  let cachedOrder: any = null;
  const resolveOrder = async (id: string) => {
    if (cachedOrder && cachedOrder.id === id) return cachedOrder;
    const found = await base44.asServiceRole.entities.Order.get(id).catch(() => null);
    return found && found.vendor_id === terminal.vendor_id ? found : null;
  };
  const resolveIssue = async (id: string) => {
    const rows = await base44.asServiceRole.entities.OrderIssue.filter({ id }).catch(() => []);
    const issue = rows && rows[0];
    return issue && issue.vendor_id === terminal.vendor_id ? issue : null;
  };

  const order: any = await resolveOrder(order_id);
  cachedOrder = order;
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });

  // ── Sensitive actions: manager PIN first, then the shared core ──
  if (SENSITIVE_OPS.has(op)) {
    return await runSensitiveAction({
      base44, terminal, order, op, body, resolveOrder, resolveIssue,
    });
  }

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

// ── SENSITIVE ACTIONS (manager PIN) ─────────────────────────────────────────
//
// Refund, cancel, raise/resolve an issue and dispatch. Each one:
//   1. is refused unless a manager PIN is verified SERVER-side — the till's
//      dialog is only a prompt, the gate is here;
//   2. runs the SAME implementation the dashboard uses (shared cores), so the
//      refund maths, loyalty clawback, inventory restore, rider float and rider
//      stamp can never drift between the two surfaces;
//   3. leaves exactly one StaffActivityLog entry naming the manager who
//      approved it (cancel is logged by the canonical writer, which receives
//      that same manager as its actor).
//
// A plain `reject` of an incoming order stays PIN-free on purpose: declining an
// order nobody has started is a cashier call, not a manager decision. Cancelling
// an order already in the pipeline is a manager decision, so it is `cancel`.
const SENSITIVE_LABELS: Record<string, string> = {
  cancel: 'cancellation',
  refund: 'refund',
  issue: 'issue report',
  resolve_issue: 'issue resolution',
  dispatch: 'dispatch',
  dispatch_uber: 'Uber dispatch',
};

async function runSensitiveAction({
  base44, terminal, order, op, body, resolveOrder, resolveIssue,
}: any) {
  // 1. The gate — before the shared cores see the request at all.
  const gate = await requireManagerPin({
    client: base44.asServiceRole,
    vendorId: terminal.vendor_id,
    pin: body.manager_pin,
    terminalId: terminal.id,
    action: SENSITIVE_LABELS[op] || 'action',
  });
  if (!gate.ok) return Response.json({ error: gate.error }, { status: gate.status });
  const manager = gate.manager;

  const ctx = {
    client: base44.asServiceRole,
    // 'staff': the accountable human is a staff member with a PIN, not the
    // vendor account — the audit trail says so.
    actor: { id: manager.id, name: manager.name, role: 'staff' },
    resolveOrder,
    resolveIssue,
  };

  // 2. Perform.
  let response: Response;
  let detail = '';
  if (op === 'cancel') {
    response = await performCancel(ctx, body);
    detail = `Cancelled order ${order.order_number || order.id} from the till (${body.reason || ''})`;
  } else if (op === 'refund') {
    response = await performRefund(ctx, body);
    detail = `Refunded order ${order.order_number || order.id} from the till (${body.kind || 'full'})`;
  } else if (op === 'issue') {
    response = await reportOrderIssue(ctx, body);
    detail = `Raised a ${body.type || ''} issue on order ${order.order_number || order.id}`;
  } else if (op === 'resolve_issue') {
    response = await resolveOrderIssue(ctx, body);
    detail = `Resolved an issue on order ${order.order_number || order.id}`;
  } else if (op === 'dispatch') {
    const assigned = await assignRiderToOrder({
      client: base44.asServiceRole,
      vendorId: terminal.vendor_id,
      order,
      riderId: body.rider_id,
      actor: { id: manager.id, name: manager.name },
    });
    if (!assigned.ok) return Response.json({ error: assigned.error }, { status: assigned.status });
    response = Response.json({
      ok: true,
      dispatch: assigned.dispatch,
      rider: { id: assigned.rider.id, name: assigned.rider.name },
    });
    detail = `Dispatched order ${order.order_number || order.id} to rider ${assigned.rider.name}`;
  } else {
    // Uber Direct is deliberately not offered at the till: its dispatch
    // re-quotes the trip and can auto-refund the fare difference against the
    // customer's card — a money path owned by the dashboard, with a vendor
    // session behind it. An honest refusal beats a half-run dispatch.
    return Response.json({
      error: 'Uber dispatch is started from Delivery Management on the dashboard — it re-quotes the trip and may refund the fare difference. Use In-house dispatch here, or send this order to the dashboard.',
    }, { status: 400 });
  }

  // 3. Audit — one entry per approved action, naming the manager. Cancel is
  //    already logged by the canonical writer (with this manager as its actor),
  //    so logging again here would double the trail.
  if (op !== 'cancel' && response.status < 300) {
    let payload: any = null;
    try { payload = await response.clone().json(); } catch { /* body already read */ }
    await base44.asServiceRole.entities.StaffActivityLog.create({
      vendor_id: terminal.vendor_id,
      staff_id: manager.id,
      staff_name: manager.name,
      action_type: op === 'refund' ? 'payment_processed' : 'order_modified',
      action_description: `${detail} — approved by ${manager.name} (manager PIN) at ${terminal.terminal_name || 'POS'}`,
      related_entity_type: 'Order',
      related_entity_id: order.id,
      metadata: {
        order_number: order.order_number || '',
        sensitive_action: op,
        approved_by: manager.name,
        approved_by_id: manager.id,
        terminal_id: terminal.id,
        terminal_name: terminal.terminal_name || '',
        amount: payload?.amount ?? null,
        issue_id: payload?.issue?.id || body.issue_id || null,
      },
    }).catch(() => { /* audit must never block the action */ });
  }

  return response;
}