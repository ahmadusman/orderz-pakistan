// AUTOMATIC WHATSAPP ORDER UPDATES — the queue behind them.
//
// The restaurant's WhatsApp bridge is the only thing that can actually put a
// message into a customer's chat, so the app never sends directly: a status
// change writes a row here and the bridge DRAINS it through the same
// whatsappAutoReply endpoint it already posts inbound messages to
// (action 'outbox_fetch' / 'outbox_ack').
//
// Rules that matter:
//   • One row per order + status. A status reached twice (or a retried webhook)
//     never messages the customer twice.
//   • The target is the order's own wa_sender (stamped by the chat ordering
//     flow), else the phone → sender map (WhatsAppContact). No contact, no row.
//   • The status is written to the order's whatsapp_updates trail as well, so
//     the manual "send update on WhatsApp" prompt is retired for a status the
//     customer has already been told about.
//   • Every write is best-effort: a notification can never block a status change.

import { normalizePhone } from './customerIdentity.ts';

// The statuses offered in the settings panel. 'confirmed' is the app's real
// first customer-facing status; a config that still says 'accepted' (the older
// wording for the same moment) is folded onto it below.
export const NOTIFY_STATUSES = ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered'];

export const DEFAULT_STATUS_NOTIFY = [...NOTIFY_STATUSES];

// Placeholders a vendor may use: {order_number} and {customer_name}
// ({{order_number}} works too).
export const DEFAULT_STATUS_TEMPLATES: Record<string, string> = {
  confirmed: 'Hi {customer_name}, your order {order_number} is confirmed ✅',
  preparing: 'Order {order_number} is being prepared 👨‍🍳',
  ready: 'Order {order_number} is ready ✅',
  out_for_delivery: 'Order {order_number} is on the way 🛵',
  delivered: 'Order {order_number} delivered. Thank you! 🙏',
};

const ALIAS: Record<string, string> = { accepted: 'confirmed' };

export function canonicalStatus(value: any): string {
  const status = String(value || '').trim().toLowerCase();
  return ALIAS[status] || status;
}

function firstRow(result: any) {
  if (Array.isArray(result)) return result[0] || null;
  return result?.items?.[0] || null;
}

function allRows(result: any): any[] {
  if (Array.isArray(result)) return result;
  return result?.items || [];
}

// Service role when the caller has one (a status change runs on many channels),
// otherwise the caller's own client — the entities' RLS is vendor-scoped either way.
function dbOf(base44: any) {
  return base44?.asServiceRole?.entities ? base44.asServiceRole : base44;
}

// The statuses this vendor wants announced, in canonical form.
export function notifyStatuses(config: any): string[] {
  const raw = Array.isArray(config?.status_notify) ? config.status_notify : [];
  const list = (raw.length ? raw : DEFAULT_STATUS_NOTIFY)
    .map(canonicalStatus)
    .filter(Boolean);
  return [...new Set(list)];
}

// Vendor overrides on top of the defaults — a blank template means "use the default".
export function statusTemplates(config: any): Record<string, string> {
  const stored = config?.status_templates || {};
  const out: Record<string, string> = { ...DEFAULT_STATUS_TEMPLATES };
  for (const [key, value] of Object.entries(stored)) {
    const text = String(value ?? '').trim();
    if (text) out[canonicalStatus(key)] = text;
  }
  return out;
}

// Fills {key} and {{key}} placeholders. An unknown placeholder is left visible
// rather than silently blanking a line the vendor expected to see.
export function fillPlaceholders(template: any, vars: Record<string, any>): string {
  return String(template ?? '').replace(/\{\{?\s*(\w+)\s*\}?\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars || {}, key) ? String(vars[key]) : match);
}

// Where this order's update goes: its own chat identity first, else the phone
// → sender map. Empty string means "no WhatsApp contact known".
export async function resolveWaSender(base44: any, vendor: string, order: any): Promise<string> {
  // Deliver to the chat identity the bridge app captured from the WhatsApp
  // notification — the key its reply-handle cache is stored under. For a saved
  // contact that is the contact NAME, not the phone number (Android never gives
  // a notification listener a saved contact's number), so addressing by number
  // has no handle to send through. Order.wa_sender holds that captured identity
  // (stamped at link time); fall back to the phone → chat map.
  const direct = String(order?.wa_sender || '').trim();
  if (direct) return direct;
  const phone = normalizePhone(order?.customer_phone);
  if (!phone) return '';
  const db = dbOf(base44);
  const row = firstRow(
    await db.entities.WhatsAppContact.filter({ vendor_id: vendor, phone_normalized: phone }, { limit: 1 }),
  );
  return String(row?.wa_sender || '').trim();
}

