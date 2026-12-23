// Shared order filters for the consolidated Orders screen. ONE filter row
// scopes BOTH views (List + Delivery board): the page runs every order
// through applyOpsFilters and hands the SAME filtered array to each view, so
// the two layouts can never drift apart. tests/opsConsole.test.js enforces
// the filter behaviour and that both views consume the same filtered set.
//
// AWAITING PAYMENT: an order awaiting an ONLINE gateway payment (historical
// Stripe / PayPal orders only) is never on the active board — not on "All", not on any tab. It has
// its own tab, where the vendor can inspect (and cancel) it. Cash / COD
// orders are unpaid but REAL and always visible.

import { orderFulfilment } from './fulfilment';
import { isOutstandingUdhaar } from './paymentBadge';

export const OPS_STATUS_TABS = [
  { value: 'today', label: 'Today' },
  { value: 'new', label: 'New', statuses: ['scheduled', 'pending', 'confirmed'] },
  { value: 'preparing', label: 'Preparing', statuses: ['preparing'] },
  { value: 'ready', label: 'Ready', statuses: ['ready'] },
  { value: 'out_for_delivery', label: 'Out for delivery', statuses: ['out_for_delivery'] },
  { value: 'completed', label: 'Completed', statuses: ['delivered'] },
  { value: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
  { value: 'awaiting_payment', label: 'Awaiting payment', statuses: ['awaiting_payment'] },
  { value: 'all', label: 'All' },
];

export const AWAITING_PAYMENT_TAB = 'awaiting_payment';

export const OPS_CHANNELS = [
  { value: 'all', label: 'All channels' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'pickup', label: 'Pickup' },
  { value: 'dine_in', label: 'Dine-in' },
  { value: 'walk_in', label: 'Walk-in' },
];

// Coarse fulfilment channel of an order. Counter and kiosk sales are
// labelled "Walk-in" everywhere (the reporting convention).
//
// Read from the CANONICAL order_type: the derived mirror never carried
// 'counter'/'kiosk', so reading it first filed every walk-in sale as a pickup.
export function channelOf(order) {
  const canonical = order?.order_type;
  if (!canonical) return 'unknown';
  if (canonical === 'counter' || canonical === 'kiosk') return 'walk_in';
  return orderFulfilment(order);
}

export function channelMatches(order, channel) {
  if (!channel || channel === 'all') return true;
  return channelOf(order) === channel;
}

export function searchMatches(order, search) {
  const q = (search || '').trim().toLowerCase();
  if (!q) return true;
  return [order?.order_number, order?.customer_name, order?.customer_phone]
    .some((v) => (v || '').toLowerCase().includes(q));
}

function localDateString(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function dateInRange(order, from, to) {
  const d = localDateString(order?.created_date);
  if (!d) return false;
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function todayLocalDate() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function isToday(order) {
  return localDateString(order?.created_date) === todayLocalDate();
}

export function statusTabMatches(order, tab) {
  if (!tab || tab === 'all') return true;
  if (tab === 'today') {
    // Today = created today (device-local date), excluding gateway-pending orders.
    return isToday(order) && order?.status !== AWAITING_PAYMENT_TAB;
  }
  const t = OPS_STATUS_TABS.find((x) => x.value === tab);
  if (!t || !t.statuses) return true;
  return t.statuses.includes(order?.status);
}

// Non-status scoping (channel + search + date range + the "Unpaid / Udhaar"
// toggle). Status tab counts are computed against this set so the counts
// reflect the other active filters.
//
// unpaidUdhaar narrows the set to orders carrying money still owed on udhaar.
// It is OFF by default — the screen always opens showing every order, whatever
// its payment state. Payment state NEVER removes an order from a list; this is
// a filter staff switch on, not a gate.
export function scopeOrders(
  orders,
  { channel = 'all', search = '', dateFrom = '', dateTo = '', unpaidUdhaar = false } = {}
) {
  return (orders || []).filter(
    (o) =>
      channelMatches(o, channel) &&
      searchMatches(o, search) &&
      dateInRange(o, dateFrom, dateTo) &&
      (!unpaidUdhaar || isOutstandingUdhaar(o))
  );
}

// The single filter both views are built from. Orders awaiting an online
// gateway payment are removed from every tab except their own.
export function applyOpsFilters(orders, filters = {}) {
  const scoped = scopeOrders(orders, filters);
  const tab = filters.statusTab || 'all';
  const pool = tab === AWAITING_PAYMENT_TAB
    ? scoped.filter((o) => o.status === AWAITING_PAYMENT_TAB)
    : scoped.filter((o) => o.status !== AWAITING_PAYMENT_TAB);
  return tab === 'all' ? pool : pool.filter((o) => statusTabMatches(o, tab));
}

export function opsStatusCounts(scopedOrders) {
  const counts = { all: (scopedOrders || []).filter((o) => o.status !== AWAITING_PAYMENT_TAB).length };
  counts.today = (scopedOrders || []).filter((o) => o.status !== AWAITING_PAYMENT_TAB && isToday(o)).length;
  for (const t of OPS_STATUS_TABS) {
    if (t.value === 'all' || t.value === 'today') continue;
    counts[t.value] = (scopedOrders || []).filter((o) => (t.statuses || []).includes(o.status)).length;
  }
  return counts;
}

// Per-vendor persistence of the List / Delivery board view choice.
const VIEW_KEY = (vendorId) => `ops_view_${vendorId || 'default'}`;
export function loadOpsView(vendorId) {
  try { return localStorage.getItem(VIEW_KEY(vendorId)) || 'list'; } catch { return 'list'; }
}
export function saveOpsView(vendorId, view) {
  try { localStorage.setItem(VIEW_KEY(vendorId), view === 'board' ? 'board' : 'list'); } catch { /* private mode */ }
}