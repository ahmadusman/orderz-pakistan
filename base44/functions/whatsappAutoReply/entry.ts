import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  looksLikeOrderStart,
  loadActiveSession,
  loadAvailableItems,
  loadVendorProfile,
  runOrdering,
} from '../../shared/whatsappOrdering.ts';
import {
  ackOutbox,
  fetchOutbox,
  linkOrderChat,
  orderNumberFromNotification,
  resolveWaSender,
  statusTemplates,
  fillPlaceholders,
  canonicalStatus,
} from '../../shared/whatsappOutbox.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { businessDayStartFor } from '../../shared/cashCompute.ts';
import { assignRiderToOrder } from '../../shared/riderAssign.ts';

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
//
// The same bridge also DRAINS the store's automatic order-status updates from
// here, selected by an `action` field (no action = the inbound reply above):
//   { vendor, action: "outbox_fetch" }        -> { messages: [{ id, to, text }] }
//   { vendor, action: "outbox_ack", id, status, failed_reason? }

const RATE_WINDOW_MS = 3000;

const DEFAULTS = {
  currency_symbol: 'Rs',
  greeting:
    'Hi! I can help with:\n• To order, reply ORDER\n• Order status — send your order number\n• menu\n• deals\nJust type one.',
  handoff_message: 'Thanks! A team member will reply to you shortly.',
};

