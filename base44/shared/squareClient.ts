/**
 * Shared Square client for the OrderFlow → Square integration (v1).
 *
 * Authority model: OrderFlow is authoritative for price and menu; Square is a
 * reporting mirror. This module only ever READS the Square catalog (menu
 * import) and WRITES completed order records — it never imports Square orders
 * or prices.
 *
 * Environment is inferred from the app credential: sandbox client ids start
 * with "sandbox-", production ones with "sq0idb-".
 */
import { secrets } from "base44:runtime";
import { channelOf } from "./orderChannel.ts";

// ISO-4217 minor-unit exponents for currencies the platform supports that are
// not exponent-2. Everything else defaults to 2.
const CURRENCY_EXPONENTS = {
  JPY: 0, KRW: 0, VND: 0, CLP: 0,
  BHD: 3, KWD: 3, OMR: 3,
};

export function squareConfigured() {
  return !!(secrets.get("SQUARE_CLIENT_ID") && secrets.get("SQUARE_CLIENT_SECRET"));
}

export function getSquareEnv() {
  const clientId = secrets.get("SQUARE_CLIENT_ID") || "";
  const isSandbox = clientId.startsWith("sandbox-");
  return {
    isSandbox,
    host: isSandbox ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com",
  };
}

export function moneyExp(currency) {
  return CURRENCY_EXPONENTS[currency] ?? 2;
}

export function toMinor(amount, currency) {
  return Math.round((amount || 0) * Math.pow(10, moneyExp(currency)));
}

export function fromMinor(amount, currency) {
  return (amount || 0) / Math.pow(10, moneyExp(currency));
}

// ── OAuth state (HMAC-signed, binds the callback to the initiating vendor) ────

async function hmacHex(message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secrets.get("SQUARE_CLIENT_SECRET") || ""),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// The ONE redirect URL registered in the Square app (Square allows exactly
// one). Vendors may start the flow from any origin (custom domain, app
// domain); the signed state carries that return origin so the SESSIONLESS
// exchange — anonymous invokes are allowed by the platform, and the signed
// state is the authorization — can send them back to their dashboard
// afterwards. req.url in a backend function is the internal worker host —
// never infer the public origin server-side.
export const SQUARE_CALLBACK_URI = 'https://orderz.online/SquareCallback';

export async function signState(vendorId, returnOrigin) {
  const iat = Date.now();
  const msg = [vendorId, iat, returnOrigin].join("|");
  return `${msg}|${await hmacHex(msg)}`;
}

export async function verifyState(state) {
  const parts = String(state || "").split("|");
  if (parts.length !== 4) return null;
  const [vendorId, iat, origin, sig] = parts;
  if (!vendorId || !Number(iat) || Date.now() - Number(iat) > 15 * 60 * 1000) return null;
  const expected = await hmacHex(parts.slice(0, 3).join("|"));
  return expected === sig ? { vendorId, origin } : null;
}

// ── OAuth token exchange / refresh ───────────────────────────────────────────