// Remember which chat belongs to this phone, so an order that carries no
// wa_sender can still reach the customer who ordered over WhatsApp.
export async function rememberWhatsAppContact(
  base44: any,
  vendor: string,
  phone: any,
  sender: any,
): Promise<any> {
  const normalized = normalizePhone(phone);
  const wa = String(sender || '').trim();
  if (!normalized || !wa) return null;
  const db = dbOf(base44);
  const stamp = new Date().toISOString();
  const existing = firstRow(
    await db.entities.WhatsAppContact.filter(
      { vendor_id: vendor, phone_normalized: normalized },
      { limit: 1 },
    ),
  );
  if (existing) {
    if (existing.wa_sender !== wa) {
      await db.entities.WhatsAppContact.update(existing.id, { wa_sender: wa, updated_date: stamp });
    }
    return existing;
  }
  return db.entities.WhatsAppContact.create({
    vendor_id: vendor,
    phone_normalized: normalized,
    wa_sender: wa,
    updated_date: stamp,
  });
}

// The app's own order hand-off, as the customer forwards it to the store:
//   "*New Order!* … 📋 Order #O005 …"          (web menu / customer app)
//   "*New Order Received!* … 📋 *Order #O005*"
// It is not a question — it names the order the app already created, and the
// chat it arrived from is that customer's. Returns that order number, or '' for
// an ordinary message.
export function orderNumberFromNotification(message: any): string {
  const text = String(message || '');
  if (!/new order|order\s*#/i.test(text)) return '';
  const match =
    text.match(/order\s*#\s*([A-Za-z0-9-]{2,})/i) || text.match(/#\s*([A-Za-z0-9-]{2,})/);
  return match ? match[1].trim() : '';
}

// Link the chat an order came in on to the Order itself.
//
// The app places the order and then hands the customer a prefilled message to
// send to the store's WhatsApp — so the order the app created and the chat the
// customer is writing from are the same sale. Until they are joined, a status
// change has nowhere to go. This stamps the chat onto the order (only when it
// carries none yet) and refreshes the phone → chat map, so every later order
// for that customer can be reached too.
//
// Best-effort: linking a chat can never fail the inbound message handling.
export async function linkOrderChat(
  service: any,
  vendor: string,
  orderNumber: string,
  sender: string,
): Promise<any> {
  const number = String(orderNumber || '').trim();
  const chat = String(sender || '').trim();
  if (!number || !chat) return null;
  try {
    const db = dbOf(service);
    const variants = [...new Set([number, number.toUpperCase(), number.toLowerCase()])];
    const order = firstRow(
      await db.entities.Order.filter(
        { vendor_id: vendor, order_number: { $in: variants } },
        { sort: '-created_date', limit: 1 },
      ),
    );
    if (!order) return null;

    if (!String(order.wa_sender || '').trim()) {
      // Stamp the chat identity the bridge app actually captured from the
      // WhatsApp notification (its reply-handle cache key). For a saved contact
      // that is the contact NAME; WhatsApp never exposes the number to a
      // notification listener, so the app can only deliver back to THIS value.
      await db.entities.Order.update(order.id, { wa_sender: chat });
      order.wa_sender = chat;
    }
    await rememberWhatsAppContact(service, vendor, order.customer_phone, chat).catch(() => {});
    return order;
  } catch (e: any) {
    console.error('whatsappOutbox: order chat link failed:', e?.message);
    return null;
  }
}

// Queue one automatic status message. Returns the created row, or null when
// nothing should be sent (config off, status not announced, no contact, or the
// customer has already been told about this status).
async function enqueueStatusUpdateInner({ base44, order, status }: {
  base44: any;
  order: any;
  status: any;
}): Promise<any> {
  const target = canonicalStatus(status);
  if (!order?.id || !order?.vendor_id || !target) return null;
  // Customer opted out of WhatsApp updates (replied STOP to the confirmation
  // menu). The confirmation itself is queued directly by the owner app before
  // this runs, so this only suppresses the post-confirmation updates.
  if (order?.wa_tracking === false) return null;
  console.log('whatsappOutbox[v2-diag]: enqueue start', order.order_number || order.id, '→', target, '| serviceRole:', !!(base44?.asServiceRole?.entities));

  const db = dbOf(base44);
  const config = firstRow(
    await db.entities.WhatsAppReplyConfig.filter({ vendor_id: order.vendor_id }, { limit: 1 }),
  );
  console.log('whatsappOutbox[v2-diag]: config loaded', !!config, '| enabled:', config?.enabled);
  if (!config || config.enabled === false) return null;
  if (!notifyStatuses(config).includes(target)) return null;
  console.log('whatsappOutbox[v2-diag]: passed notify check for', target);

  // Never twice: the order's own trail is checked first (it also carries the
  // updates the vendor sent by hand), then the outbox itself.
  const trail = Array.isArray(order.whatsapp_updates) ? order.whatsapp_updates : [];
  if (trail.some((row: any) => canonicalStatus(row?.status) === target)) return null;
  const alreadyQueued = firstRow(
    await db.entities.WhatsAppOutbox.filter(
      { order_id: order.id, order_status: target },
      { limit: 1 },
    ),
  );
  if (alreadyQueued) return null;

  const to = await resolveWaSender(base44, order.vendor_id, order);
  if (!to) return null;

  const template = statusTemplates(config)[target] || '';
  const text = fillPlaceholders(template, {
    order_number: order.order_number || '',
    customer_name: order.customer_name || 'there',
  }).trim();
  if (!text) return null;

  let row: any;
  try {
    row = await db.entities.WhatsAppOutbox.create({
      vendor_id: order.vendor_id,
      to,
      text,
      order_id: order.id,
      order_number: order.order_number || '',
      order_status: target,
      status: 'pending',
      attempts: 0,
    });
  } catch (ce: any) {
    console.error(
      'whatsappOutbox: OUTBOX CREATE failed',
      '| status:', ce?.response?.status ?? ce?.status,
      '| detail:', JSON.stringify(ce?.response?.data ?? ce?.data ?? ce?.body ?? ce?.message ?? {}),
      '| payload:', JSON.stringify({ vendor_id: order.vendor_id, to, order_id: order.id, order_status: target, text_len: (text || '').length }),
      '| usingServiceRole:', !!(base44?.asServiceRole?.entities),
    );
    throw ce;
  }

  // The same trail the manual prompt writes: this status is now covered, so the
  // vendor is not asked to send it by hand as well. Appended atomically.
  try {
    await db.entities.Order.updateMany(
      { id: order.id },
      {
        $push: {
          whatsapp_updates: {
            status: target,
            opened_at: new Date().toISOString(),
            opened_by_id: '',
            opened_by_name: 'WhatsApp auto-update',
          },
        },
      },
    );
  } catch (e: any) {
    console.error('whatsappOutbox: trail append failed:', e?.message);
  }

  return row;
}

// THE entry point every caller uses. Strictly best-effort: queueing a customer
// notification can NEVER throw, so it can never roll back or fail the operation
// that triggered it (a status change, a rider assignment, a payment). Any
// failure — a missing config/template, a lookup or write error, an unknown
// contact — is logged and the caller carries on as if nothing was queued.
export async function enqueueStatusUpdate(args: {
  base44: any;
  order: any;
  status: any;
}): Promise<any> {
  try {
    return await enqueueStatusUpdateInner(args);
  } catch (e: any) {
    console.error(
      'whatsappOutbox[v2-diag]: status update not queued (ignored)',
      '| msg:', e?.message || String(e),
      '| http:', e?.response?.status ?? e?.status,
      '| detail:', JSON.stringify(e?.response?.data ?? e?.data ?? e?.body ?? {}),
    );
    return null;
  }
}

// ── BRIDGE END ────────────────────────────────────────────────────────────
const STALE_SENDING_MS = 2 * 60 * 1000;
const FETCH_LIMIT = 20;

// Hand the bridge up to 20 waiting messages and mark them 'sending'. A row left
// 'sending' for over two minutes (a send that crashed or was never acked) goes
// back to 'pending' so it is retried instead of being lost.
export async function fetchOutbox(service: any, vendor: string): Promise<any[]> {
  const staleBefore = new Date(Date.now() - STALE_SENDING_MS).toISOString();
  const stale = allRows(
    await service.entities.WhatsAppOutbox.filter(
      { vendor_id: vendor, status: 'sending', sending_at: { $lt: staleBefore } },
      { limit: 50 },
    ),
  );
  for (const row of stale) {
    await service.entities.WhatsAppOutbox
      .update(row.id, { status: 'pending', sending_at: null })
      .catch(() => {});
  }

  const pending = allRows(
    await service.entities.WhatsAppOutbox.filter(
      { vendor_id: vendor, status: 'pending' },
      { sort: 'created_date', limit: FETCH_LIMIT },
    ),
  );

  const messages: any[] = [];
  for (const row of pending) {
    try {
      await service.entities.WhatsAppOutbox.update(row.id, {
        status: 'sending',
        sending_at: new Date().toISOString(),
        attempts: (Number(row.attempts) || 0) + 1,
      });
      messages.push({ id: row.id, to: row.to, text: row.text });
    } catch {
      // Left pending for the next fetch.
    }
  }
  return messages;
}

// Close one handed-out row: 'sent' or 'failed' (with the bridge's reason).
// A row belonging to another vendor is never touched.
export async function ackOutbox(
  service: any,
  vendor: string,
  { id, status, failed_reason }: { id: any; status: any; failed_reason?: any },
): Promise<any> {
  const row = await service.entities.WhatsAppOutbox.get(String(id || '')).catch(() => null);
  if (!row || row.vendor_id !== vendor) return null;
  const next = status === 'failed' ? 'failed' : 'sent';
  const patch = next === 'sent'
    ? { status: 'sent', sent_at: new Date().toISOString() }
    : { status: 'failed', failed_reason: String(failed_reason || 'send failed').slice(0, 300) };
  await service.entities.WhatsAppOutbox.update(row.id, patch);
  return { id: row.id, status: next };
}