import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadPandagoConfig, maskPandagoConfig, isPandagoConfigReady, pandagoConfigProblem,
  getPandagoToken, invalidatePandagoToken, pandagoFee, pandagoTime, pandagoCreate,
  pandagoCancel, pandagoGet, applyPandagoUpdate, mapPandagoStatus,
  defaultPandagoAuthUrl, defaultPandagoApiBase,
} from '../../shared/pandago.ts';
import { isDeliveryFulfilment } from '../../shared/fulfilment.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';

// pandago (foodpanda delivery-as-a-service) — the vendor-facing control surface.
//
// Actions:
//   get_config      — the masked config (never the private key or callback secret)
//   save_config     — store credentials; any credential change clears the
//                     "passed Test connection" flag so it must be re-tested
//   test_connection — mint an OAuth token server-side and report pass/fail
//                     WITHOUT returning the token or the key
//   quote           — fee + pickup/delivery estimate for an order (no booking)
//   dispatch        — book the courier (creates a DeliveryDispatch)
//   cancel          — cancel a booked pandago delivery
//   sync            — pull the live state from pandago
//
// Dispatch is refused unless the config is active AND the last Test connection
// succeeded. Credentials never leave this function.

// The callback URL is registered in the pandago portal by their ops team, so
// it must be the stable published function host — never the browser's origin.
const PANDAGO_WEBHOOK_URL = 'https://orderzpk.base44.app/functions/pandagoWebhook';

const DIAL_CODES: Record<string, string> = {
  pk: '92', bd: '880', hk: '852', kh: '855', la: '856', mm: '95',
  my: '60', ph: '63', sg: '65', tw: '886',
};

// pandago validates phone numbers with libphonenumber, so they must be E.164.
function toE164(raw: any, region: string): string {
  let digits = String(raw || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  digits = digits.replace(/^00/, '');
  const code = DIAL_CODES[(region || 'pk').toLowerCase()] || '92';
  if (digits.startsWith('0')) return `+${code}${digits.slice(1)}`;
  if (digits.startsWith(code) && digits.length > code.length + 6) return `+${digits}`;
  return `+${code}${digits}`;
}

function itemsSummary(order: any): string {
  const parts = (order.items || []).slice(0, 12).map((it: any) => `${Number(it.quantity) || 1}x ${it.name || 'Item'}`);
  const text = `#${order.order_number} — ${parts.join(', ')}`;
  return text.length > 990 ? `${text.slice(0, 987)}...` : text;
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    if (!action) return Response.json({ error: 'action is required' }, { status: 400 });

    const vendorId = body?.vendor_id || user.id;
    if (user.role !== 'admin' && user.id !== vendorId) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }

    if (action === 'get_config') return await doGetConfig(base44, vendorId);
    if (action === 'save_config') return await doSaveConfig(base44, vendorId, body);
    if (action === 'test_connection') return await doTestConnection(base44, vendorId);
    if (action === 'quote') return await doQuote(base44, user, body);
    if (action === 'dispatch') return await doDispatch(base44, user, body);
    if (action === 'cancel') return await doCancel(base44, user, body);
    if (action === 'sync') return await doSync(base44, user, body);

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}

// ── CONFIG ─────────────────────────────────────────────────────────────────
async function doGetConfig(base44: any, vendorId: string) {
  const config = await loadPandagoConfig(base44, vendorId);
  return Response.json({
    ok: true,
    action: 'get_config',
    config: maskPandagoConfig(config),
    webhook_url: PANDAGO_WEBHOOK_URL,
    defaults: {
      sandbox_auth_url: defaultPandagoAuthUrl('sandbox'),
      production_auth_url: defaultPandagoAuthUrl('production'),
      sandbox_api_base: defaultPandagoApiBase('sandbox', config?.region || 'pk'),
      production_api_base: defaultPandagoApiBase('production', config?.region || 'pk'),
    },
  });
}

