// Shared configuration for the Order Management status board.
// The board reuses the existing order state machine — every action maps to the
// same Order.update({ status }) call the old list buttons used. No new states.

import {
  Globe, Smartphone, MessageCircle, QrCode, MonitorSmartphone,
  Receipt, Phone, Users,
} from 'lucide-react';
import { isDeliveryFulfilment } from '@/lib/fulfilment';

export const BOARD_COLUMNS = [
  {
    id: 'new',
    title: 'New',
    short: 'New',
    statuses: ['scheduled', 'pending', 'confirmed'],
    accentBg: 'bg-blue-600',
    accentSoft: 'bg-blue-50',
    accentBorder: 'border-blue-200',
    empty: 'Nothing waiting',
  },
  {
    id: 'preparing',
    title: 'Preparing',
    short: 'Prep',
    statuses: ['preparing'],
    accentBg: 'bg-purple-600',
    accentSoft: 'bg-purple-50',
    accentBorder: 'border-purple-200',
    empty: 'Kitchen is clear',
  },
  {
    id: 'ready',
    title: 'Ready',
    short: 'Ready',
    statuses: ['ready'],
    accentBg: 'bg-green-600',
    accentSoft: 'bg-green-50',
    accentBorder: 'border-green-200',
    empty: 'Nothing ready',
  },
  {
    id: 'out',
    title: 'Out / Completed',
    short: 'Out',
    statuses: ['out_for_delivery', 'delivered'],
    accentBg: 'bg-indigo-600',
    accentSoft: 'bg-indigo-50',
    accentBorder: 'border-indigo-200',
    empty: 'All delivered',
  },
];

export const BOARD_STATUSES = BOARD_COLUMNS.flatMap((c) => c.statuses);

// All order statuses with their badge colours — shared by every surface that
// renders a status chip outside the four board columns (e.g. past orders).
export const ORDER_STATUSES = [
  { value: 'scheduled', label: 'Scheduled', color: 'bg-cyan-500' },
  { value: 'awaiting_payment', label: 'Awaiting Payment', color: 'bg-orange-500' },
  { value: 'pending', label: 'Pending', color: 'bg-yellow-500' },
  { value: 'confirmed', label: 'Confirmed', color: 'bg-blue-500' },
  { value: 'preparing', label: 'Preparing', color: 'bg-purple-500' },
  { value: 'ready', label: 'Ready', color: 'bg-green-500' },
  { value: 'out_for_delivery', label: 'Out for Delivery', color: 'bg-indigo-500' },
  { value: 'delivered', label: 'Delivered', color: 'bg-green-600' },
  { value: 'cancelled', label: 'Cancelled', color: 'bg-red-500' },
];

export function columnForStatus(status) {
  return BOARD_COLUMNS.find((c) => c.statuses.includes(status)) || null;
}

// The one primary action per status — identical transitions to the old list.
export function primaryAction(order) {
  switch (order.status) {
    case 'scheduled': return { label: 'Start Order', next: 'pending' };
    case 'pending': return { label: 'Accept', next: 'confirmed' };
    case 'confirmed': return { label: 'Start Preparing', next: 'preparing' };
    case 'preparing': return { label: 'Mark Ready', next: 'ready' };
    case 'ready':
      return isDeliveryFulfilment(order)
        ? { label: 'Out for Delivery', next: 'out_for_delivery' }
        : { label: 'Mark Collected', next: 'delivered' };
    case 'out_for_delivery': return { label: 'Mark Delivered', next: 'delivered' };
    default: return null;
  }
}

// Secondary Reject/Cancel is allowed while an order is still in flight.
export function canCancel(order) {
  return !['delivered', 'cancelled'].includes(order.status);
}

// Status applied when a card is dragged into another column. Same update call
// the buttons make — but only one step at a time, never backwards, and never
// past delivered (terminal). Same-column drops are reorders, not transitions.
export function dropTargetStatus(order, columnId) {
  if (order.status === 'delivered') return null;
  const from = columnForStatus(order.status);
  const to = BOARD_COLUMNS.find((c) => c.id === columnId);
  if (!from || !to) return null;
  const fromIdx = BOARD_COLUMNS.indexOf(from);
  const toIdx = BOARD_COLUMNS.indexOf(to);
  if (toIdx !== fromIdx + 1) return null;

  switch (columnId) {
    case 'new': return 'pending';
    case 'preparing': return 'preparing';
    case 'ready': return 'ready';
    case 'out': return isDeliveryFulfilment(order) ? 'out_for_delivery' : 'delivered';
    default: return null;
  }
}

// Order source → small icon + text label. The structured `source` wins; the
// legacy coarse `order_source` is the fallback. Never a third-party logo —
// aggregator orders get a generic "Platform" label.
const SOURCE_META = {
  web_menu: { label: 'Web', icon: Globe },
  online: { label: 'Web', icon: Globe },
  mobile_app: { label: 'App', icon: Smartphone },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle },
  qr_table: { label: 'QR Table', icon: QrCode },
  qr_general: { label: 'QR', icon: QrCode },
  kiosk: { label: 'Kiosk', icon: MonitorSmartphone },
  pos: { label: 'POS', icon: Receipt },
  counter: { label: 'POS', icon: Receipt },
  table_ordering: { label: 'Table', icon: Users },
  table: { label: 'Table', icon: Users },
  phone: { label: 'Phone', icon: Phone },
  aggregator: { label: 'Platform', icon: Globe },
  unknown: { label: 'Order', icon: Globe },
};

export function orderSourceMeta(order) {
  return SOURCE_META[order?.source] || SOURCE_META[order?.order_source] || SOURCE_META.unknown;
}

// Elapsed-time escalation — same thresholds as the Live Orders strip.
export const WARN_MIN = 10;
export const DANGER_MIN = 20;

export function elapsedMinutes(order, now = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(order.created_date).getTime()) / 60000));
}

export function elapsedLabel(mins) {
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

export function elapsedTone(mins) {
  if (mins >= DANGER_MIN) return 'text-red-600';
  if (mins >= WARN_MIN) return 'text-amber-600';
  return 'text-gray-500';
}

// A freshly created order is highlighted briefly when it lands in the NEW column.
export const NEW_HIGHLIGHT_MS = 60 * 1000;

export function isNewArrival(order, now = Date.now()) {
  return now - new Date(order.created_date).getTime() < NEW_HIGHLIGHT_MS;
}