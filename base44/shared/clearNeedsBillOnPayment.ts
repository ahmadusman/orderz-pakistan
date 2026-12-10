// Best-effort post-payment table cleanup, shared by the POS checkout path
// (managePOSTerminal) and the online customer-payment path (vendorPayment:
// confirm_stripe / capture_paypal), so both surfaces settle the table
// identically.
//
// Two things clear when a table's check is paid:
// 1. The "needs_bill" flag. The table returns to 'occupied', not 'free':
//    guests may still be sitting at it after paying on their phone or at the
//    terminal — marking it free while seated would let staff seat another
//    party. Staff flip it to cleaning/free when the guests actually leave.
// 2. The open-check pointer (current_order_id), ONLY when the caller names
//    the order being paid. The pointer is what the POS floor-plan "check
//    open" marker reads; leaving it set after payment makes the table
//    advertise a check that no longer exists (and blocks guest auto-free
//    forever, since auto-free refuses to touch pointer-carrying tables).
//    Identity-guarded so a late/duplicate call can never release a NEWER
//    check opened on the same table.
// 3. The guest-session epoch. Paying the live check ends every outstanding QR
//    guest session for the table — the paid party must not resume ordering
//    from a stale browser tab.
//
// Never throws: a failure to update the table must not block or fail a payment.
export async function clearNeedsBillOnPayment(
  base44: any,
  vendor_id: string,
  table_id: string | null | undefined,
  order_id?: string | null
) {
  if (!table_id) return;
  try {
    const table = await base44.asServiceRole.entities.Table.get(table_id);
    if (!table || table.vendor_id !== vendor_id) return;

    const updates: any = {};
    if (order_id && table.current_order_id === order_id) {
      updates.current_order_id = null;
      updates.last_guest_ping = null;
      // Paying the live check invalidates every outstanding guest session for
      // this table: bump the epoch so tokens signed earlier are refused.
      updates.guest_session_epoch = (table.guest_session_epoch || 0) + 1;
      // Mark the paid-but-uncleared state: the bill is settled, but staff have
      // not reset the table yet. While the marker is set and the table is
      // still occupied, guest QR ordering and fresh POS sales on this table
      // are refused; any staff status change clears it.
      updates.bill_closed_at = new Date().toISOString();
    }
    if (table.status === 'needs_bill') {
      updates.status = 'occupied';
    }
    if (Object.keys(updates).length > 0) {
      await base44.asServiceRole.entities.Table.update(table_id, updates);
    }
  } catch { /* table cleanup is best-effort */ }
}