async function doSaveConfig(base44: any, vendorId: string, body: any) {
  const existing = await loadPandagoConfig(base44, vendorId);
  const text = (v: any) => (typeof v === 'string' ? v.trim() : '');

  const region = (text(body.region) || existing?.region || 'pk').toLowerCase();
  const environment = body.environment === 'production' ? 'production' : 'sandbox';

  const patch: any = {
    vendor_id: vendorId,
    partner: 'pandago',
    client_id: text(body.client_id),
    key_id: text(body.key_id),
    scope: text(body.scope),
    region,
    environment,
    auth_url: text(body.auth_url) || defaultPandagoAuthUrl(environment),
    api_base_url: (text(body.api_base_url) || defaultPandagoApiBase(environment, region)).replace(/\/+$/, ''),
    is_active: body.is_active === true,
  };

  // A blank private key means "keep the one already saved" — it is never sent
  // to the browser, so the form cannot round-trip it.
  const suppliedKey = typeof body.private_key === 'string' ? body.private_key.trim() : '';
  if (suppliedKey) {
    if (!/BEGIN [A-Z ]*PRIVATE KEY/.test(suppliedKey)) {
      return Response.json({ error: 'The private key must be a PEM file (BEGIN … PRIVATE KEY … END)' }, { status: 400 });
    }
    patch.private_key = suppliedKey;
  } else if (!existing?.private_key) {
    return Response.json({ error: 'The private key is required' }, { status: 400 });
  }

  const suppliedSecret = typeof body.callback_secret === 'string' ? body.callback_secret.trim() : '';
  if (suppliedSecret) patch.callback_secret = suppliedSecret;

  // Any change to what the token is minted from invalidates the last test.
  const credentialsChanged = !existing
    || patch.client_id !== (existing.client_id || '')
    || patch.key_id !== (existing.key_id || '')
    || patch.scope !== (existing.scope || '')
    || patch.auth_url !== (existing.auth_url || '')
    || !!patch.private_key;
  if (credentialsChanged) {
    patch.last_test_ok = false;
    patch.last_test_error = '';
  }

  if (existing) {
    await base44.entities.DeliveryPartnerConfig.update(existing.id, patch);
  } else {
    await base44.entities.DeliveryPartnerConfig.create(patch);
  }

  const saved = await loadPandagoConfig(base44, vendorId);
  return Response.json({
    ok: true,
    action: 'save_config',
    config: maskPandagoConfig(saved),
    webhook_url: PANDAGO_WEBHOOK_URL,
    retest_required: credentialsChanged,
  });
}

