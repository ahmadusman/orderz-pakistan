// Shared Uber Direct (delivery-as-a-service) client.
//
// One place for everything both the manageUberDelivery function and the
// uberDirectWebhook function need: credential lookup, OAuth token caching,
// the v1 Deliveries API calls, fee conversion, status mapping and webhook
// signature verification. Never duplicated between the two functions.

import { setOrderStatus } from './orderStatusWriter.ts';
import { releaseInHouseDispatch } from './riderMirror.ts';

export const UBER_AUTH_URL = 'https://auth.uber.com/oauth/v2/token';
export const UBER_API_BASE = 'https://api.uber.com';
export const UBER_TOKEN_SCOPE = 'eats.deliveries';

// In-memory token cache keyed `${vendor_id}|${environment}`. Uber tokens last
// 30 days; the cache just avoids a token round-trip on every call.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

// A config is usable when it is active AND has all three credentials:
// api_key = client id, api_secret = client secret, developer_id = customer id
// (all three come from the Uber Direct portal).
export function isUberConfigActive(config: any): boolean {
  return !!config
    && config.is_active === true
    && !!config.developer_id
    && !!config.api_key
    && !!config.api_secret;
}

// Load the vendor's uber_direct DeliveryPartnerConfig. `base44` may be a
// user-scoped client (RLS gates it to the owner) or the service role.
export async function loadUberConfig(base44: any, vendorId: string): Promise<any> {
  if (!vendorId) return null;
  try {
    const rows = await base44.entities.DeliveryPartnerConfig.filter({
      vendor_id: vendorId,
      partner: 'uber_direct',
    });
    return rows && rows.length ? rows[0] : null;
  } catch {
    return null;
  }
}

export async function getUberAccessToken(config: any): Promise<string> {
  const key = `${config.vendor_id}|${config.environment || 'sandbox'}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60 * 1000) return cached.token;

  const res = await fetch(UBER_AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.api_key,
      client_secret: config.api_secret,
      grant_type: 'client_credentials',
      scope: UBER_TOKEN_SCOPE,
    } as any),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data?.error_description || data?.error?.message || 'Uber authentication failed — check your Uber Direct credentials');
  }
  const expiresInMs = (Number(data.expires_in) || 2592000) * 1000;
  tokenCache.set(key, { token: data.access_token, expiresAt: Date.now() + expiresInMs - 5 * 60 * 1000 });
  return data.access_token;
}

// Any v1 Uber Direct API call. Paths are customer-scoped
// (e.g. /v1/customers/<customer_id>/deliveries) — build them with customerPath().
export async function uberApi(config: any, method: string, path: string, body?: any): Promise<any> {
  const token = await getUberAccessToken(config);
  const res = await fetch(`${UBER_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error?.message || `Uber API error (${res.status})`);
  }
  return data;
}

export function customerPath(config: any): string {
  return `/v1/customers/${config.developer_id}`;
}

// Uber returns fees in minor units (558 = $5.58). Uber Direct markets
// (US/CA) are all 2-decimal currencies.
export function feeToMajor(minorUnits: any, currency?: string): number {
  return Math.round(Number(minorUnits) || 0) / 100;
}

// Request a delivery quote. Addresses are the raw text addresses; Uber accepts
// them inside a JSON-stringified detailed-address object (components optional
// when coordinates are supplied on delivery creation).
export async function requestUberQuote(config: any, pickupAddress: string, dropoffAddress: string): Promise<any> {
  const detailed = (text: string) => JSON.stringify({
    street_address: [text || ''],
    state: '',
    city: '',
    zip_code: '',
    country: '',
  });
  const quote = await uberApi(config, 'POST', `${customerPath(config)}/delivery_quotes`, {
    pickup_address: detailed(pickupAddress),
    dropoff_address: detailed(dropoffAddress),
  });
  return {
    quoteId: quote.id,
    fee: feeToMajor(quote.fee, quote.currency),
    currency: quote.currency,
    expiresAt: quote.expires, // ISO timestamp — the quote's hard expiry
    pickupEta: quote.dropoff_eta ? quote.dropoff_eta : null,
  };
}

// Map an Uber delivery status onto the DeliveryDispatch status enum.
// pending/pickup = courier assigned & moving to pickup; pickup_complete =
// picked up; dropoff = in transit. canceled/returned = the delivery failed.
export function mapUberStatus(uberStatus: string): string {
  switch (uberStatus) {
    case 'pending': return 'dispatched';
    case 'pickup': return 'driver_assigned';
    case 'pickup_complete': return 'picked_up';
    case 'dropoff': return 'in_transit';
    case 'delivered': return 'delivered';
    case 'canceled':
    case 'returned': return 'failed';
    default: return 'dispatched';
  }
}

