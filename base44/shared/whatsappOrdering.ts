// WHATSAPP ORDERING — the chat ordering state machine behind whatsappAutoReply.
//
// A customer builds a cart over plain WhatsApp messages: items, then
// pickup/delivery/dine-in, name, phone, (delivery address), confirmation. On
// "yes" the order is placed through the SAME createOrder function the online
// checkout uses, so order numbering, loyalty earning, dashboard alerts, kitchen
// routing and the WhatsApp status updates all behave exactly like any other
// order. Only then is the session cleared.
//
// State lives in WhatsAppOrderSession (one row per vendor + sender, ignored and
// deleted after 2 hours of silence) because each request may run on a fresh
// worker — nothing is kept in memory between messages.

import { discountedBase } from './orderPricing.ts';
import { readAll } from './entityPaging.ts';
import { rememberWhatsAppContact } from './whatsappOutbox.ts';

export const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_QTY = 50;
const MAX_ITEMS = 400;

const norm = (value: any) => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();

function cap(text: string, max = 900) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function firstRow(result: any) {
  if (Array.isArray(result)) return result[0] || null;
  return result?.items?.[0] || null;
}

const TYPE_LABELS: Record<string, string> = {
  pickup: 'Pickup',
  delivery: 'Delivery',
  dine_in: 'Dine-in',
};

