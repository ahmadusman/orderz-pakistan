// Frontend copy of the automatic order-status message defaults in
// base44/shared/whatsappOutbox.ts — the settings panel previews the same text
// the server renders, so keep the two in step (the server stays the authority).

export const NOTIFY_STATUSES = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];

export const STATUS_LABELS = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  ready: 'Ready',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

export const DEFAULT_STATUS_TEMPLATES = {
  confirmed: 'Hi {customer_name}, your order {order_number} is confirmed ✅',
  preparing: 'Order {order_number} is being prepared 👨‍🍳',
  ready: 'Order {order_number} is ready ✅',
  out_for_delivery: 'Order {order_number} is on the way 🛵',
  delivered: 'Order {order_number} delivered. Thank you! 🙏',
};

// The statuses this vendor wants announced — blank config means the defaults.
export function notifyList(notify) {
  const list = Array.isArray(notify) && notify.length ? notify : NOTIFY_STATUSES;
  return list.map((status) => (status === 'accepted' ? 'confirmed' : status));
}