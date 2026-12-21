// Shared pandago (foodpanda / Delivery Hero On-Demand Rider) client.
//
// One place for everything both the managePandago function and the
// pandagoWebhook function need: credential lookup, OAuth token minting and
// caching, the ODR API calls, status mapping and callback signature
// verification. Never duplicated between the two functions.
//
// The API contract is the public On-Demand Rider API (v1.1.1):
//   POST   {auth_url}/oauth2/token            client_assertion JWT (RS256, kid)
//   POST   {api_base}/api/v1/orders/fee       fee estimate
//   POST   {api_base}/api/v1/orders/time      pickup / delivery estimate
//   POST   {api_base}/api/v1/orders           create an order (books a courier)
//   GET    {api_base}/api/v1/orders/{id}      read the live state
//   DELETE {api_base}/api/v1/orders/{id}      cancel (body: { reason })
//   POST   <callback_url>                     status pushes, X-Signature-SHA256
//
// SECURITY: the private key and the access token NEVER leave this module —
// no function returns them and nothing logs them.

import { setOrderStatus } from './orderStatusWriter.ts';

export const PANDAGO_TOKEN_PATH = '/oauth2/token';
export const PANDAGO_API_PREFIX = '/api/v1';
export const PANDAGO_AUDIENCE = 'https://sts.deliveryhero.io';
export const PANDAGO_SANDBOX_AUTH = 'https://sts-asia-st.deliveryhero.io';
export const PANDAGO_PROD_AUTH = 'https://sts-asia.deliveryhero.io';

// pandago cancel reasons the API accepts (a subset of the full list — these
// are the ones a vendor actually initiates).
export const PANDAGO_CANCEL_REASONS = ['MISTAKE_ERROR', 'DELIVERY_ETA_TOO_LONG', 'REASON_UNKNOWN'];

// Token cache keyed `${vendor_id}|${environment}|${client_id}`. Tokens are
// short-lived; the cache only avoids a token round-trip per API call.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

export function defaultPandagoAuthUrl(environment: string): string {
  return environment === 'production' ? PANDAGO_PROD_AUTH : PANDAGO_SANDBOX_AUTH;
}

// Hosts are per brand + country; the vendor can override the whole base in
// settings, this is only the sensible default for the common markets.
export function defaultPandagoApiBase(environment: string, region: string): string {
  const country = (region || 'pk').toLowerCase();
  if (environment === 'production') {
    const host = country === 'pk' ? 'pandago-api-apso.deliveryhero.io' : 'pandago-api-apse.deliveryhero.io';
    return `https://${host}/${country}`;
  }
  return `https://pandago-api-sandbox.deliveryhero.io/${country}`;
}

// A config can only be used once the vendor has saved credentials AND the
// last Test connection actually minted a token.
export function isPandagoConfigReady(config: any): boolean {
  return !!config
    && config.is_active === true
    && config.last_test_ok === true
    && !!config.client_id
    && !!config.key_id
    && !!config.private_key;
}

// Human explanation of what is missing — shown in the UI, never a secret.
export function pandagoConfigProblem(config: any): string {
  if (!config) return 'Pandago is not set up for this store';
  if (!config.client_id || !config.key_id || !config.private_key) return 'Pandago credentials are incomplete';
  if (config.is_active !== true) return 'Pandago is switched off for this store';
  if (config.last_test_ok !== true) return 'Pandago has not passed Test connection yet';
  return '';
}

// Load the vendor's pandago DeliveryPartnerConfig. `base44` may be a
// user-scoped client (RLS gates it to the owner) or the service role.
export async function loadPandagoConfig(base44: any, vendorId: string): Promise<any> {
  if (!vendorId) return null;
  try {
    const rows = await base44.entities.DeliveryPartnerConfig.filter({ vendor_id: vendorId, partner: 'pandago' });
    return rows && rows.length ? rows[0] : null;
  } catch {
    return null;
  }
}

