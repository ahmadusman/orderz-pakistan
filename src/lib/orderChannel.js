// ORDER CHANNEL — browser mirror of base44/shared/orderChannel.ts.
//
// Order.source is CANONICAL; Order.order_source is a DERIVED MIRROR written
// only from legacySourceFor(source). Every frontend surface that labels,
// buckets or filters an order by channel calls channelOf(order) /
// channelShortLabel(order) — never the mirror.
//
// The two copies are drift-guarded by tests/orderChannelParity.test.js: change
// one, change the other.

export const CHANNEL_VALUES = [
  'mobile_app', 'web_menu', 'whatsapp', 'qr_table', 'qr_general',
  'kiosk', 'table_ordering', 'pos', 'phone', 'aggregator', 'unknown',
];

export function legacySourceFor(source) {
  switch (String(source || '').trim().toLowerCase()) {
    case 'kiosk': return 'kiosk';
    case 'pos': return 'counter';
    case 'table_ordering':
    case 'qr_table':
    case 'qr_general': return 'table';
    default: return 'online';
  }
}

function fromLegacy(orderSource) {
  switch (String(orderSource || '').trim().toLowerCase()) {
    case 'counter': return 'pos';
    case 'kiosk': return 'kiosk';
    case 'table': return 'table_ordering';
    default: return 'unknown';
  }
}

export function channelOf(order) {
  const src = String(order?.source || '').trim().toLowerCase();
  if (src && src !== 'unknown') return src;
  return fromLegacy(order?.order_source);
}

export const CHANNEL_SHORT_LABELS = {
  mobile_app: 'App',
  web_menu: 'Web',
  whatsapp: 'WhatsApp',
  qr_table: 'Table',
  qr_general: 'QR',
  kiosk: 'Kiosk',
  table_ordering: 'Table',
  pos: 'Counter',
  phone: 'Phone',
  aggregator: 'Platform',
  unknown: 'Order',
};

export function channelShortLabel(order) {
  return CHANNEL_SHORT_LABELS[channelOf(order)] || CHANNEL_SHORT_LABELS.unknown;
}

export function isCounterChannel(order) {
  return channelOf(order) === 'pos';
}