// TABLE OCCUPANCY FOR DINE-IN SALES
//
// A dine-in sale rung up against a table SEATS that party: the floor plan must
// show the table occupied for as long as the order is live, so nobody seats the
// next party on top of them. When the order is completed (delivered or
// cancelled) the table is freed again.
//
// Both ends live here so every surface behaves identically: the POS till
// (managePOSTerminal) and the vendor status changes (updateOrderStatus).
//
// Nothing here touches an OPEN CHECK: the pointer (current_order_id), the
// "needs bill" flag and the paid-but-uncleared marker (bill_closed_at) are
// staff-managed and a sale never overwrites them.

const LIVE_ORDER_STATUSES = ['scheduled', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'];
const DONE_ORDER_STATUSES = ['delivered', 'cancelled'];

export const isOrderDoneStatus = (status: string) => DONE_ORDER_STATUSES.includes(String(status || ''));

// Mark the table occupied for a sale that was just rung up on it.
// Never throws: seating is bookkeeping, the money has already moved.
export async function occupyTableForOrder(
  base44: any,
  vendor_id: string,
  table_id: string | null | undefined,
  order_id: string
) {
  if (!table_id) return;
  try {
    const table = await base44.asServiceRole.entities.Table.get(table_id).catch(() => null);
    if (!table || table.vendor_id !== vendor_id) return;
    // A table carrying an open check, a bill request or a just-settled bill is
    // in a staff-managed state — a fresh sale must not flatten it.
    if (table.current_order_id || table.bill_closed_at) return;
    if (table.status === 'occupied' || table.status === 'needs_bill') return;
    await base44.asServiceRole.entities.Table.update(table_id, { status: 'occupied' });
  } catch { /* best-effort */ }
}

// Free the table when its order is completed. Refuses while another party is
// still on the table: an open check pointer, or any other live order.
export async function releaseTableWhenOrderDone(
  base44: any,
  vendor_id: string,
  table_id: string | null | undefined,
  order_id: string
) {
  if (!table_id) return;
  try {
    const table = await base44.asServiceRole.entities.Table.get(table_id).catch(() => null);
    if (!table || table.vendor_id !== vendor_id) return;
    if (table.current_order_id && table.current_order_id !== order_id) return;

    const others = await base44.asServiceRole.entities.Order
      .filter(
        { vendor_id, table_id, status: { $in: LIVE_ORDER_STATUSES } },
        '-created_date',
        50
      )
      .catch(() => []);
    if ((others || []).some((o: any) => o.id !== order_id)) return;

    await base44.asServiceRole.entities.Table.update(table_id, {
      status: 'available',
      current_order_id: null,
      last_guest_ping: null,
      bill_closed_at: null,
      // Freeing the table ends every outstanding QR guest session for it.
      guest_session_epoch: (table.guest_session_epoch || 0) + 1,
    });
  } catch { /* best-effort */ }
}