// The client-safe view of a config: no private_key, no callback_secret, no
// token. This is the ONLY shape a backend function may return to a browser.
export function maskPandagoConfig(config: any) {
  return {
    exists: !!config,
    client_id: config?.client_id || '',
    key_id: config?.key_id || '',
    scope: config?.scope || '',
    region: config?.region || 'pk',
    environment: config?.environment || 'sandbox',
    auth_url: config?.auth_url || defaultPandagoAuthUrl(config?.environment),
    api_base_url: config?.api_base_url || defaultPandagoApiBase(config?.environment, config?.region),
    is_active: config?.is_active === true,
    has_private_key: !!config?.private_key,
    has_callback_secret: !!config?.callback_secret,
    last_test_ok: config?.last_test_ok === true,
    last_test_at: config?.last_test_at || null,
    last_test_error: config?.last_test_error || '',
    ready: isPandagoConfigReady(config),
    problem: pandagoConfigProblem(config),
  };
}

// ── OAuth ──────────────────────────────────────────────────────────────────

function cacheKey(config: any): string {
  return `${config.vendor_id}|${config.environment || 'sandbox'}|${config.client_id}`;
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlFromText(text: string): string {
  return base64UrlFromBytes(new TextEncoder().encode(text));
}

function pemBodyToDer(pem: string): Uint8Array {
  const body = String(pem || '')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(body);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return der;
}

// DER length encoding (definite, short or long form).
function derLength(len: number): number[] {
  if (len < 0x80) return [len];
  const bytes: number[] = [];
  let n = len;
  while (n > 0) { bytes.unshift(n & 0xff); n >>= 8; }
  return [0x80 | bytes.length, ...bytes];
}

// openssl genrsa (the command pandago's own guide gives) emits PKCS#1
// ("BEGIN RSA PRIVATE KEY"), which Web Crypto will not import. Wrap it in the
// PKCS#8 envelope so either format works.
function pkcs1ToPkcs8(pkcs1: Uint8Array): Uint8Array {
  const rsaAlgorithmId = [
    0x30, 0x0d,
    0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01,
    0x05, 0x00,
  ];
  const version = [0x02, 0x01, 0x00];
  const octetString = [0x04, ...derLength(pkcs1.length), ...Array.from(pkcs1)];
  const inner = [...version, ...rsaAlgorithmId, ...octetString];
  return new Uint8Array([0x30, ...derLength(inner.length), ...inner]);
}

function privateKeyDer(pem: string): Uint8Array {
  const der = pemBodyToDer(pem);
  return /BEGIN RSA PRIVATE KEY/.test(pem) ? pkcs1ToPkcs8(der) : der;
}

async function signClientAssertion(config: any): Promise<string> {
  const header = { alg: 'RS256', typ: 'JWT', kid: config.key_id };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: config.client_id,
    sub: config.client_id,
    jti: crypto.randomUUID(),
    exp: now + 300,
    aud: PANDAGO_AUDIENCE,
  };
  const signingInput = `${base64UrlFromText(JSON.stringify(header))}.${base64UrlFromText(JSON.stringify(payload))}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    privateKeyDer(config.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlFromBytes(new Uint8Array(signature))}`;
}

function authUrlOf(config: any): string {
  const base = (config.auth_url || defaultPandagoAuthUrl(config.environment)).replace(/\/+$/, '');
  return base;
}

function apiBaseOf(config: any): string {
  const base = (config.api_base_url || defaultPandagoApiBase(config.environment, config.region)).replace(/\/+$/, '');
  return base.replace(/\/api\/v1$/, '');
}

function apiError(data: any, status: number): string {
  const raw = data?.message || data?.error_description || data?.error || '';
  const first = String(raw).split('\n').map((s: string) => s.trim()).filter(Boolean).join(' ');
  return first || `pandago API error (${status})`;
}

