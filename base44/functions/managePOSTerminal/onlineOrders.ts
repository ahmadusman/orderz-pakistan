// THE TILL'S ONLINE-ORDERS LIST (terminal-token auth).
//
// Extracted verbatim from managePOSTerminal so the entry file stays readable.
// Nothing about the rules changed: the terminal is proved, the vendor's POS
// entitlement is enforced, and the visibility gate is the SAME shared
// definition the Kitchen Display uses (cardPending.ts) — applied both in the
// query and again to the fetched page so the two can never drift.

import { kitchenPaymentVisible, kitchenPaymentQueryClause } from '../../shared/cardPending.ts';

export async function handleGetOnlineOrders({ base44, body, findTerminal, assertPOSEntitled }: any) {
  const { terminal_token } = body;
  if (!terminal_token)
    return Response.json({ error: 'Token required' }, { status: 400 });

  const terminal = await findTerminal(terminal_token);
  if (!terminal || !terminal.is_activated || !terminal.is_active)
    return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

  const entitledOnline = await assertPOSEntitled(terminal);
  if (!entitledOnline.ok) return entitledOnline.response;

  const orders = await base44.asServiceRole.entities.Order.filter(
    {
      vendor_id: terminal.vendor_id,
      // Every customer-placed channel, not a positive list: only the
      // terminal-owned channels are excluded — counter sales ring up on
      // this till, and table checks live in the Open Checks tab — so a new
      // channel can never be silently hidden again. Read on the CANONICAL
      // `source`, never the legacy mirror.
      source: { $nin: ['pos', 'table_ordering', 'qr_table'] },
      // The Orders tab is the day's online trade, not a to-do list: keep
      // every active status visible (pending, confirmed, preparing, ready,
      // out_for_delivery, scheduled) and exclude only the terminal states
      // (delivered, cancelled — plus legacy 'completed' if any ever appear).
      status: { $nin: ['completed', 'delivered', 'cancelled'] },
      // A payment-failed order never reaches a prep surface. It comes
      // back only via a successful retry (→ paid) or a deliberate staff
      // acknowledgement in Order Management (→ pending).
      payment_status: { $ne: 'failed' },
      // A card payment still pending (Square charge-after-create, browser
      // died mid-checkout) is hidden exactly like 'failed'. Cash,
      // card-on-delivery and bank transfer are legitimately unpaid and
      // keep flowing.
      ...kitchenPaymentQueryClause(),
    },
    '-created_date',
    50
  );

  // Belt-and-braces: the same visibility rule applied to the fetched page,
  // so this gate cannot drift from the shared definition.
  const visible = orders.filter((o: any) => kitchenPaymentVisible(o));
  return Response.json({
    success: true,
    orders: visible.map((o) => ({
      id: o.id,
      order_number: o.order_number,
      customer_name: o.customer_name,
      customer_phone: o.customer_phone,
      items: o.items,
      total_amount: o.total_amount,
      order_type: o.order_type,
      status: o.status,
      created_date: o.created_date,
      table_number: o.table_number,
      notes: o.notes,
    })),
  });
}