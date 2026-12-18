// Customer-facing order-status message copy — the SINGLE source of truth.
// sendOrderStatusUpdate (the FCM push workflow) sends STATUS_MESSAGES to the
// customer's device; the WhatsApp status-update prompt derives its default
// templates from the SAME copy so the push and WhatsApp channels can never
// drift apart. Vendor overrides live in WhatsAppStatusConfig.templates and
// simply replace the defaults — there is no second set of strings anywhere.
// Frontend twin for the bundle: src/lib/statusMessages.js (re-export).

export const STATUS_MESSAGES = {
  confirmed: { title: '✅ Order Confirmed!', body: 'Your order has been confirmed and will be prepared soon.' },
  preparing: { title: '👨‍🍳 Being Prepared', body: 'Your delicious food is being prepared right now!' },
  ready: { title: '✅ Order Ready!', body: 'Your order is ready! It will be delivered/available for pickup shortly.' },
  out_for_delivery: { title: '🛵 Out for Delivery!', body: 'Your order is on its way to you!' },
  delivered: { title: '🎉 Delivered!', body: 'Your order has been delivered. Enjoy your meal!' },
  cancelled: { title: '❌ Order Cancelled', body: 'Your order has been cancelled. Contact us if you have questions.' },
};

// The statuses that carry a customer WhatsApp prompt. 'scheduled'/'pending'
// are deliberately absent — the vendor confirms INTO 'confirmed', which is
// the first customer-facing update.
export const WHATSAPP_STATUSES = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'];

// Default WhatsApp template for a status — SAME copy as the push notification
// (STATUS_MESSAGES), woven with the placeholders vendors can rewrite:
// {{customer_name}} {{order_number}} {{restaurant_name}} {{total}} {{tracking_url}}
export function defaultWhatsAppTemplate(status) {
  const m = STATUS_MESSAGES[status];
  if (!m) return null;
  let t = `Hi {{customer_name}} 👋\n\n${m.title}\n${m.body}`;
  if (status === 'out_for_delivery') t += `\n\nTrack your delivery: {{tracking_url}}`;
  t += `\n\nOrder #{{order_number}} · {{restaurant_name}}\nTotal: {{total}}`;
  return t;
}

