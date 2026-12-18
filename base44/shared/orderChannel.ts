// ORDER CHANNEL — ONE canonical field, ONE derivation.
//
// Order.source is CANONICAL: where the order came from (web_menu, mobile_app,
// whatsapp, qr_table, qr_general, kiosk, table_ordering, pos, phone,
// aggregator, unknown).
// Order.order_source is a DERIVED MIRROR: the coarse legacy enum
// (online | counter | kiosk | table), kept only for the surfaces that already
// read it — token prefixes and the OrderCounter keys. It is written from
// legacySourceFor(source) and from nothing else; a client-supplied
// order_source is never copied onto the record.
//
// Why: the two fields drifted. A till sale carried order_source 'counter' and
// no source at all, a table check carried 'table' with two different
// structured values, and every reader that bucketed by the mirror filed
// WhatsApp and aggregator orders as plain "online".
//
// Readers therefore ask channelOf(order), which falls back to the legacy
// derivation for a row that predates the backfill (source missing or
// 'unknown') — the same attribution the migration itself applies.
//
// Mirrored at src/lib/orderChannel.js for the browser;
// tests/orderChannelParity.test.js fails if the two copies ever disagree, or
// if a bucketing surface reads the mirror again.

export type Channel =
  | "mobile_app" | "web_menu" | "whatsapp" | "qr_table" | "qr_general"
  | "kiosk" | "table_ordering" | "pos" | "phone" | "aggregator" | "unknown";

export const CHANNEL_VALUES: Channel[] = [
  "mobile_app", "web_menu", "whatsapp", "qr_table", "qr_general",
  "kiosk", "table_ordering", "pos", "phone", "aggregator", "unknown",
];

export type LegacySource = "online" | "counter" | "kiosk" | "table";

// The canonical channel → legacy mirror map. Every channel resolves to exactly
// one legacy value; anything unrecognised reads as 'online', the legacy
// default, so the mirror is never left empty or invalid.
export function legacySourceFor(source?: string | null): LegacySource {
  switch (String(source || "").trim().toLowerCase()) {
    case "kiosk": return "kiosk";
    case "pos": return "counter";
    case "table_ordering":
    case "qr_table":
    case "qr_general": return "table";
    default: return "online";
  }
}

// The unambiguous inverse of the historical attribution: only the legacy
// values that name one channel can be expanded, 'online' cannot be split.
function fromLegacy(orderSource?: string | null): Channel {
  switch (String(orderSource || "").trim().toLowerCase()) {
    case "counter": return "pos";
    case "kiosk": return "kiosk";
    case "table": return "table_ordering";
    default: return "unknown";
  }
}

// An order's channel, read from the CANONICAL field. Only a row that predates
// order_type's sibling backfill (source missing or 'unknown') falls back to the
// legacy mirror — never the other way round.
export function channelOf(order?: any): Channel {
  const src = String(order?.source || "").trim().toLowerCase();
  if (src && src !== "unknown") return src as Channel;
  return fromLegacy(order?.order_source);
}

// Short label for the token board and the kitchen chips.
export const CHANNEL_SHORT_LABELS: Record<string, string> = {
  mobile_app: "App",
  web_menu: "Web",
  whatsapp: "WhatsApp",
  qr_table: "Table",
  qr_general: "QR",
  kiosk: "Kiosk",
  table_ordering: "Table",
  pos: "Counter",
  phone: "Phone",
  aggregator: "Platform",
  unknown: "Order",
};

export function channelShortLabel(order?: any): string {
  return CHANNEL_SHORT_LABELS[channelOf(order)] || CHANNEL_SHORT_LABELS.unknown;
}

// True when the sale was rung up at a till (never a customer channel).
export function isCounterChannel(order?: any): boolean {
  return channelOf(order) === "pos";
}