async function doTestConnection(base44: any, vendorId: string) {
  const config = await loadPandagoConfig(base44, vendorId);
  if (!config) return Response.json({ error: 'Save your pandago credentials first' }, { status: 400 });
  if (!config.client_id || !config.key_id || !config.private_key) {
    return Response.json({ error: 'ClientID, KeyID and the private key are required' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  try {
    invalidatePandagoToken(config);
    await getPandagoToken(config, { force: true });
    await base44.entities.DeliveryPartnerConfig.update(config.id, {
      last_test_ok: true,
      last_test_at: nowIso,
      last_test_error: '',
    });
    const fresh = await loadPandagoConfig(base44, vendorId);
    return Response.json({
      ok: true,
      action: 'test_connection',
      message: `Connected to pandago (${config.environment || 'sandbox'})`,
      config: maskPandagoConfig(fresh),
    });
  } catch (e: any) {
    const message = String(e?.message || 'pandago authentication failed').slice(0, 300);
    await base44.entities.DeliveryPartnerConfig.update(config.id, {
      last_test_ok: false,
      last_test_at: nowIso,
      last_test_error: message,
    }).catch(() => {});
    return Response.json({ error: message }, { status: 400 });
  }
}

// ── ORDER CONTEXT ──────────────────────────────────────────────────────────
// Sender = the store's registered location; recipient = the customer's drop-off.
// pandago needs coordinates on both sides (the sender pin is what finds the
// matching outlet), so a missing pin is a real error, not a fallback.
async function buildPayload(base44: any, order: any, region: string) {
  const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }).catch(() => []);
  const profile = profiles && profiles.length ? profiles[0] : null;
  const storeLoc = profile?.vendor_location || {};
  const storeLat = Number(storeLoc.lat);
  const storeLng = Number(storeLoc.lng);
  if (!Number.isFinite(storeLat) || !Number.isFinite(storeLng)) {
    return { error: 'Set your store location (map pin) in Store Settings before dispatching with pandago' };
  }

  const dropAddress = String(order.customer_address || '').trim();
  const dropLat = Number(order.delivery_location?.lat);
  const dropLng = Number(order.delivery_location?.lng);
  if (!dropAddress) return { error: 'This order has no delivery address' };
  if (!Number.isFinite(dropLat) || !Number.isFinite(dropLng)) {
    return { error: 'This order has no delivery map pin — the customer needs to drop a pin so a courier can be found' };
  }

  const customerPhone = toE164(order.customer_phone, region);
  if (!customerPhone) return { error: 'This order has no customer phone number, which pandago requires' };

  const storePhone = toE164(profile?.vendor_phone, region);
  const currency = profile?.vendor_currency || 'PKR';
  const total = round2(order.total_amount);

  const sender = {
    name: profile?.vendor_store_name || 'Store',
    phone_number: storePhone || customerPhone,
    location: {
      address: String(storeLoc.address || profile?.vendor_store_name || '').slice(0, 255) || 'Store',
      latitude: storeLat,
      longitude: storeLng,
    },
    notes: `Order #${order.order_number}`.slice(0, 2048),
  };
  const recipient = {
    name: (order.customer_name || 'Customer').slice(0, 255),
    phone_number: customerPhone,
    location: {
      address: dropAddress.slice(0, 255),
      latitude: dropLat,
      longitude: dropLng,
    },
  };

  return {
    order, profile, currency, total,
    estimate: {
      sender,
      recipient,
      amount: total,
      description: itemsSummary(order),
    },
    create: {
      client_order_id: order.id,
      sender,
      recipient,
      amount: total,
      description: itemsSummary(order),
      payment_method: order.payment_status === 'paid' ? 'PAID' : 'CASH_ON_DELIVERY',
      currency_code: currency,
      integrator: 'orderz',
      pickup_tasks: { pickup_code: String(order.order_number || order.id).slice(0, 30) },
      products: (order.items || []).slice(0, 50).map((it: any, i: number) => ({
        name: String(it.name || 'Item').slice(0, 255),
        external_id: String(it.menu_item_id || it.line_id || `line-${i + 1}`),
        price_amount: Math.round(round2(it.price) * 100),
      })),
    },
  };
}

// ── QUOTE ──────────────────────────────────────────────────────────────────
async function doQuote(base44: any, user: any, body: any) {
  const order = await fetchOrder(base44, user, body?.order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === 'cancelled') return Response.json({ error: 'This order is cancelled' }, { status: 400 });
  if (!isDeliveryFulfilment(order)) return Response.json({ error: 'This is not a delivery order' }, { status: 400 });

  const config = await loadPandagoConfig(base44, order.vendor_id);
  if (!isPandagoConfigReady(config)) {
    return Response.json({ error: pandagoConfigProblem(config) || 'pandago is not connected' }, { status: 400 });
  }

  const built: any = await buildPayload(base44, order, config.region || 'pk');
  if (built.error) return Response.json({ error: built.error }, { status: 400 });

  const [feeRes, timeRes] = await Promise.allSettled([
    pandagoFee(config, built.estimate),
    pandagoTime(config, built.estimate),
  ]);
  if (feeRes.status === 'rejected') {
    return Response.json({ error: `pandago could not price this delivery: ${feeRes.reason?.message || 'unknown error'}` }, { status: 502 });
  }

  const fee = round2(feeRes.value?.estimated_delivery_fee);
  const time = timeRes.status === 'fulfilled' ? timeRes.value : {};

  return Response.json({
    ok: true,
    action: 'quote',
    fee,
    currency: built.currency,
    estimated_pickup_time: time?.estimated_pickup_time || null,
    estimated_delivery_time: time?.estimated_delivery_time || null,
    delivery_duration: time?.delivery_duration || null,
  });
}

// ── DISPATCH ───────────────────────────────────────────────────────────────
async function doDispatch(base44: any, user: any, body: any) {
  const order = await fetchOrder(base44, user, body?.order_id);
  if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });
  if (order.status === 'cancelled') return Response.json({ error: 'This order is cancelled' }, { status: 400 });
  if (!isDeliveryFulfilment(order)) return Response.json({ error: 'This is not a delivery order' }, { status: 400 });

  const config = await loadPandagoConfig(base44, order.vendor_id);
  if (!isPandagoConfigReady(config)) {
    return Response.json({ error: pandagoConfigProblem(config) || 'pandago is not connected' }, { status: 400 });
  }

  const existing = await base44.entities.DeliveryDispatch.filter({
    order_id: order.id, partner: 'pandago',
  }).catch(() => []);
  const live = (existing || []).find((d: any) => !['cancelled', 'failed', 'delivered'].includes(d.status));
  if (live) {
    return Response.json({ error: 'This order already has a live pandago delivery', dispatch_id: live.id }, { status: 400 });
  }

  const built: any = await buildPayload(base44, order, config.region || 'pk');
  if (built.error) return Response.json({ error: built.error }, { status: 400 });

  let created: any;
  try {
    created = await pandagoCreate(config, built.create);
  } catch (e: any) {
    return Response.json({ error: `pandago could not book a courier: ${e?.message || 'unknown error'}` }, { status: 502 });
  }

  const status = mapPandagoStatus(created?.status);
  const quoteFee = body?.quoted_fee != null ? round2(body.quoted_fee) : null;
  const partnerFee = created?.delivery_fee != null ? round2(created.delivery_fee) : quoteFee;

  const record: any = {
    vendor_id: order.vendor_id,
    order_id: order.id,
    order_number: order.order_number,
    partner: 'pandago',
    external_delivery_id: created?.order_id || '',
    partner_status: created?.status || '',
    status,
    tracking_url: created?.tracking_link || '',
    quote_amount: quoteFee,
    final_amount: partnerFee,
    partner_fee: partnerFee || 0,
    fee_currency: built.currency,
    pickup_address: built.estimate.sender.location.address,
    dropoff_address: built.estimate.recipient.location.address,
    customer_name: order.customer_name || '',
    customer_phone: order.customer_phone || '',
    cash_on_delivery_amount: built.create.payment_method === 'CASH_ON_DELIVERY' ? built.total : 0,
    estimated_pickup_time: created?.timeline?.estimated_pickup_time || null,
    estimated_delivery_time: created?.timeline?.estimated_delivery_time || null,
    driver_info: created?.driver ? { name: created.driver.name || null, phone: created.driver.phone_number || null } : undefined,
    callback_at: Number(created?.updated_at) || Math.floor(Date.now() / 1000),
    error_message: '',
  };

  const dispatch = await base44.entities.DeliveryDispatch.create(record);

  return Response.json({
    ok: true,
    action: 'dispatch',
    dispatch_id: dispatch.id,
    external_delivery_id: record.external_delivery_id,
    tracking_url: record.tracking_url || null,
    status,
    partner_status: record.partner_status,
    fee: partnerFee,
    currency: built.currency,
  });
}