export async function getPandagoToken(config: any, opts: { force?: boolean } = {}): Promise<string> {
  const key = cacheKey(config);
  const cached = tokenCache.get(key);
  if (!opts.force && cached && cached.expiresAt > Date.now() + 30 * 1000) return cached.token;

  const assertion = await signClientAssertion(config);
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.client_id,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion,
    scope: config.scope || '',
  } as any);

  const res = await fetch(`${authUrlOf(config)}${PANDAGO_TOKEN_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(apiError(data, res.status) || 'pandago authentication failed — check the ClientID, KeyID, scope and private key');
  }
  const expiresInMs = (Number(data.expires_in) || 3600) * 1000;
  tokenCache.set(key, { token: data.access_token, expiresAt: Date.now() + expiresInMs - 60 * 1000 });
  return data.access_token;
}

export function invalidatePandagoToken(config: any) {
  tokenCache.delete(cacheKey(config));
}

// Any ODR API call. A 401 means the cached token died early — mint a fresh
// one and retry exactly once.
export async function pandagoApi(config: any, method: string, path: string, body?: any): Promise<any> {
  const url = `${apiBaseOf(config)}${PANDAGO_API_PREFIX}${path}`;
  const send = async (force: boolean) => {
    const token = await getPandagoToken(config, { force });
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };

  let { res, data } = await send(false);
  if (res.status === 401) {
    invalidatePandagoToken(config);
    ({ res, data } = await send(true));
  }
  if (!res.ok) throw new Error(apiError(data, res.status));
  return data;
}

// ── Endpoints ──────────────────────────────────────────────────────────────

export async function pandagoFee(config: any, payload: any): Promise<any> {
  return pandagoApi(config, 'POST', '/orders/fee', payload);
}

export async function pandagoTime(config: any, payload: any): Promise<any> {
  return pandagoApi(config, 'POST', '/orders/time', payload);
}

export async function pandagoCreate(config: any, payload: any): Promise<any> {
  return pandagoApi(config, 'POST', '/orders', payload);
}

export async function pandagoGet(config: any, orderId: string): Promise<any> {
  return pandagoApi(config, 'GET', `/orders/${encodeURIComponent(orderId)}`);
}

export async function pandagoCancel(config: any, orderId: string, reason: string): Promise<any> {
  const safeReason = PANDAGO_CANCEL_REASONS.includes(reason) ? reason : 'REASON_UNKNOWN';
  return pandagoApi(config, 'DELETE', `/orders/${encodeURIComponent(orderId)}`, { reason: safeReason });
}

// ── Status mapping ─────────────────────────────────────────────────────────

// pandago status -> DeliveryDispatch.status (the app's own vocabulary).
export function mapPandagoStatus(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'NEW':
    case 'RECEIVED':
    case 'WAITING_FOR_TRANSPORT': return 'dispatched';
    case 'ASSIGNED_TO_TRANSPORT':
    case 'COURIER_ACCEPTED_DELIVERY':
    case 'NEAR_VENDOR': return 'driver_assigned';
    case 'PICKED_UP':
    case 'COURIER_LEFT_VENDOR': return 'picked_up';
    case 'NEAR_CUSTOMER':
    case 'DELAYED': return 'in_transit';
    case 'DELIVERED': return 'delivered';
    case 'CANCELLED': return 'cancelled';
    case 'RETURNED_TO_VENDOR': return 'failed';
    default: return 'dispatched';
  }
}

// The order status a pandago status implies, or null for "leave the order".
function orderStatusForPandago(status: string): string | null {
  switch (String(status || '').toUpperCase()) {
    case 'PICKED_UP':
    case 'COURIER_LEFT_VENDOR':
    case 'NEAR_CUSTOMER':
    case 'DELAYED': return 'out_for_delivery';
    case 'DELIVERED': return 'delivered';
    default: return null;
  }
}

// Verify a pandago callback: hexadecimal HMAC-SHA256 of the raw request body,
// keyed with the shared callback secret, sent as X-Signature-SHA256.
export async function verifyPandagoSignature(rawBody: string, signature: string, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  const hex = Array.from(new Uint8Array(mac)).map((b: number) => b.toString(16).padStart(2, '0')).join('');
  return hex === String(signature).trim().toLowerCase();
}

// Apply a pandago order payload (callback body or GET response) to a
// DeliveryDispatch and drive the Order side effects. Order side effects fire
// only on a status TRANSITION, so a replayed callback changes nothing twice.
export async function applyPandagoUpdate(base44: any, dispatch: any, payload: any): Promise<any> {
  const prevStatus = dispatch.status;
  const rawStatus = String(payload?.status || '').toUpperCase();
  const newStatus = mapPandagoStatus(rawStatus);
  const nowIso = new Date().toISOString();
  const callbackAt = Number(payload?.updated_at) || Math.floor(Date.now() / 1000);

  const updates: any = { status: newStatus, callback_at: callbackAt };
  if (rawStatus) updates.partner_status = rawStatus;
  if (payload?.tracking_link) updates.tracking_url = payload.tracking_link;
  if (payload?.delivery_fee != null) {
    updates.partner_fee = Number(payload.delivery_fee) || 0;
    updates.final_amount = updates.partner_fee;
  }
  if (payload?.timeline?.estimated_pickup_time) updates.estimated_pickup_time = payload.timeline.estimated_pickup_time;
  if (payload?.timeline?.estimated_delivery_time) updates.estimated_delivery_time = payload.timeline.estimated_delivery_time;
  if (payload?.driver) {
    updates.driver_info = {
      name: payload.driver.name || null,
      phone: payload.driver.phone_number || null,
    };
    const loc = payload.driver.location;
    if (loc?.latitude && loc?.longitude) {
      updates.driver_location = { lat: Number(loc.latitude), lng: Number(loc.longitude), updated_at: nowIso };
    }
  }
  if (newStatus === 'delivered') updates.actual_delivery_time = nowIso;
  if (newStatus === 'picked_up') updates.actual_pickup_time = nowIso;
  if (newStatus === 'cancelled') {
    updates.error_message = payload?.cancellation
      ? `pandago cancelled: ${payload.cancellation.reason || 'unknown'} (${payload.cancellation.source || 'unknown'})`
      : 'pandago cancelled the delivery';
  }
  if (newStatus === 'failed') {
    updates.error_message = 'pandago returned the order to the store';
  }

  await base44.entities.DeliveryDispatch.update(dispatch.id, updates);

  if (newStatus === prevStatus) return updates;

  const orders = await base44.entities.Order.filter({ id: dispatch.order_id }).catch(() => []);
  const order = orders && orders.length ? orders[0] : null;
  if (!order) return updates;

  const courier = { name: 'pandago', type: 'partner' as const };
  const implied = orderStatusForPandago(rawStatus);

  if (implied === 'out_for_delivery' && order.status !== 'delivered' && order.status !== 'cancelled') {
    await setOrderStatus({ base44, order, toStatus: 'out_for_delivery', actor: courier, reason: 'pandago courier picked up', force: true });
  } else if (implied === 'delivered' && order.status !== 'cancelled') {
    await setOrderStatus({ base44, order, toStatus: 'delivered', actor: courier, reason: 'pandago courier delivered', force: true });
  } else if (newStatus === 'cancelled' && order.status === 'out_for_delivery') {
    // Nothing was delivered: the food is back with the store, ready to be
    // handed to an in-house rider.
    await setOrderStatus({ base44, order, toStatus: 'ready', actor: courier, reason: 'pandago delivery cancelled', force: true });
  } else if (newStatus === 'failed' && order.status !== 'cancelled' && order.status !== 'delivered') {
    await setOrderStatus({ base44, order, toStatus: 'ready', patch: { has_issues: true }, actor: courier, reason: 'pandago dispatch failed', force: true });
    await base44.entities.OrderIssue.create({
      vendor_id: order.vendor_id,
      order_id: order.id,
      order_number: order.order_number,
      type: 'delivery_problem',
      note: 'pandago returned the order to the store',
      actor_id: null,
      actor_name: 'pandago',
      created_at: nowIso,
      is_resolved: false,
    }).catch(() => {});
  }

  return updates;
}