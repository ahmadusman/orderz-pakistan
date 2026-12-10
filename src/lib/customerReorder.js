// "Reorder" from the profile's order history. The cart is per-page React
// state, so the order's lines are stashed for this tab and the vendor's menu
// picks them up once on open — the same lines, re-priced server-side at
// placement because the stored order snapshots are only a starting point.
const KEY = 'of_pending_reorder';

/** Stash an order's lines for its vendor's menu. Returns false when nothing usable. */
export function stashReorder(order) {
  if (!order?.vendor_id || !Array.isArray(order.items)) return false;

  const lines = order.items
    .filter((it) => it?.menu_item_id)
    .map((it) => ({
      menu_item_id: it.menu_item_id,
      name: it.name,
      quantity: it.quantity || 1,
      price: Number(it.price) || 0,
      variation: it.variation || null,
      addons: Array.isArray(it.addons) ? it.addons.filter(Boolean) : [],
      customizations: (it.customizations || []).map((c) => ({
        group: c.group || '',
        option: c.option || '',
        price_adjustment: Number(c.price_adjustment) || 0,
      })),
    }));

  if (!lines.length) return false;

  try {
    sessionStorage.setItem(KEY, JSON.stringify({
      vendor_id: order.vendor_id,
      order_number: order.order_number || null,
      lines,
    }));
    return true;
  } catch {
    return false;
  }
}

/** Read + clear the stash when it belongs to this vendor (one-shot). */
export function takePendingReorder(vendorId) {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !vendorId || parsed.vendor_id !== vendorId) return null;
    sessionStorage.removeItem(KEY);
    return parsed;
  } catch {
    return null;
  }
}

/** Stashed lines → cart lines (the menu cart's own shape). */
export function toCartLines(lines) {
  return (Array.isArray(lines) ? lines : []).map((l) => {
    const quantity = l.quantity || 1;
    const price = Number(l.price) || 0;
    const customizations = (l.customizations || []).map((c) => ({
      group: c.group || '',
      name: c.option || '',
      price_adjustment: Number(c.price_adjustment) || 0,
    }));
    return {
      id: `${l.menu_item_id}-${l.variation || ''}-${customizations.map((c) => c.name).join(',')}`,
      item_id: l.menu_item_id,
      name: l.name,
      base_price: price,
      quantity,
      total: price * quantity,
      variation: l.variation || null,
      addons: (l.addons || []).map((name) => ({ name })),
      customizations,
    };
  });
}