// ── CANCEL ─────────────────────────────────────────────────────────────────
async function fetchDispatch(base44: any, user: any, dispatchId: string) {
  if (!dispatchId) return null;
  const rows = await base44.entities.DeliveryDispatch.filter({ id: dispatchId }).catch(() => []);
  const dispatch = rows && rows.length ? rows[0] : null;
  if (!dispatch) return null;
  if (user.role !== 'admin' && dispatch.vendor_id !== user.id) return null;
  return dispatch;
}

async function doCancel(base44: any, user: any, body: any) {
  const dispatch = await fetchDispatch(base44, user, body?.dispatch_id);
  if (!dispatch) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
  if (dispatch.partner !== 'pandago') return Response.json({ error: 'Not a pandago dispatch' }, { status: 400 });
  if (!dispatch.external_delivery_id) return Response.json({ error: 'This dispatch has no pandago order' }, { status: 400 });

  const config = await loadPandagoConfig(base44, dispatch.vendor_id);
  if (!config) return Response.json({ error: 'pandago is not connected for this store' }, { status: 400 });

  const reason = String(body?.reason || 'MISTAKE_ERROR');
  try {
    await pandagoCancel(config, dispatch.external_delivery_id, reason);
  } catch (e: any) {
    return Response.json({ error: `pandago could not cancel: ${e?.message || 'unknown error'}` }, { status: 502 });
  }

  await base44.entities.DeliveryDispatch.update(dispatch.id, {
    status: 'cancelled',
    partner_status: 'CANCELLED',
    error_message: `Cancelled by the store (${reason})`,
    callback_at: Math.floor(Date.now() / 1000),
  });

  const orders = await base44.entities.Order.filter({ id: dispatch.order_id }).catch(() => []);
  const order = orders && orders.length ? orders[0] : null;
  if (order && order.status === 'out_for_delivery') {
    await setOrderStatus({
      base44, order, toStatus: 'ready',
      actor: { name: 'pandago', type: 'partner' }, reason: 'pandago delivery cancelled', force: true,
    }).catch(() => {});
  }

  return Response.json({ ok: true, action: 'cancel' });
}

// ── SYNC ───────────────────────────────────────────────────────────────────
async function doSync(base44: any, user: any, body: any) {
  const dispatch = await fetchDispatch(base44, user, body?.dispatch_id);
  if (!dispatch) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
  if (dispatch.partner !== 'pandago' || !dispatch.external_delivery_id) {
    return Response.json({ error: 'This dispatch has no pandago order' }, { status: 400 });
  }

  const config = await loadPandagoConfig(base44, dispatch.vendor_id);
  if (!config) return Response.json({ error: 'pandago is not connected for this store' }, { status: 400 });

  let live: any;
  try {
    live = await pandagoGet(config, dispatch.external_delivery_id);
  } catch (e: any) {
    return Response.json({ error: `pandago could not be reached: ${e?.message || 'unknown error'}` }, { status: 502 });
  }

  const updates = await applyPandagoUpdate(base44, dispatch, live);
  return Response.json({ ok: true, action: 'sync', status: updates.status, partner_status: updates.partner_status });
}