// WhatsApp trims very long messages, so every reply is capped.
function cap(text, max = 900) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function allRows(result) {
  if (Array.isArray(result)) return result;
  return result?.items || [];
}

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
    const action = String(body.action || '').trim();
    const sender = String(body.sender || '').trim();
    const message = String(body.message || '').trim();
    if (!vendor) return Response.json({ error: 'vendor is required' }, { status: 400 });
    if (!action && !message) {
      return Response.json({ error: 'message is required' }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);
    const service = base44.asServiceRole;

    const config = firstRow(
      await service.entities.WhatsAppReplyConfig.filter({ vendor_id: vendor }, { limit: 1 }),
    );
    const providedKey = req.headers.get('x-api-key') || '';
    if (!config || !config.api_key || !safeEqual(providedKey, config.api_key)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // ── OUTBOX (automatic order-status updates) ───────────────────────────
    // outbox_fetch hands the bridge up to 20 queued messages and moves those
    // rows to 'sending'; outbox_ack closes one 'sent' or 'failed'. The bridge
    // is the only party that can actually deliver, so nothing is sent here.
    if (action) {
      // ── OWNER ORDER CONSOLE ───────────────────────────────────────────
      // The OrderFlow Reply app shows and manages live orders. Both actions
      // sit BEFORE the reply-bot enabled gate, so an owner can always work
      // orders even with auto-reply switched off. Same x-api-key auth.

      // orders_fetch → the vendor's active orders, trimmed for the app.
      if (action === 'orders_fetch') {
        const ACTIVE = ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'];
        const rows = await service.entities.Order
          .filter({ vendor_id: vendor, status: { $in: ACTIVE } }, '-created_date', 50)
          .catch(() => []);
        const compactItems = (items: any[]) => (items || []).map((l: any) => ({
          name: l.name,
          quantity: l.quantity,
          variation: l.variation || '',
          customizations: (l.customizations || [])
            .map((c: any) => c?.option).filter(Boolean),
        }));
        const orders = (rows || [])
          .filter((o: any) => o.payment_status !== 'failed')
          .map((o: any) => ({
            id: o.id,
            order_number: o.order_number,
            status: o.status,
            order_type: o.order_type,
            payment_status: o.payment_status,
            payment_method: o.payment_method,
            total_amount: o.total_amount,
            customer_name: o.customer_name || '',
            customer_phone: o.customer_phone || '',
            customer_address: o.customer_address || '',
            table_number: o.table_number || '',
            notes: o.notes || '',
            created_date: o.created_date,
            items: compactItems(o.items),
          }));
        return Response.json({ ok: true, orders });
      }

      // orders_history → every order for one business day (all statuses, all
      // channels: POS, kiosk, QR, web, WhatsApp). { date:"YYYY-MM-DD" } picks a
      // day; omit it for today. Window = the vendor's business day (tz +
      // rollover), same as the dashboard.
      if (action === 'orders_history') {
        const owner = await service.entities.User.get(vendor).catch(() => null);
        const tz = owner?.vendor_timezone || 'UTC';
        const dateStr = String(body.date || '').trim();
        const probe = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
          ? Date.parse(`${dateStr}T12:00:00Z`)
          : Date.now();
        const dayStart = businessDayStartFor(probe, tz, owner?.day_end_settings);
        // created_date is stored as a Z-less UTC string; bound the range with
        // the same (Z stripped) so a direct DB range query returns the day.
        const startStr = dayStart.toISOString().replace('Z', '');
        const endStr = new Date(dayStart.getTime() + 86400000).toISOString().replace('Z', '');
        const rows = await service.entities.Order
          .filter(
            { vendor_id: vendor, created_date: { $gte: startStr, $lt: endStr } },
            '-created_date',
            300,
          )
          .catch(() => []);
        const compactItems = (items: any[]) => (items || []).map((l: any) => ({
          name: l.name,
          quantity: l.quantity,
          variation: l.variation || '',
          customizations: (l.customizations || []).map((c: any) => c?.option).filter(Boolean),
        }));
        const orders = (rows || []).map((o: any) => ({
          id: o.id,
          order_number: o.order_number,
          status: o.status,
          order_type: o.order_type,
          source: o.source || '',
          payment_status: o.payment_status,
          payment_method: o.payment_method,
          total_amount: o.total_amount,
          customer_name: o.customer_name || '',
          customer_phone: o.customer_phone || '',
          customer_address: o.customer_address || '',
          table_number: o.table_number || '',
          notes: o.notes || '',
          created_date: o.created_date,
          items: compactItems(o.items),
        }));
        return Response.json({
          ok: true,
          date: dateStr || null,
          business_day_start: dayStart.toISOString(),
          orders,
        });
      }

      // order_action → move one order through its lifecycle. setOrderStatus is
      // the canonical writer: it auto-queues the customer WhatsApp update and
      // runs side-effects (cancel frees the table, deliver releases the rider,
      // cancel claws back loyalty). sideEffects: true turns those on.
      if (action === 'order_action') {
        const orderId = String(body.order_id || '').trim();
        const act = String(body.status_action || body.order_status || '').trim().toLowerCase();
        const reason = String(body.reason || '').trim();
        const prepMinutes = parseInt(String(body.prep_minutes ?? ''), 10);
        if (!orderId || !act) {
          return Response.json({ error: 'order_id and status_action are required' }, { status: 400 });
        }
        const MAP: Record<string, string> = {
          accept: 'confirmed', confirm: 'confirmed',
          preparing: 'preparing',
          ready: 'ready',
          out_for_delivery: 'out_for_delivery', dispatch: 'out_for_delivery',
          deliver: 'delivered', delivered: 'delivered',
          reject: 'cancelled', cancel: 'cancelled',
        };
        const toStatus = MAP[act];
        if (!toStatus) {
          return Response.json({ error: `Unknown action "${act}"` }, { status: 400 });
        }
        const order = await service.entities.Order.get(orderId).catch(() => null);
        if (!order || order.vendor_id !== vendor) {
          return Response.json({ error: 'Order not found' }, { status: 404 });
        }

        // Compose the ONE customer message for statuses that carry extra text,
        // and queue it OURSELVES BEFORE setOrderStatus runs so its own auto-send
        // dedupes (skips) and the customer never gets two. A 'confirmed' message
        // ALWAYS carries the TRACK/STOP menu (plus the prep estimate if given);
        // a 'cancelled' message carries the reason. Other statuses are left to
        // setOrderStatus, which honours the customer's tracking opt-out.
        let extra = '';
        if (toStatus === 'confirmed') {
          const prep = (Number.isFinite(prepMinutes) && prepMinutes > 0)
            ? `We'll have your order ready in about ${prepMinutes} minutes.`
            : '';
          const menu = 'Want updates here on WhatsApp?\nReply TRACK for order updates, or STOP to turn them off.';
          extra = [prep, menu].filter(Boolean).join('\n\n');
        } else if (toStatus === 'cancelled' && reason) {
          extra = `Reason: ${reason}`;
        }
        if (extra) {
          try {
            const target = canonicalStatus(toStatus);
            const to = await resolveWaSender(service, vendor, order);
            if (to) {
              const already = await service.entities.WhatsAppOutbox
                .filter({ order_id: order.id, order_status: target }, { limit: 1 })
                .catch(() => []);
              if (!(Array.isArray(already) && already[0])) {
                const tpl = statusTemplates(config)[target] || '';
                const base = fillPlaceholders(tpl, {
                  order_number: order.order_number || '',
                  customer_name: order.customer_name || 'there',
                }).trim();
                const finalText = base ? `${base}\n\n${extra}` : extra;
                await service.entities.WhatsAppOutbox.create({
                  vendor_id: vendor,
                  to,
                  text: finalText,
                  order_id: order.id,
                  order_number: order.order_number || '',
                  order_status: target,
                  status: 'pending',
                  attempts: 0,
                });
              }
            }
          } catch { /* best-effort */ }
        }

        try {
          const result = await setOrderStatus({
            base44: service,
            order,
            toStatus,
            actor: { type: 'vendor', name: config.business_name || 'Owner app' },
            reason,
            sideEffects: true,
          });
          return Response.json({
            ok: true,
            order_id: order.id,
            order_number: order.order_number,
            from: result.from,
            to: result.to,
            changed: result.changed,
          });
        } catch (e) {
          return Response.json({ error: (e as Error).message || 'Status change failed' }, { status: 400 });
        }
      }

      // riders_list → the vendor's active delivery riders, for the assign picker.
      if (action === 'riders_list') {
        const riders = await service.entities.DeliveryRider
          .filter({ vendor_id: vendor }, '-created_date', 100)
          .catch(() => []);
        const list = (riders || [])
          .filter((r: any) => r.is_active !== false)
          .map((r: any) => ({
            id: r.id,
            name: r.name || 'Rider',
            phone: r.phone || '',
            vehicle_type: r.vehicle_type || '',
            current_status: r.current_status || 'available',
          }));
        return Response.json({ ok: true, riders: list });
      }

      // assign_rider → dispatch an in-house rider to a delivery order through the
      // canonical assignRiderToOrder (validates the rider, writes the dispatch,
      // moves the order to out_for_delivery, releases any previous rider, and
      // auto-queues the customer update honouring their tracking choice).
      if (action === 'assign_rider') {
        const orderId = String(body.order_id || '').trim();
        const riderId = String(body.rider_id || '').trim();
        if (!orderId || !riderId) {
          return Response.json({ error: 'order_id and rider_id are required' }, { status: 400 });
        }
        const order = await service.entities.Order.get(orderId).catch(() => null);
        if (!order || order.vendor_id !== vendor) {
          return Response.json({ error: 'Order not found' }, { status: 404 });
        }
        const res = await assignRiderToOrder({
          client: service,
          vendorId: vendor,
          order,
          riderId,
          actor: { id: vendor, name: config.business_name || 'Owner app' },
        });
        if (!res.ok) {
          return Response.json({ error: res.error }, { status: res.status || 400 });
        }
        // Send the rider their delivery brief over WhatsApp (via the bridge):
        // order, customer, a tappable map link and what to collect. Best-effort —
        // the assignment already succeeded.
        try {
          const riderPhone = String(res.rider?.phone || '').trim();
          if (riderPhone) {
            const sym = config.currency_symbol || DEFAULTS.currency_symbol;
            const itemNames = (order.items || []).map((l: any) => {
              const n = Number(l?.quantity) || 1;
              const q = n !== 1 ? `${n}× ` : '';
              return `${q}${l?.name || 'Item'}${l?.variation ? ` (${l.variation})` : ''}`;
            });
            const loc = order.delivery_location;
            const mapLink = (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng)))
              ? `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`
              : '';
            const amount = `${sym} ${(Number(order.total_amount) || 0).toFixed(2)}`;
            const lines = [
              `🛵 New delivery — Order ${order.order_number}`,
              order.customer_name ? `Customer: ${order.customer_name}` : '',
              order.customer_phone ? `Phone: ${order.customer_phone}` : '',
              order.customer_address ? `Address: ${order.customer_address}` : '',
              mapLink ? `Location: ${mapLink}` : '',
              itemNames.length ? `Items: ${itemNames.join(', ')}` : '',
              order.payment_status === 'paid' ? `Total: ${amount} (PAID)` : `Collect on delivery: ${amount}`,
            ].filter(Boolean);
            await service.entities.WhatsAppOutbox.create({
              vendor_id: vendor,
              to: riderPhone,
              text: lines.join('\n'),
              order_id: order.id,
              order_number: order.order_number || '',
              order_status: 'rider_dispatch',
              status: 'pending',
              attempts: 0,
            });
          }
        } catch { /* best-effort */ }
        return Response.json({
          ok: true,
          order_id: order.id,
          order_number: order.order_number,
          rider_id: riderId,
          rider_name: res.rider?.name || '',
        });
      }

      if (config.enabled === false) return Response.json({ messages: [] });
      if (action === 'outbox_fetch') {
        return Response.json({ messages: await fetchOutbox(service, vendor) });
      }
      if (action === 'outbox_ack') {
        const ackStatus = String(body.status || '').trim();
        if (!body.id) return Response.json({ error: 'id is required' }, { status: 400 });
        if (!['sent', 'failed'].includes(ackStatus)) {
          return Response.json({ error: 'status must be sent or failed' }, { status: 400 });
        }
        const acked = await ackOutbox(service, vendor, {
          id: body.id,
          status: ackStatus,
          failed_reason: body.failed_reason || body.reason,
        });
        if (!acked) return Response.json({ error: 'Not found' }, { status: 404 });
        return Response.json({ ok: true, ...acked });
      }
      return Response.json({ error: 'Unknown action' }, { status: 400 });
    }

    // ── THE APP'S ORDER MESSAGE ───────────────────────────────────────────
    // The web/app menu creates the order, then hands the customer a prefilled
    // "Order #O005 …" message to send to the store. When it lands here it is
    // the join between that order and this chat: stamp the chat onto the order
    // (and the phone → chat map) and answer nothing. It runs BEFORE the enabled
    // check and before every keyword: linking a chat is plumbing, not a bot
    // reply, so a vendor with the bot switched off still gets reachable orders
    // — and the message carries an address line whose words ("Location") would
    // otherwise be answered as a question.
    const notifiedOrder = orderNumberFromNotification(message);
    if (notifiedOrder) {
      const linked = await linkOrderChat(service, vendor, notifiedOrder, sender);
      if (linked) return Response.json({ reply: '' });
    }

    if (config.enabled === false) return Response.json({ reply: '' });

    // ── TRACK / STOP — the customer's choice from the confirmation menu ──
    // Sets a per-order flag that post-confirmation status updates honour.
    // Handled BEFORE the rate-limiter so a TRACK/STOP sent right after the
    // confirmation is never swallowed by the throttle.
    {
      const t = message.trim().toLowerCase();
      const wantsStop = t === 'stop' || t === 'no' || /\bdon'?t\s*track\b/.test(t) || (/\bstop\b/.test(t) && /\bupdate|track\b/.test(t));
      const wantsTrack = !wantsStop && (t === 'track' || t === 'yes' || /\btrack\b/.test(t));
      if (wantsStop || wantsTrack) {
        // Find the customer's order via the chat we actually messaged: the most
        // recent outbox message addressed to this sender carries its order_id.
        // This works even for web/POS orders whose wa_sender is empty (the
        // confirmation is delivered through the WhatsAppContact phone mapping).
        let ord: any = null;
        try {
          const sent = await service.entities.WhatsAppOutbox
            .filter({ vendor_id: vendor, to: sender }, { sort: '-created_date', limit: 10 })
            .catch(() => []);
          const withOrder = (Array.isArray(sent) ? sent : []).find((r: any) => r.order_id);
          if (withOrder?.order_id) ord = await service.entities.Order.get(withOrder.order_id).catch(() => null);
        } catch { /* ignore */ }
        if (!ord) {
          const open = await service.entities.Order
            .filter({ vendor_id: vendor, wa_sender: sender }, { sort: '-created_date', limit: 1 })
            .catch(() => []);
          ord = (Array.isArray(open) && open[0]) || null;
        }
        if (ord) {
          try { await service.entities.Order.update(ord.id, { wa_tracking: wantsTrack }); } catch { /* best-effort */ }
          const ack = wantsTrack
            ? `Great — you'll get order updates here for ${ord.order_number}. ✅`
            : `Okay, we won't send further updates for ${ord.order_number}. Message us anytime to check on it.`;
          return Response.json({ reply: ack });
        }
        // No order to attach to → fall through to normal handling.
      }
    }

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

    // Echo guard: the store's OWN status-update messages carry the order
    // number, so if the bridge ever surfaces one back as inbound it would
    // trigger a status auto-reply — a second message for every status change.
    // If this incoming text matches one of our recent outbox messages, stay
    // silent; the customer already received it.
    try {
      const norm = (s: any) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const incoming = norm(message);
      if (incoming) {
        const recentSent = await service.entities.WhatsAppOutbox
          .filter({ vendor_id: vendor }, '-created_date', 40)
          .catch(() => []);
        if (Array.isArray(recentSent) && recentSent.some((r: any) => norm(r.text) === incoming)) {
          return Response.json({ reply: '' });
        }
      }
    } catch { /* best-effort — guard never blocks a genuine reply */ }

    const lower = message.toLowerCase();
    const symbol = config.currency_symbol || DEFAULTS.currency_symbol;
    const menuUrl = config.menu_url || '';
    const normalise = (value) => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const fmt = (amount) =>
      `${symbol} ${Number((Number(amount) || 0).toFixed(2)).toLocaleString('en-US')}`;

    // The price the customer actually pays for a discounted item.
    const discountedPrice = (item) => {
      const base = Number(item.base_price) || 0;
      if (!item.has_discount) return base;
      const value = Number(item.discount_value) || 0;
      const price = item.discount_type === 'fixed' ? base - value : base * (1 - value / 100);
      return Math.max(0, price);
    };

    const loadCategories = async () => {
      const rows = allRows(
        await service.entities.Category.filter(
          { vendor_id: vendor, is_active: true },
          { sort: 'sort_order', limit: 60 },
        ),
      );
      return rows.filter((row) => row?.name);
    };

    // ── CHAT ORDERING ─────────────────────────────────────────────────────
    // An open order session owns the conversation: a mid-order "2", "yes" or
    // item name must never be read as a keyword. The state machine answers and
    // places the order through createOrder once the customer confirms.
    const activeSession = await loadActiveSession(service, vendor, sender);
    if (activeSession) {
      const reply = await runOrdering({
        base44, service, vendor, sender, config, message,
        session: activeSession,
        itemRows: await loadAvailableItems(service, vendor),
        categoryRows: await loadCategories(),
        profile: await loadVendorProfile(service, vendor),
        fmt,
        menuUrl,
      });
      return Response.json({ reply });
    }

    // Keywords win over any order lookup: hours, location and a request for a
    // human are never order numbers.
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

    // MENU: naming a category lists that category's available items with live
    // prices; asking for the menu generally lists the categories instead.
    const categoryRows = await loadCategories();
    const spoken = normalise(message);
    const words = (value) => value.split(/[^a-z0-9]+/).filter(Boolean);
    const spokenWords = new Set(words(spoken));
    // "Burgers", "burgers" or "i want a burger" all reach the Burgers category.
    const categoryMatch = categoryRows.find((row) => {
      const name = normalise(row.name);
      if (!name) return false;
      if (spoken === name || (name.length >= 3 && spoken.includes(name))) return true;
      return words(name).some((word) => {
        const stem = word.endsWith('s') ? word.slice(0, -1) : word;
        return stem.length >= 4 && (spokenWords.has(word) || spokenWords.has(stem));
      });
    });

    if (categoryMatch) {
      const items = await service.entities.MenuItem.filter(
        { vendor_id: vendor, category_id: categoryMatch.id, is_available: true },
        { sort: 'sort_order', limit: 25 },
      );
      const itemRows = allRows(items).filter((row) => row?.name);
      if (!itemRows.length) {
        return Response.json({
          reply: cap(
            `${categoryMatch.name}: nothing available right now.${
              menuUrl ? ` Full menu: ${menuUrl}` : ''
            }`,
          ),
        });
      }
      const lines = itemRows.map((item) =>
        item.has_discount
          ? `${item.name} — ${fmt(discountedPrice(item))} (was ${fmt(item.base_price)})`
          : `${item.name} — ${fmt(item.base_price)}`,
      );
      const more = itemRows.length >= 25 && menuUrl ? `\n…and more. Full menu: ${menuUrl}` : '';
      return Response.json({
        reply: cap(`${categoryMatch.name}:\n${lines.join('\n')}${more}`),
      });
    }

    if (['menu', 'items', 'food'].some((word) => lower.includes(word))) {
      if (!categoryRows.length) {
        return Response.json({
          reply: menuUrl
            ? `Our full menu: ${menuUrl}`
            : 'Our menu is being updated — please check back soon.',
        });
      }
      const names = categoryRows.map((row) => row.name).join('\n');
      const tail = menuUrl
        ? `\n\nReply with a category name to see its items, or visit: ${menuUrl}`
        : '\n\nReply with a category name to see its items.';
      return Response.json({ reply: cap(`🍽️ Our menu categories:\n${names}${tail}`) });
    }

    // DEALS: everything currently discounted and available.
    if (
      ['deal', 'deals', 'offer', 'offers', 'discount', 'sale'].some((word) =>
        lower.includes(word),
      )
    ) {
      const deals = await service.entities.MenuItem.filter(
        { vendor_id: vendor, has_discount: true, is_available: true },
        { sort: 'sort_order', limit: 20 },
      );
      const dealRows = allRows(deals).filter((row) => row?.name);
      if (!dealRows.length) {
        return Response.json({
          reply: cap(`No active deals right now — check back soon!${menuUrl ? ` Menu: ${menuUrl}` : ''}`),
        });
      }
      const lines = dealRows.map(
        (item) => `${item.name} — ${fmt(discountedPrice(item))} (was ${fmt(item.base_price)})`,
      );
      return Response.json({ reply: cap(`🔥 Today's deals:\n${lines.join('\n')}`) });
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

    // START AN ORDER: an explicit request to order, or a quantity of an item,
    // opens a session instead of falling through to the status/greeting reply.
    // Placed before the recent-order fallback so "i want 2 zingers" from a
    // returning customer starts an order rather than repeating their last one.
    if (looksLikeOrderStart(message)) {
      const reply = await runOrdering({
        base44, service, vendor, sender, config, message,
        session: null,
        itemRows: await loadAvailableItems(service, vendor),
        categoryRows,
        profile: await loadVendorProfile(service, vendor),
        fmt,
        menuUrl,
      });
      return Response.json({ reply });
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