// Suspended POS transactions — a held sale at the till.
//
// A suspended transaction parks the cart, its table / take-out context, its
// discount and the attached loyalty customer so the till can take the next
// order. NOTHING is paid and NOTHING is credited while it is held: the pending
// points are recomputed from the resumed cart on screen, and the order path
// awards them only once the sale is finally paid in full.
//
// Every action authenticates with the terminal token (the till has no user
// session), so the vendor is always the terminal's own vendor.

type Ctx = {
  base44: any;
  action: string;
  body: any;
  findTerminal: (token: string) => Promise<any>;
  assertPOSEntitled: (terminal: any) => Promise<{ ok: boolean; response?: any }>;
  round2: (n: number) => number;
};

export const SUSPEND_ACTIONS = new Set([
  'suspend_sale',
  'list_suspended',
  'resume_suspended',
  'delete_suspended',
]);

export async function handleSuspendedAction({
  base44,
  action,
  body,
  findTerminal,
  assertPOSEntitled,
  round2,
}: Ctx): Promise<any> {
  const { terminal_token, sale, sale_id } = body || {};
  if (!terminal_token)
    return Response.json({ error: 'Token required' }, { status: 400 });

  const terminal = await findTerminal(terminal_token);
  if (!terminal || !terminal.is_activated || !terminal.is_active)
    return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

  const entitled = await assertPOSEntitled(terminal);
  if (!entitled.ok) return entitled.response;

  const Suspended = base44.asServiceRole.entities.SuspendedSale;

  const shape = (row: any) => ({
    id: row.id,
    order_type: row.order_type || 'counter',
    table_id: row.table_id || '',
    table_number: row.table_number || '',
    customer_name: row.customer_name || 'Walk-in Customer',
    customer_phone: row.customer_phone || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    discount: row.discount || null,
    loyalty_customer: row.loyalty_customer || null,
    note: row.note || '',
    terminal_name: row.terminal_name || '',
    suspended_at: row.suspended_at || row.created_date || null,
  });

  if (action === 'suspend_sale') {
    const items = Array.isArray(sale?.items) ? sale.items : [];
    if (items.length === 0)
      return Response.json(
        { error: 'There is nothing on this order to suspend.' },
        { status: 400 },
      );

    const member = sale?.loyalty_customer || null;
    const created = await Suspended.create({
      vendor_id: terminal.vendor_id,
      terminal_id: terminal.id,
      terminal_name: terminal.terminal_name || '',
      order_type: sale?.order_type || 'counter',
      table_id: sale?.table_id || '',
      table_number: sale?.table_number || '',
      customer_name: sale?.customer_name || 'Walk-in Customer',
      customer_phone: sale?.customer_phone || '',
      items,
      subtotal: round2(Number(sale?.subtotal) || 0),
      discount: sale?.discount || null,
      loyalty_customer: member
        ? {
            phone: member.phone || '',
            name: member.name || '',
            member_code: member.member_code || '',
            tier: member.tier || '',
            available_points: Number(member.available_points) || 0,
            effective_rate: Number(member.effective_rate) || 0,
            minimum_order_amount: Number(member.minimum_order_amount) || 0,
          }
        : null,
      note: sale?.note || '',
      status: 'suspended',
      suspended_at: new Date().toISOString(),
    });

    const held = await Suspended.filter({
      vendor_id: terminal.vendor_id,
      status: 'suspended',
    });
    return Response.json({ success: true, id: created.id, count: held.length });
  }

  if (action === 'list_suspended') {
    const rows = await Suspended.filter(
      { vendor_id: terminal.vendor_id, status: 'suspended' },
      '-suspended_at',
    );
    return Response.json({ success: true, sales: rows.map(shape) });
  }

  if (!sale_id) return Response.json({ error: 'sale_id required' }, { status: 400 });

  if (action === 'resume_suspended') {
    // Claim the hold with ONE guarded write, so two tills tapping Resume on the
    // same order can never both ring it up.
    const claim: any = await Suspended.updateMany(
      { id: sale_id, vendor_id: terminal.vendor_id, status: 'suspended' },
      { $set: { status: 'resumed' } },
    );
    if (Number(claim?.updated) !== 1)
      return Response.json(
        { error: 'That suspended order is no longer available.' },
        { status: 409 },
      );

    const rows = await Suspended.filter({ id: sale_id });
    const row = rows[0];
    if (!row)
      return Response.json(
        { error: 'That suspended order is no longer available.' },
        { status: 409 },
      );
    await Suspended.delete(sale_id);
    return Response.json({ success: true, sale: shape(row) });
  }

  // delete_suspended — discard a held order outright.
  await Suspended.deleteMany({ id: sale_id, vendor_id: terminal.vendor_id });
  return Response.json({ success: true });
}