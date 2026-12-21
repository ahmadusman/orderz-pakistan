// Vendor-scoped lookups shared by every delivery-partner function.
//
// A partner function (managePandago, manageUberDelivery) must never act on
// another vendor's order or dispatch: these two helpers are the single gate
// that enforces it, so the rule lives in one place instead of being copied
// into each function.

export function round2(n: any): number {
  return Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;
}

// The order, only when it belongs to this vendor (admins may act on any).
export async function fetchVendorOrder(base44: any, user: any, orderId: string): Promise<any> {
  if (!orderId) return null;
  const rows = await base44.entities.Order.filter({ id: orderId }).catch(() => []);
  const order = rows && rows.length ? rows[0] : null;
  if (!order) return null;
  if (user?.role !== 'admin' && order.vendor_id !== user?.id) return null;
  return order;
}

// The dispatch, only when it belongs to this vendor (admins may act on any).
export async function fetchVendorDispatch(base44: any, user: any, dispatchId: string): Promise<any> {
  if (!dispatchId) return null;
  const rows = await base44.entities.DeliveryDispatch.filter({ id: dispatchId }).catch(() => []);
  const dispatch = rows && rows.length ? rows[0] : null;
  if (!dispatch) return null;
  if (user?.role !== 'admin' && dispatch.vendor_id !== user?.id) return null;
  return dispatch;
}