// "cancel" anywhere ends the order.
const CANCEL = /\b(cancel|stop|exit|quit)\b/;
// Finishing the cart.
const DONE =
  /^(done|checkout|check out|finish|finished|that'?s it|thats it|that is it|no more|nothing else|no|bas|bas itna)\b/;
// Placing the confirmed order.
const YES = /^(yes|y|yeah|yep|yup|confirm|confirmed|place|place it|place order|ok|okay|sure|haan|han|ji|theek)\b/;

// Filler words removed before an item name is looked for ("i want 2 zinger").
const FILLER =
  /\b(i|we|want|wanna|would|like|to|order|ordering|buy|add|please|pls|plz|get|me|a|an|the|some|of|for|x|do|you|have|can|could|kar|kardo|kro|chahiye|mujhe|dena|de|dedo|hai|he|kya|thanks)\b/g;

// Does this message start an order rather than a status/menu question?
export function looksLikeOrderStart(message: string): boolean {
  const text = norm(message);
  if (!text) return false;
  // "order status", "track my order" and an order number are status questions.
  if (/\bstatus\b|\btrack\b|\bwhere is my\b/.test(text)) return false;
  if (/\b(order|ordering|buy|purchase)\b/.test(text)) return true;
  if (/\bi want\b|\bi'd like\b|\bi would like\b|\badd\b|\bmujhe\b|\bchahiye\b/.test(text)) return true;
  // "2 zinger burger", "3x fries" — a quantity followed by something.
  return /^\d{1,2}\s*(x|×)?\s+[a-z]/.test(text);
}

export async function loadAvailableItems(service: any, vendor: string): Promise<any[]> {
  const { items } = await readAll(
    service.entities.MenuItem,
    { vendor_id: vendor, is_available: true },
    { sort: 'sort_order', max: MAX_ITEMS },
  );
  return items.filter((row: any) => row?.name);
}

export async function loadVendorProfile(service: any, vendor: string): Promise<any> {
  return firstRow(await service.entities.PublicVendorProfile.filter({ vendor_id: vendor }, { limit: 1 }));
}

export async function loadActiveSession(service: any, vendor: string, sender: string) {
  const row = firstRow(
    await service.entities.WhatsAppOrderSession.filter(
      { vendor_id: vendor, customer_key: sender },
      { sort: '-updated_date', limit: 1 },
    ),
  );
  if (!row) return null;
  const stamp = new Date(row.updated_date || row.created_date || 0).getTime();
  if (!stamp || Date.now() - stamp > SESSION_TTL_MS) {
    try {
      await service.entities.WhatsAppOrderSession.delete(row.id);
    } catch { /* already gone */ }
    return null;
  }
  return row;
}

async function saveSession(service: any, session: any, patch: any) {
  const next = { ...session, ...patch };
  const payload = {
    vendor_id: next.vendor_id,
    customer_key: next.customer_key,
    stage: next.stage,
    cart: next.cart || [],
    order_type: next.order_type || '',
    customer_name: next.customer_name || '',
    customer_phone: next.customer_phone || '',
    customer_address: next.customer_address || '',
  };
  if (session?.id) {
    await service.entities.WhatsAppOrderSession.update(session.id, payload);
    return { ...next, ...payload, id: session.id };
  }
  const created = await service.entities.WhatsAppOrderSession.create(payload);
  return { ...payload, ...created };
}

async function clearSession(service: any, session: any) {
  if (!session?.id) return;
  try {
    await service.entities.WhatsAppOrderSession.delete(session.id);
  } catch { /* already gone */ }
}

function parseQuantity(message: string): number {
  const lead = message.match(/(\d{1,2})\s*(?:x|×)?\s+/);
  const tail = message.match(/(?:x|×)\s*(\d{1,2})\b/);
  const value = Number(lead?.[1] || tail?.[1] || 1);
  return Math.min(Math.max(1, Math.floor(value)), MAX_QTY);
}

// Which available menu items the message names. Full item names win; otherwise
// the words the customer used are matched against item names.
function matchItems(message: string, itemRows: any[]): any[] {
  const text = norm(message);
  const sorted = [...itemRows].sort((a, b) => norm(b.name).length - norm(a.name).length);

  const named = sorted.filter((item) => {
    const name = norm(item.name);
    return name.length >= 3 && text.includes(name);
  });
  if (named.length) return named.slice(0, 3);

  const residue = text
    .replace(FILLER, ' ')
    .replace(/\d+/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (residue.length < 3) return [];

  const direct = sorted.find((item) => norm(item.name).includes(residue));
  if (direct) return [direct];

  for (const word of residue.split(' ').filter((w) => w.length >= 4)) {
    const hit = sorted.find((item) => norm(item.name).includes(word));
    if (hit) return [hit];
  }
  return [];
}

function cartSubtotal(cart: any[]): number {
  return cart.reduce(
    (sum, line) => sum + (Number(line.price) || 0) * (Number(line.quantity) || 0),
    0,
  );
}

function cartLines(cart: any[], fmt: (n: number) => string): string[] {
  return cart.map(
    (line) => `${line.quantity}x ${line.name} — ${fmt((Number(line.price) || 0) * (Number(line.quantity) || 0))}`,
  );
}

function cartReply(cart: any[], fmt: (n: number) => string): string {
  return cap(
    `🛒 Your order:\n${cartLines(cart, fmt).join('\n')}\nSubtotal: ${fmt(cartSubtotal(cart))}\n\n` +
      'Add more items, or reply DONE to checkout. (reply CANCEL to stop)',
  );
}

// A pre-confirmation estimate. The authoritative amounts are computed by
// createOrder from stored menu data — this only tells the customer roughly what
// they are about to pay.
function estimateTotals(profile: any, subtotal: number, orderType: string) {
  const taxPct = Number(profile?.vendor_tax?.percentage) || 0;
  const tax = Math.round(subtotal * taxPct) / 100;
  const cfg = profile?.vendor_delivery_config || {};
  let fee = 0;
  if (orderType === 'delivery') {
    if (cfg.type === 'fixed') fee = Number(cfg.fixed_amount) || 0;
    else if (cfg.type === 'free_on_minimum' && subtotal < (Number(cfg.minimum_order) || 0)) {
      fee = Number(cfg.fixed_amount) || 0;
    }
  }
  const uncertain = orderType === 'delivery' && ['distance', 'dynamic'].includes(String(cfg.type));
  return { tax, fee, total: subtotal + tax + fee, uncertain };
}

function summaryReply(session: any, profile: any, fmt: (n: number) => string): string {
  const cart = session.cart || [];
  const subtotal = cartSubtotal(cart);
  const { tax, fee, total, uncertain } = estimateTotals(profile, subtotal, session.order_type);
  const parts = ['📋 Order summary', ...cartLines(cart, fmt), `Subtotal: ${fmt(subtotal)}`];
  if (tax > 0) parts.push(`Tax: ${fmt(tax)}`);
  if (fee > 0) parts.push(`Delivery: ${fmt(fee)}`);
  parts.push(`Total: ${fmt(total)}${uncertain ? ' (delivery charge may be added)' : ''}`);
  parts.push(
    `Type: ${TYPE_LABELS[session.order_type] || session.order_type}`,
    `Name: ${session.customer_name}`,
    `Phone: ${session.customer_phone}`,
  );
  if (session.order_type === 'delivery' && session.customer_address) {
    parts.push(`Address: ${session.customer_address}`);
  }
  parts.push('', 'Reply YES to place the order, or CANCEL.');
  return cap(parts.join('\n'));
}

// Place the order through createOrder (the online checkout's own function), then
// mark it as awaiting the restaurant's confirmation.
async function placeOrder(ctx: any) {
  const { base44, service, vendor, sender, session } = ctx;
  const invoke = base44.asServiceRole?.functions?.invoke
    ? base44.asServiceRole.functions.invoke.bind(base44.asServiceRole.functions)
    : base44.functions.invoke.bind(base44.functions);

  let created: any = null;
  try {
    const res = await invoke('createOrder', {
      vendor_id: vendor,
      source: 'whatsapp',
      order_type: session.order_type,
      delivery_type: session.order_type,
      customer_name: session.customer_name,
      customer_phone: session.customer_phone,
      customer_address: session.customer_address || '',
      payment_method: 'cash',
      status: 'pending',
      items: (session.cart || []).map((line: any) => ({
        menu_item_id: line.menu_item_id,
        quantity: line.quantity,
        variation: '',
        addons: [],
        customizations: [],
      })),
    });
    created = res?.data?.order || res?.order || null;
  } catch (error: any) {
    const reason =
      error?.response?.data?.errors?.[0] ||
      error?.response?.data?.error ||
      error?.message ||
      'please try again';
    return { error: reason };
  }
  if (!created) return { error: 'please try again' };

  // Staff accept/reject it like any other incoming order. The chat identity is
  // stamped in the same write, so every later status change can be delivered
  // straight back into this conversation (shared/whatsappOutbox), and it is
  // remembered against the phone so an order placed another way still reaches
  // the same chat.
  try {
    await service.entities.Order.update(created.id, {
      awaiting_confirmation: true,
      wa_sender: sender,
    });
  } catch { /* the order exists — the flag is a nicety, not a condition */ }
  try {
    await rememberWhatsAppContact(base44, vendor, session.customer_phone, sender);
  } catch { /* the map is an optimisation — the order's own wa_sender still works */ }

  await clearSession(service, session);
  return { order: created };
}

// One customer message, handled against the session (which may be null = start).
export async function runOrdering(ctx: {
  base44: any;
  service: any;
  vendor: string;
  sender: string;
  config: any;
  message: string;
  session: any;
  itemRows: any[];
  categoryRows: any[];
  profile: any;
  fmt: (n: number) => string;
  menuUrl: string;
}): Promise<string> {
  const { service, vendor, sender, message, itemRows, categoryRows, profile, fmt, menuUrl } = ctx;
  const text = norm(message);
  let session = ctx.session;

  if (session && CANCEL.test(text)) {
    await clearSession(service, session);
    return 'Order cancelled.';
  }

  if (!session) {
    session = await saveSession(
      service,
      { vendor_id: vendor, customer_key: sender },
      { stage: 'building', cart: [] },
    );
  }

  // ── BUILDING THE CART ──────────────────────────────────────────────────
  if (session.stage === 'building') {
    const cart = session.cart || [];

    if (DONE.test(text)) {
      if (!cart.length) {
        return 'Your cart is empty — tell me what you would like to order. (reply CANCEL to stop)';
      }
      await saveSession(service, session, { stage: 'await_type' });
      return 'How would you like it? Reply 1 Pickup, 2 Delivery, 3 Dine-in';
    }

    const matched = matchItems(message, itemRows);
    if (!matched.length) {
      const names = categoryRows.slice(0, 12).map((row) => row.name).join('\n');
      return cap(
        `I could not find that on the menu.${
          names ? `\n\nCategories:\n${names}` : ''
        }${menuUrl ? `\n\nFull menu: ${menuUrl}` : ''}\n\nName an item to add it, or reply CANCEL.`,
      );
    }

    const quantity = parseQuantity(message);
    const next = [...cart];
    for (const item of matched) {
      const existing = next.find((line) => line.menu_item_id === item.id);
      if (existing) {
        existing.quantity = Math.min(existing.quantity + quantity, MAX_QTY);
      } else {
        next.push({
          menu_item_id: item.id,
          name: item.name,
          price: Math.round(discountedBase(item) * 100) / 100,
          quantity,
        });
      }
    }
    await saveSession(service, session, { cart: next });
    return cartReply(next, fmt);
  }

  // ── HOW THEY WANT IT ───────────────────────────────────────────────────
  if (session.stage === 'await_type') {
    let orderType = '';
    if (/^\s*1\s*$|\bpick\s?up\b|\btake\s?away\b|\btakeout\b|\bcollect\b/.test(text)) orderType = 'pickup';
    else if (/^\s*2\s*$|\bdeliver|\bhome\b/.test(text)) orderType = 'delivery';
    else if (/^\s*3\s*$|\bdine[\s-]?in\b|\beat\s?in\b|\btable\b/.test(text)) orderType = 'dine_in';
    if (!orderType) return 'Please reply 1 Pickup, 2 Delivery, or 3 Dine-in.';
    await saveSession(service, session, { stage: 'await_name', order_type: orderType });
    return 'Your name?';
  }

  // ── NAME ───────────────────────────────────────────────────────────────
  if (session.stage === 'await_name') {
    const name = message.trim().slice(0, 60);
    if (name.length < 2) return 'Please tell me your name.';
    await saveSession(service, session, { stage: 'await_phone', customer_name: name });
    return 'Your phone number? (so we can reach you)';
  }

  // ── PHONE ──────────────────────────────────────────────────────────────
  if (session.stage === 'await_phone') {
    const digits = message.replace(/\D/g, '');
    if (digits.length < 7) return 'That does not look like a phone number. Please send your number again.';
    const phone = message.trim().slice(0, 30);
    if (session.order_type === 'delivery') {
      await saveSession(service, session, { stage: 'await_address', customer_phone: phone });
      return 'Delivery address?';
    }
    const saved = await saveSession(service, session, { stage: 'await_confirm', customer_phone: phone });
    return summaryReply(saved, profile, fmt);
  }

  // ── DELIVERY ADDRESS ───────────────────────────────────────────────────
  if (session.stage === 'await_address') {
    const address = message.trim().slice(0, 240);
    if (address.length < 6) return 'Please send your full delivery address.';
    const saved = await saveSession(service, session, { stage: 'await_confirm', customer_address: address });
    return summaryReply(saved, profile, fmt);
  }

  // ── CONFIRM ────────────────────────────────────────────────────────────
  if (session.stage === 'await_confirm') {
    if (!YES.test(text)) return summaryReply(session, profile, fmt);
    const result = await placeOrder(ctx);
    if (result.error) {
      return cap(`Could not place the order: ${result.error}\nReply YES to try again, or CANCEL.`);
    }
    const order = result.order;
    return cap(
      `✅ Order placed! Your order number is ${order.order_number}. The restaurant will confirm shortly.\n` +
        'Reply with your order number anytime to check status.',
    );
  }

  // Unknown stage — start over rather than leaving the customer stuck.
  await clearSession(service, session);
  return 'Let us start again — what would you like to order? (reply CANCEL to stop)';
}