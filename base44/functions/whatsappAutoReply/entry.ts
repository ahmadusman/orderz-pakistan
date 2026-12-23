import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Public WhatsApp auto-reply endpoint: POST /functions/whatsappAutoReply
//
// Called by the restaurant's WhatsApp bridge, not by a logged-in user, so the
// caller is authenticated with the store's own shared secret in x-api-key —
// compared against the WhatsAppReplyConfig row for that vendor. Every read
// below is service-role and scoped to that one vendor_id, and only the reply
// text (never another customer's data) leaves the function.
//
// Input:  { vendor, sender, message }   Header: x-api-key
// Output: { reply: "<text>" }  — 401 when the vendor row is missing or the key
// is wrong, so an unauthenticated caller learns nothing.

const RATE_WINDOW_MS = 3000;

const DEFAULTS = {
  currency_symbol: 'Rs',
  greeting:
    "Hi! Reply with your ORDER NUMBER and I'll check its status. You can also type: menu, hours, location.",
  handoff_message: 'Thanks! A team member will reply to you shortly.',
};

// Length-independent comparison so the shared secret is not leaked by timing.
function safeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function firstRow(result) {
  if (Array.isArray(result)) return result[0] || null;
  return result?.items?.[0] || null;
}

function friendlyStatus(status) {
  switch (String(status || '')) {
    case 'pending':
    case 'awaiting_confirmation':
      return 'received and awaiting confirmation';
    case 'confirmed':
    case 'accepted':
      return 'confirmed';
    case 'preparing':
      return 'being prepared in the kitchen';
    case 'ready':
      return 'ready for pickup';
    case 'out_for_delivery':
      return 'out for delivery';
    case 'delivered':
    case 'completed':
      return 'completed - thank you!';
    case 'cancelled':
      return 'cancelled';
    default:
      return String(status || 'being processed');
  }
}

function money(amount, symbol) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${symbol} 0`;
  return `${symbol} ${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

// The customer-facing answer for one real order. Plain text, no markdown, and
// capped so a WhatsApp message never arrives truncated mid-sentence.
function buildStatusReply(order, config) {
  const symbol = config.currency_symbol || DEFAULTS.currency_symbol;
  const names = (order.items || []).map((line) => line?.name).filter(Boolean);
  const shown = names.slice(0, 3);
  const extra = names.length - shown.length;

  const lines = [
    `Order ${order.order_number}: your order is ${friendlyStatus(order.status)}.`,
  ];
  if (shown.length) {
    lines.push(`Items: ${shown.join(', ')}${extra > 0 ? ` +${extra} more` : ''}.`);
  }
  lines.push(`Total: ${money(order.total_amount, symbol)}.`);
  if (
    order.order_type === 'delivery' &&
    order.status === 'out_for_delivery' &&
    order.delivery_rider_phone
  ) {
    lines.push(`Rider: ${order.delivery_rider_phone}`);
  }

  const reply = lines.join('\n');
  return reply.length > 500 ? `${reply.slice(0, 497)}...` : reply;
}

// "P001", "#P001", "p001" or a plain number — anything that looks like a token
// or order number the customer may have copied off their receipt.
function orderCandidates(message) {
  const found = message.match(/#?\s*([A-Za-z]{1,3}\d{2,}|\d{3,})/g) || [];
  const cleaned = found
    .map((token) => token.replace(/[#\s]/g, ''))
    .filter((token) => token.length >= 3);
  return [...new Set(cleaned)].slice(0, 5);
}

export default async function (req: Request) {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Response.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const vendor = String(body.vendor || '').trim();
    const sender = String(body.sender || '').trim();
    const message = String(body.message || '').trim();
    if (!vendor) return Response.json({ error: 'vendor is required' }, { status: 400 });
    if (!message) return Response.json({ error: 'message is required' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const service = base44.asServiceRole;

    const config = firstRow(
      await service.entities.WhatsAppReplyConfig.filter({ vendor_id: vendor }, { limit: 1 }),
    );
    const providedKey = req.headers.get('x-api-key') || '';
    if (!config || !config.api_key || !safeEqual(providedKey, config.api_key)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (config.enabled === false) return Response.json({ reply: '' });

    // One request per 3 seconds per (vendor + sender). The timestamp lives in a
    // row rather than in memory because each request may run on a fresh worker,
    // so an in-memory map would never see the previous message.
    const now = Date.now();
    const throttle = firstRow(
      await service.entities.WhatsAppReplyThrottle.filter(
        { vendor_id: vendor, sender },
        { limit: 1 },
      ),
    );
    const previousAt = throttle?.last_at ? new Date(throttle.last_at).getTime() : 0;
    if (previousAt && now - previousAt < RATE_WINDOW_MS) return Response.json({ reply: '' });
    const stamp = new Date(now).toISOString();
    if (throttle) {
      await service.entities.WhatsAppReplyThrottle.update(throttle.id, { last_at: stamp });
    } else {
      await service.entities.WhatsAppReplyThrottle.create({
        vendor_id: vendor,
        sender,
        last_at: stamp,
      });
    }

    const lower = message.toLowerCase();

    // Keywords win over any order lookup: "menu", "hours", "where" and "human"
    // are never order numbers.
    if (lower.includes('menu')) {
      return Response.json({
        reply: config.menu_url
          ? `Our menu: ${config.menu_url}`
          : 'Our menu is on our website — please visit it to see the full menu.',
      });
    }
    if (['hour', 'time', 'open', 'close'].some((word) => lower.includes(word))) {
      return Response.json({
        reply: config.hours_text || 'Please ask us for our current opening hours.',
      });
    }
    if (['location', 'address', 'where'].some((word) => lower.includes(word))) {
      return Response.json({
        reply: config.location_text || 'Please ask us for our address and directions.',
      });
    }
    if (
      ['human', 'agent', 'representative', 'complain', 'manager', 'call'].some((word) =>
        lower.includes(word),
      )
    ) {
      return Response.json({ reply: config.handoff_message || DEFAULTS.handoff_message });
    }

    // Primary path: the customer quoted their order number.
    for (const candidate of orderCandidates(message)) {
      const variants = [...new Set([candidate, candidate.toUpperCase(), candidate.toLowerCase()])];
      const order = firstRow(
        await service.entities.Order.filter(
          { vendor_id: vendor, order_number: { $in: variants } },
          { sort: '-created_date', limit: 1 },
        ),
      );
      if (order) return Response.json({ reply: buildStatusReply(order, config) });
    }

    // Fallback: the most recent order from this phone number in the last week.
    const digits = sender.replace(/\D/g, '');
    const tail = digits.slice(-10);
    if (tail.length >= 7) {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const recent = await service.entities.Order.filter(
        { vendor_id: vendor, created_date: { $gte: since } },
        { sort: '-created_date', limit: 200 },
      );
      const rows = Array.isArray(recent) ? recent : recent?.items || [];
      const match = rows.find((order) =>
        String(order.customer_phone || '').replace(/\D/g, '').endsWith(tail),
      );
      if (match) return Response.json({ reply: buildStatusReply(match, config) });
    }

    return Response.json({ reply: config.greeting || DEFAULTS.greeting });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}