// Verify an Uber webhook: hexadecimal HMAC-SHA256 of the raw request body,
// keyed with the client secret. Uber sends the signature in X-Uber-Signature.
export async function verifyUberSignature(rawBody: string, signature: string, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  const hex = Array.from(new Uint8Array(mac)).map((b: number) => b.toString(16).padStart(2, '0')).join('');
  return hex === String(signature).toLowerCase();
}

// Apply a fresh Uber delivery payload (webhook data or GET response) to a
// DeliveryDispatch record and drive the Order side effects. `base44` is the
// client the caller holds (service role for webhooks, user client for sync).
// Order side effects fire only on status TRANSITIONS so replayed webhooks are
// idempotent.
export async function applyDeliveryUpdate(base44: any, dispatch: any, delivery: any): Promise<any> {
  const prevStatus = dispatch.status;
  const newStatus = mapUberStatus(delivery?.status);
  const nowIso = new Date().toISOString();

  const updates: any = { status: newStatus };
  if (delivery?.tracking_url) updates.tracking_url = delivery.tracking_url;
  if (delivery?.fee != null) {
    updates.partner_fee = feeToMajor(delivery.fee, delivery.currency);
    updates.final_amount = updates.partner_fee;
  }
  if (delivery?.currency) updates.fee_currency = delivery.currency;

  const courier = delivery?.courier;
  if (courier) {
    updates.driver_info = {
      name: courier.name || null,
      phone: courier.phone_number || (courier.public_phone_info && courier.public_phone_info.phone_number) || null,
      photo_url: courier.img_href || null,
      vehicle_type: courier.vehicle_type || null,
      vehicle_color: courier.vehicle_color || null,
      license_plate: courier.vehicle_license_plate || null,
    };
    if (courier.location && (courier.location.lat || courier.location.lng)) {
      updates.driver_location = { lat: courier.location.lat, lng: courier.location.lng, updated_at: nowIso };
    }
  }
  if (newStatus === 'delivered') updates.actual_delivery_time = nowIso;
  if (newStatus === 'picked_up') updates.actual_pickup_time = nowIso;

  // A canceled/returned delivery is billed by Uber: record what the vendor is
  // charged on its own line, plus the failure reason, and surface the failure
  // as an OrderIssue so existing issue/alert surfaces pick it up.
  if (newStatus === 'failed') {
    if (delivery?.fee != null) updates.partner_cancellation_fee = feeToMajor(delivery.fee, delivery.currency);
    updates.error_message = delivery?.undeliverable_reason
      || delivery?.failure_reason
      || `Uber delivery was ${delivery?.status || 'cancelled'}`;
  }

  await base44.entities.DeliveryDispatch.update(dispatch.id, updates);

  if (newStatus !== prevStatus) {
    const orders = await base44.entities.Order.filter({ id: dispatch.order_id }).catch(() => []);
    const order = orders && orders.length ? orders[0] : null;
    if (order) {
      const courier = { name: 'uber direct', type: 'partner' as const };
      if ((newStatus === 'picked_up' || newStatus === 'in_transit') && order.status !== 'delivered' && order.status !== 'cancelled') {
        await setOrderStatus({ base44, order, toStatus: 'out_for_delivery', actor: courier, reason: 'courier picked up', force: true });
      } else if (newStatus === 'delivered' && order.status !== 'cancelled') {
        await setOrderStatus({ base44, order, toStatus: 'delivered', actor: courier, reason: 'courier delivered', force: true });
      } else if (newStatus === 'failed' && order.status !== 'cancelled' && order.status !== 'delivered') {
        // Food is back with the vendor — put the order back on the ready list
        // and log the failure as an issue (drives existing alert surfaces).
        await setOrderStatus({ base44, order, toStatus: 'ready', patch: { has_issues: true }, actor: courier, reason: 'dispatch failed', force: true });
        // A failed dispatch ends any rider assignment with it: the live
        // in-house dispatch is cancelled, the rider released and the order's
        // rider mirror emptied (DeliveryDispatch is the source of truth).
        await releaseInHouseDispatch(base44, {
          vendorId: order.vendor_id,
          orderId: order.id,
          reason: 'Delivery dispatch failed',
        }).catch(() => {});
        await base44.entities.OrderIssue.create({
          vendor_id: order.vendor_id,
          order_id: order.id,
          order_number: order.order_number,
          type: 'delivery_problem',
          note: `Uber Direct dispatch failed: ${updates.error_message}`,
          actor_id: null,
          actor_name: 'Uber Direct',
          created_at: nowIso,
          is_resolved: false,
        }).catch(() => {});
      }
    }
  }

  return updates;
}