export async function squareTokenRequest(params) {
  const { host } = getSquareEnv();
  const res = await fetch(`${host}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      client_id: secrets.get("SQUARE_CLIENT_ID"),
      client_secret: secrets.get("SQUARE_CLIENT_SECRET"),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || "Square token request failed");
  return data;
}

/**
 * Returns a valid access token for the vendor's integration row, refreshing
 * (and persisting the rotated refresh token) when the access token is expired
 * or about to expire. `client` may be user-scoped or service-role — it only
 * needs update access to the vendor's own ThirdPartyIntegration row.
 */
export async function getAccessToken(client, integration) {
  const creds = integration.credentials || {};
  const expiresAt = creds.token_expires_at ? Date.parse(creds.token_expires_at) : 0;
  if (creds.access_token && expiresAt > Date.now() + 60 * 1000) return creds.access_token;
  if (!creds.refresh_token) {
    throw new Error("Square session expired — reconnect Square from the integration page");
  }
  const tok = await squareTokenRequest({ grant_type: "refresh_token", refresh_token: creds.refresh_token });
  await client.entities.ThirdPartyIntegration.update(integration.id, {
    credentials: {
      ...creds,
      access_token: tok.access_token,
      refresh_token: tok.refresh_token || creds.refresh_token,
      token_expires_at: tok.expires_at || null,
    },
  });
  return tok.access_token;
}

// ── Square REST helper ───────────────────────────────────────────────────────

export async function squareApi(token, path, options = {}) {
  const { host } = getSquareEnv();
  const res = await fetch(`${host}${path}`, {
    ...options,
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.errors?.[0]?.detail || data.errors?.[0]?.code || `Square API error (${res.status})`);
    err.status = res.status;
    err.code = data.errors?.[0]?.code;
    throw err;
  }
  return data;
}

export async function fetchCatalogAllPages(token, types) {
  const objects = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ types });
    if (cursor) q.set("cursor", cursor);
    const data = await squareApi(token, `/v2/catalog/list?${q}`);
    objects.push(...(data.objects || []));
    cursor = data.cursor;
  } while (cursor);
  return objects;
}

// ── Order push (reporting mirror) ────────────────────────────────────────────

/**
 * Mirrors one PAID OrderFlow order into the vendor's Square account as a
 * COMPLETED record with an EXTERNAL payment:
 *   1. Create the order (OPEN) — ad-hoc line items + fees + order-level discount.
 *   2. Create an EXTERNAL payment for Square's own computed total.
 *   3. Flip the order state to COMPLETED (possible because we created it).
 * A COMPLETED order never appears as a live ticket on the vendor's register.
 *
 * All three steps use deterministic idempotency keys derived from the order id,
 * so a retry (minutes or days later) resumes the sequence instead of
 * duplicating the order in Square.
 */
export async function pushCompletedOrderRecord(token, integration, order, currency) {
  const creds = integration.credentials || {};
  const locationId = creds.location_id;
  if (!locationId) throw new Error("No Square location selected");

  const voidedIds = new Set((order.voided_lines || []).map(v => v.line_id));
  const lines = [];
  for (const it of (order.items || [])) {
    if (voidedIds.has(it.line_id)) continue;
    const qty = Math.max(1, it.quantity || 1);
    // Unit price in minor units; Square multiplies by quantity. Remainder
    // rounding is ≤ 1 sub-unit per line and the payment always uses Square's
    // own computed total, so no balance is ever left open.
    const unitMinor = Math.round(toMinor(it.subtotal || 0, currency) / qty);
    lines.push({
      name: it.name || "Item",
      quantity: String(qty),
      base_price_money: { amount: unitMinor, currency },
      ...(it.variation ? { note: it.variation } : {}),
    });
  }
  if ((order.delivery_fee || 0) > 0) {
    lines.push({ name: "Delivery fee", quantity: "1", base_price_money: { amount: toMinor(order.delivery_fee, currency), currency } });
  }
  if ((order.packaging_fee || 0) > 0) {
    lines.push({ name: "Packaging", quantity: "1", base_price_money: { amount: toMinor(order.packaging_fee, currency), currency } });
  }
  if ((order.tax_amount || 0) > 0) {
    lines.push({ name: "Tax", quantity: "1", base_price_money: { amount: toMinor(order.tax_amount, currency), currency } });
  }
  if ((order.other_fees || 0) > 0) {
    lines.push({ name: "Additional fees", quantity: "1", base_price_money: { amount: toMinor(order.other_fees, currency), currency } });
  }

  const discount = (order.discount_amount || 0) > 0
    ? {
        name: order.coupon_code ? `Discount (${order.coupon_code})` : "Discount",
        type: "FIXED_AMOUNT",
        amount_money: { amount: toMinor(order.discount_amount, currency), currency },
      }
    : null;

  const created = await squareApi(token, "/v2/orders", {
    method: "POST",
    body: JSON.stringify({
      idempotency_key: `of-sq-order-${order.id}`,
      order: {
        location_id: locationId,
        reference_id: order.order_number || order.id,
        line_items: lines,
        ...(discount ? { discount } : {}),
        metadata: {
          orderflow_order_id: order.id,
          orderflow_source: channelOf(order),
          orderflow_type: order.order_type || "",
        },
      },
    }),
  });
  const sqOrder = created.order;
  const totalMoney = sqOrder.total_money || { amount: 0, currency };

  const payment = await squareApi(token, "/v2/payments", {
    method: "POST",
    body: JSON.stringify({
      idempotency_key: `of-sq-pay-${order.id}`,
      source_id: "EXTERNAL",
      amount_money: totalMoney,
      order_id: sqOrder.id,
      reference_id: order.order_number || order.id,
      note: "OrderFlow order (paid outside Square)",
      // Required by Square for source_id EXTERNAL — the payment is rejected
      // with BAD_REQUEST "EXTERNAL source requires external_details" without it.
      external_details: {
        type: "other",
        source: "OrderFlow",
        source_id: order.order_number || order.id,
      },
    }),
  });

  // Square auto-moves a fully paid OPEN order to COMPLETED, so the explicit
  // flip is only needed when the order is still OPEN after the payment.
  // PUTting an already-COMPLETED order returns
  // "Order ... has status `COMPLETED` and cannot be updated".
  const retrieved = await squareApi(token, `/v2/orders/${sqOrder.id}`);
  if (retrieved.order?.state !== "COMPLETED") {
    await squareApi(token, `/v2/orders/${sqOrder.id}`, {
      method: "PUT",
      body: JSON.stringify({
        idempotency_key: `of-sq-done-${order.id}`,
        order: { version: retrieved.order.version, state: "COMPLETED" },
      }),
    });
  }

  return {
    square_order_id: sqOrder.id,
    square_payment_id: payment.payment?.id || null,
  };
}