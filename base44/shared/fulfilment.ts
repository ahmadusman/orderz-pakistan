// FULFILMENT — ONE canonical field, ONE derivation.
//
// Order.order_type is CANONICAL: it says what the order is (delivery, dine_in,
// pickup, counter, kiosk). Order.delivery_type is a DERIVED MIRROR of it,
// kept only for surfaces that already read it: it is written from
// fulfilmentOf(order_type) and from nothing else. A client-supplied
// delivery_type is never copied onto the record.
//
// Why: the two fields drifted. Counter and kiosk sales carried a mirror value
// outside the mirror's own enum ('counter'), so anything bucketing by the
// mirror filed a walk-in as a pickup, the dashboard's Pickup bucket overlapped
// its Walk-in bucket, and a stale mirror decided status transitions. Readers
// therefore ask orderFulfilment(order) — never the mirror directly.
//
// Mirrored at src/lib/fulfilment.js for the browser; tests/fulfilmentParity.test.js
// fails if the two copies ever disagree, or if a bucketing surface reads the
// mirror again.

export type Fulfilment = "pickup" | "delivery" | "dine_in";

export const FULFILMENT_VALUES: Fulfilment[] = ["pickup", "delivery", "dine_in"];

// The canonical order_type → fulfilment map. pickup, counter and kiosk are all
// collected in person; dine_in and delivery are themselves. An unknown or
// missing order_type reads as pickup — the same default the record path always
// used — so this never returns an invalid mirror value.
export function fulfilmentOf(orderType?: string | null): Fulfilment {
  const t = String(orderType || "").trim().toLowerCase().replace(/-/g, "_");
  if (t === "delivery") return "delivery";
  if (t === "dine_in" || t === "dinein") return "dine_in";
  return "pickup";
}

// An order's fulfilment, read from the CANONICAL field. Only a row that
// predates order_type falls back to the mirror (the backfill removes those).
export function orderFulfilment(order?: any): Fulfilment {
  return fulfilmentOf(order?.order_type || order?.delivery_type || null);
}

export function isDeliveryFulfilment(order?: any): boolean {
  return orderFulfilment(order) === "delivery";
}