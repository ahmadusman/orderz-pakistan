// VOID A FIRED LINE ON A TABLE CHECK
//
// Extracted from managePOSTerminal's entry so that file stays readable. The
// behaviour is unchanged: staff (waiter terminal + PIN) or a table-QR guest
// session may pull a line, the line stays on the check for the kitchen, and the
// totals are decremented atomically.

import { taxAmountFor } from '../../shared/taxCalc.ts';

export async function handleVoidCheckLine({
  base44,
  body,
  getFreshOrder,
  resolveGuestContext,
  findWaiterTerminal,
  assertWaiterEntitled,
  findStaffByPin,
  getVendor,
  round2,
}: {
  base44: any;
  body: any;
  getFreshOrder: (id: string) => Promise<any>;
  resolveGuestContext: (base44: any, sessionToken: string, tableId: string) => Promise<any>;
  findWaiterTerminal: (token: string) => Promise<any>;
  assertWaiterEntitled: (terminal: any) => Promise<any>;
  findStaffByPin: (vendorId: string, pin: string) => Promise<any>;
  getVendor: (vendorId: string) => Promise<any>;
  round2: (n: number) => number;
}) {
  const { terminal_token, staff_pin, order_id, line_id, reason, session_token } = body;
  if (!order_id || !line_id)
    return Response.json({ error: 'Missing required fields' }, { status: 400 });

  // ── Auth: staff (waiter terminal + PIN) or table-QR guest session ──
  const isGuest = !!session_token;
  let vendorId: string;
  let vendor: any = null;
  let staff: any = null;
  let terminal: any = null;
  let guestSession: any = null;
  if (isGuest) {
    const orderPre = await getFreshOrder(order_id);
    if (!orderPre || !orderPre.table_id)
      return Response.json({ error: 'Check not found' }, { status: 404 });
    const ctx = await resolveGuestContext(base44, session_token, orderPre.table_id);
    if (ctx.error) return ctx.response;
    vendorId = ctx.vendorId;
    guestSession = ctx.session;
    if (guestSession.check_id && guestSession.check_id !== order_id)
      return Response.json({ error: 'This check is no longer open' }, { status: 409 });
    vendor = await getVendor(vendorId);
  } else {
    if (!terminal_token || !staff_pin)
      return Response.json({ error: 'Missing required fields' }, { status: 400 });

    terminal = await findWaiterTerminal(terminal_token);
    if (!terminal)
      return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });
    const entitledVoid = await assertWaiterEntitled(terminal);
    if (!entitledVoid.ok) return entitledVoid.response;
    staff = await findStaffByPin(terminal.vendor_id, staff_pin);
    if (!staff)
      return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });
    vendorId = terminal.vendor_id;
    vendor = entitledVoid.vendor;
  }

  const order = await getFreshOrder(order_id);
  if (!order || order.vendor_id !== vendorId)
    return Response.json({ error: 'Check not found for this store' }, { status: 404 });
  if (order.payment_status !== 'pending' || order.status === 'cancelled')
    return Response.json({ error: 'This check is no longer open' }, { status: 409 });

  const line = (order.items || []).find((l: any) => l.line_id === line_id);
  if (!line) return Response.json({ error: 'Line not found on this check' }, { status: 404 });
  if ((order.voided_lines || []).some((v: any) => v.line_id === line_id))
    return Response.json({ error: 'This line is already voided' }, { status: 409 });

  // Guest ownership rule: a guest session may only remove its OWN lines, and
  // only lines not yet sent to the kitchen. Checks fire every append
  // immediately, so a sent round is staff-only — the guest is told to ask
  // their server.
  if (isGuest) {
    if (line.session_id !== guestSession.session_id)
      return Response.json({ error: 'You can only change items you ordered' }, { status: 403 });
    if (line.fired_at)
      return Response.json(
        { error: 'Items already sent to the kitchen can only be removed by your server' },
        { status: 409 }
      );
  }

  const taxRate = vendor?.vendor_tax?.percentage || 0;
  // VOID MIRROR: must equal the tax the line was charged at append time (undiscounted — table checks cannot carry a coupon); if that ever changes, wire the prorated discount into BOTH this void and the appends.
  const lineSubtotal = round2(Number(line.subtotal) || 0);
  const lineTax = taxAmountFor(lineSubtotal, 0, taxRate);

  // Atomic void: the line stays on the check (the kitchen must see what was
  // pulled), the void record is appended, totals are decremented.
  await base44.asServiceRole.entities.Order.updateMany(
    { id: order_id },
    {
      $push: {
        voided_lines: {
          line_id,
          reason: reason || '',
          voided_by_id: staff ? staff.id : null,
          voided_by_name: staff ? staff.name : 'Guest (Table QR)',
          voided_at: new Date().toISOString(),
        },
      },
      $inc: {
        subtotal: -lineSubtotal,
        tax_amount: -lineTax,
        total_amount: -round2(lineSubtotal + lineTax),
      },
    }
  );

  if (staff) {
    try {
      await base44.asServiceRole.entities.StaffActivityLog.create({
        vendor_id: vendorId,
        staff_id: staff.id,
        staff_name: staff.name,
        action_type: 'order_modified',
        action_description: `Voided "${line.name}" from check ${order.order_number} (Table ${order.table_number})${reason ? ` — ${reason}` : ''}`,
        related_entity_type: 'Order',
        related_entity_id: order_id,
        metadata: {
          order_number: order.order_number,
          amount: -lineSubtotal,
          terminal_id: terminal.id,
          terminal_name: terminal.terminal_name || '',
        },
      });
    } catch {
      /* audit trail best-effort */
    }
  }

  return Response.json({ success: true, order: await getFreshOrder(order_id) });
}