// Substitutes {{key}} placeholders. Known keys are replaced; unknown keys are
// left literal so a typo'd placeholder is visible instead of silently blank.
export function fillTemplate(template, vars) {
  return String(template ?? '').replace(/\{\{(\w+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars || {}, key) ? String(vars[key]) : match);
}

// Drops lines that still carry an unfilled placeholder (e.g. a tracking link
// that doesn't exist for this order) instead of sending the customer a
// literal {{tracking_url}}.
export function dropUnfilledLines(text) {
  return String(text ?? '')
    .split('\n')
    .filter((line) => !/\{\{\w+\}\}/.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// True when a stored per-status template says exactly what the shared default
// already says (or says nothing). Such a value is NOT an override: the settings
// panel refuses to persist it and the migration clears it, so a vendor's
// record never freezes today's default copy as their own.
export function isDefaultTemplate(status, value) {
  const stored = String(value ?? '').trim();
  if (!stored) return true;
  const dflt = defaultWhatsAppTemplate(status);
  return !!dflt && stored === dflt.trim();
}

// Placeholder values shared by every channel (WhatsApp click-to-chat, push,
// settings preview) so the same order always reads the same.
export function statusMessageVars({ order, vendor, trackingUrl }) {
  const currency = vendor?.vendor_currency || 'PKR';
  const vars = {
    customer_name: order?.customer_name || 'there',
    order_number: order?.order_number || '',
    restaurant_name: vendor?.vendor_store_name || 'your favourite restaurant',
    total: `${currency} ${Number(order?.total_amount || 0).toFixed(2)}`,
  };
  if (trackingUrl) vars.tracking_url = trackingUrl;
  return vars;
}

// THE resolver. One status message for every channel — push, WhatsApp
// click-to-chat and the settings preview all read this, so the copy exists in
// exactly one place.
//   text  — the vendor's per-status template when non-empty, else the shared
//           default, placeholders filled, unfilled lines dropped.
//   title — the short status headline.
//   body  — text minus the headline line.
export function resolveStatusMessage({ order, vendor, config, status, trackingUrl }) {
  const message = STATUS_MESSAGES[status];
  if (!message) return null;
  const override = String(config?.templates?.[status] || '').trim();
  const template = override || defaultWhatsAppTemplate(status) || '';
  const text = dropUnfilledLines(fillTemplate(template, statusMessageVars({ order, vendor, trackingUrl })));
  const title = message.title;
  const body = text
    .split('\n')
    .filter((line) => line.trim() !== title.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, body: body || text, text };
}

// ── Master WhatsApp toggle default ────────────────────────────────────────
// Until a vendor has a WhatsAppStatusConfig record, the Orders screen shows
// ON for accounts created after the feature launched and OFF for older ones.
// One definition, used by the screen, the settings save and the backfill.
export const WA_MASTER_LAUNCH = new Date('2026-09-27T00:00:00Z');

export function defaultMasterEnabled(createdDate) {
  return !!(createdDate && new Date(createdDate) > WA_MASTER_LAUNCH);
}

// ── Phone normalisation ───────────────────────────────────────────────────
// wa.me needs international digits. The vendor's country (derived from their
// currency) tells us how to read local formats; numbers that still can't be
// trusted return null so the caller says so instead of opening a broken link.

const PHONE_COUNTRY = {
  PK: { cc: '92', minLocal: 9, maxLocal: 10 },
  CA: { cc: '1', minLocal: 10, maxLocal: 10 },
  US: { cc: '1', minLocal: 10, maxLocal: 10 },
};

export function countryForCurrency(currency) {
  const map = { PKR: 'PK', CAD: 'CA', USD: 'US' };
  return map[String(currency || '').toUpperCase()] || null;
}

export function normalizePhone(raw, country) {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2); // international dialling prefix
  const cfg = PHONE_COUNTRY[country];
  // Unknown country: pass through only plausible international digits.
  if (!cfg) return (d.length >= 8 && d.length <= 15) ? d : null;
  if (d.startsWith('0')) d = cfg.cc + d.replace(/^0+/, ''); // local trunk-prefix format: 0300… → 92 300…
  else if (!d.startsWith(cfg.cc) && d.length <= cfg.maxLocal) d = cfg.cc + d; // bare local number
  // Not the home market's format — a valid foreign international number
  // (e.g. a +92… customer at a Canadian restaurant) passes through if
  // plausible, instead of silently blocking the WhatsApp auto-open.
  if (!d.startsWith(cfg.cc)) return (d.length >= 8 && d.length <= 15) ? d : null;
  const localLen = d.length - cfg.cc.length;
  if (localLen < cfg.minLocal || localLen > cfg.maxLocal) return null;
  return d;
}

// ── Prompt eligibility ────────────────────────────────────────────────────
// Should the persistent WhatsApp prompt be offered for this order right now?
// Structural rules only — dine-in / walk-in orders are deliberately NOT
// excluded here: without a customer phone they are filtered by 'no_phone',
// and with a phone on record the vendor may still want to message the table.
export function whatsappStatusPrompt(order, config) {
  const status = order?.status;
  if (!WHATSAPP_STATUSES.includes(status)) return { offer: false };
  if (order?.source === 'aggregator') return { offer: false, reason: 'aggregator' };
  const phone = String(order?.customer_phone || '').trim();
  if (!phone || phone === 'N/A') return { offer: false, reason: 'no_phone' };
  if (config?.statuses && config.statuses[status] === false) return { offer: false, reason: 'disabled' };
  const opened = (order?.whatsapp_updates || []).find((u) => u && u.status === status);
  if (opened) return { offer: false, reason: 'already_opened', opened };
  return { offer: true, status };
}