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
// Seating a party on a table is what the pointer (current_order_id) records:
// it is the seat marker the floor plan, the abandoned-scan sweep and the
// table's tap target all read. A NEW sale on a table takes the seat — it
// clears a settled-but-uncleared marker (bill_closed_at) so a reused table
// seats without a manual staff clear. Another party's UNPAID check is never
// flattened; a pointer left behind by a paid or finished order is taken over.

export const LIVE_ORDER_STATUSES = ['scheduled', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'];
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
    // Never flatten another party's bill: a pointer to an UNPAID check keeps
    // its seat. A pointer to a PAID (or finished) order is only the seat marker
    // the previous party left behind, so the new sale takes the seat — that is
    // what stops a paid-but-still-live sale from deadlocking the next party.
    if (table.current_order_id && table.current_order_id !== order_id) {
      const pointed = await base44.asServiceRole.entities.Order
        .get(table.current_order_id)
        .catch(() => null);
      if (!pointed) return;
      if (!isOrderDoneStatus(pointed.status) && pointed.payment_status === 'pending') return;
    }
    await base44.asServiceRole.entities.Table.update(table_id, {
      status: 'occupied',
      // The seat marker: without it a stale last_guest_ping would let the
      // 30-minute abandoned-scan sweep free a seated table.
      current_order_id: order_id,
      last_guest_ping: null,
      // A settled-but-uncleared marker from the previous party must not
      // deadlock the next seating.
      bill_closed_at: null,
    });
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