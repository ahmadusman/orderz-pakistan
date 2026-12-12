// Guest-session helpers shared by the managePOSTerminal actions — extracted
// from entry.ts to keep that file within the platform size limit. base44 is
// passed in explicitly; the logic is identical to the code it replaced.

import {
  classifyGuestSession,
  parseGuestSession,
  isAbandonedGuestTable,
} from '../../shared/tablesideAuth.ts';

// Resolves a guest session token into its table + vendor. The token is
// HMAC-signed with the table's own qr_token_hash, so verification needs
// only the table record. Returns { error, response } or the context.
export async function resolveGuestContext(base44: any, session_token: string, tableId: string) {
  if (!session_token || !tableId)
    return { error: true, response: Response.json({ error: 'Missing session' }, { status: 400 }) };
  const table = await base44.asServiceRole.entities.Table.get(tableId);
  if (!table || !table.is_active || !table.qr_token_hash)
    return {
      error: true,
      response: Response.json(
        { error: 'Ordering from this table is not available — please order with your server.' },
        { status: 404 }
      ),
    };
  // Distinct reasons so a failed scan is debuggable: an expired TTL is a normal
  // re-scan, a stale epoch means the party's bill was settled or staff freed the
  // table, a rotated hash means the QR was reissued, and a wrong table means the
  // guest scanned another table's code. `reason` is a stable code for support.
  const parsed = parseGuestSession(session_token);
  if (!parsed)
    return {
      error: true,
      response: Response.json(
        {
          error: 'This link is not a valid table session. Please scan the table QR code again.',
          reason: 'malformed_token',
        },
        { status: 401 }
      ),
    };
  if (parsed.table_id !== table.id)
    return {
      error: true,
      response: Response.json(
        {
          error: "This session belongs to a different table. Please scan this table's QR code.",
          reason: 'wrong_table',
        },
        { status: 401 }
      ),
    };

  const cls = await classifyGuestSession(session_token, table);
  if (cls.status === 'expired')
    return {
      error: true,
      response: Response.json(
        {
          error: 'Your session has expired. Please scan the table QR code again.',
          reason: 'expired',
        },
        { status: 401 }
      ),
    };
  if (cls.status === 'stale')
    return {
      error: true,
      response: Response.json(
        {
          error: "This table's session has ended — please scan the table QR code again.",
          reason: 'stale_session',
        },
        { status: 401 }
      ),
    };
  if (cls.status !== 'valid')
    return {
      error: true,
      response: Response.json(
        {
          error: "This table's QR code has been reissued. Please scan the new QR code.",
          reason: 'invalid_signature',
        },
        { status: 401 }
      ),
    };
  return { error: false, table, vendorId: table.vendor_id, session: (cls as any).session };
}

export async function findOpenCheck(base44: any, vendorId: string, tableId: string) {
  const open = await base44.asServiceRole.entities.Order.filter(
    {
      vendor_id: vendorId,
      table_id: tableId,
      order_type: 'dine_in',
      payment_status: 'pending',
      status: { $in: ['pending', 'confirmed', 'preparing', 'ready'] },
    },
    '-created_date',
    1
  );
  return open.length > 0 ? open[0] : null;
}

// Lazily free scanned-but-abandoned tables: 30 minutes with no guest
// activity and no open check returns the table to the pool. A table with
// a check (current_order_id) is a real party — staff-only to clear.
export async function freeAbandonedGuestTables(base44: any, tables: any[]) {
  // Only truly abandoned scans: a table carrying an open-check pointer is a
  // seated party and is never auto-freed, whatever its last ping says.
  const stale = tables.filter((t: any) => !t.current_order_id && isAbandonedGuestTable(t));
  if (stale.length === 0) return tables;
  await Promise.all(
    stale.map((t: any) =>
      // Auto-freeing ends every outstanding guest session for the table,
      // same as every staff path that frees it (epoch bump = token kill).
      base44.asServiceRole.entities.Table.update(t.id, {
        status: 'available',
        last_guest_ping: null,
        guest_session_epoch: (t.guest_session_epoch || 0) + 1,
      })
    )
  );
  const staleIds = new Set(stale.map((t: any) => t.id));
  return tables.map((t: any) =>
    staleIds.has(t.id) ? { ...t, status: 'available', last_guest_ping: null } : t
  );
}

// Public-safe check projection for the guest surface: items, totals and
// status only — no staff ids, no terminal ids, no contact data.
export function guestCheckView(order: any) {
  if (!order) return null;
  return {
    id: order.id,
    order_number: order.order_number,
    status: order.status,
    awaiting_confirmation: !!order.awaiting_confirmation,
    payment_status: order.payment_status,
    table_number: order.table_number,
    items: (order.items || []).map((l: any) => ({
      line_id: l.line_id,
      name: l.name,
      quantity: l.quantity,
      variation: l.variation || '',
      addons: l.addons || [],
      customizations: l.customizations || [],
      subtotal: l.subtotal,
      created_by: l.created_by || null,
      session_id: l.session_id || null,
      fired_at: l.fired_at || null,
      item_status: l.item_status || 'pending',
    })),
    voided_lines: (order.voided_lines || []).map((v: any) => ({
      line_id: v.line_id,
      reason: v.reason || '',
      voided_at: v.voided_at,
    })),
    subtotal: order.subtotal,
    tax_amount: order.tax_amount,
    total_amount: order.total_amount,
    notes: order.notes || '',
    created_date: order.created_date,
  };
}