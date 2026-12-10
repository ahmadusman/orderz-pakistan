// Store-open gate — ONE server-side decision about whether a CUSTOMER order may
// be taken at the moment it will actually be fulfilled.
//
// Why this exists: evaluateAvailability() reports two separate things —
// `available` (the item's own manual/schedule state) and `orderable` (available
// AND the store open AND not paused). Item-level checks in computeOrderTotals
// read only `available`, and an item with no schedule is `available` even when
// the store is shut, so nothing rejected a closed store. This module is the
// missing store-level guard, called by createOrder BEFORE any Order row exists.
//
// Closure = outside vendor_operating_hours in the vendor's own timezone, OR
// orders_paused_until in the future. Empty/unset hours ({}) count as CLOSED —
// never as "always open" (hoursWindows.dayWindows returns no windows).
//
// Scope: DELIVERY only. Pickup / dine-in keep their existing item-level rules;
// deliberately not conflated with delivery (see evaluateStoreGate).
//
// The profile passed in is the SELLING store's own PublicVendorProfile — for a
// linked branch that is the branch's own record (branch links are separate
// vendor_ids), so a closed branch can never inherit the parent's open hours.

import { isOpenNow } from "./availability.ts";

export const DELIVERY_CLOSED_MESSAGE =
  "Closed — not accepting delivery orders right now. Please order during the store's opening hours.";
export const DELIVERY_PAUSED_MESSAGE =
  "Ordering is paused right now, so delivery orders cannot be accepted. Please try again later.";

export interface StoreGateInput {
  profile: any;
  deliveryType?: string | null;
  orderType?: string | null;
  // Raw client value — validated here, never trusted as a timestamp.
  scheduledForMsRaw?: string | number | null;
  nowMs?: number;
}

export interface StoreGateResult {
  ok: boolean;
  status?: number;
  error?: string;
  // The validated future instant a scheduled order is for; null = fulfil now.
  scheduled_for_ms: number | null;
}

function hasStoreHours(profile: any): boolean {
  const hours = profile?.vendor_operating_hours;
  if (!hours || typeof hours !== "object") return false;
  return Object.keys(hours).length > 0;
}

// Is the store closed at `atMs`? Returns null when open, else a reason key.
export function storeClosedAt(profile: any, atMs: number): "hours" | "paused" | null {
  const tz = profile?.vendor_timezone || "UTC";
  const pausedUntilMs = profile?.orders_paused_until
    ? new Date(profile.orders_paused_until).getTime()
    : null;
  if (pausedUntilMs && pausedUntilMs > atMs) return "paused";
  // No hours configured at all: closed, never "always open".
  if (!hasStoreHours(profile)) return "hours";
  if (!isOpenNow(profile.vendor_operating_hours, tz, atMs).open) return "hours";
  return null;
}

// A scheduled order is honoured only when the vendor accepts scheduled orders,
// the slot is genuinely in the future, inside the vendor's lead/ horizon, and
// lands INSIDE an open window. Client-supplied is_scheduled is never consulted.
export function validateScheduledFor(
  profile: any,
  scheduledForMs: number,
  nowMs: number
): { ok: boolean; error?: string } {
  if (!Number.isFinite(scheduledForMs)) {
    return { ok: false, error: "The selected time is not valid. Please choose another time." };
  }
  if (profile?.scheduled_orders_enabled === false) {
    return { ok: false, error: "This store is not accepting scheduled orders right now." };
  }
  if (scheduledForMs <= nowMs) {
    return { ok: false, error: "The selected time has already passed. Please choose a time in the future." };
  }
  const leadMin = Number(profile?.scheduled_orders_min_lead_time ?? 30);
  if (scheduledForMs < nowMs + Math.max(0, leadMin) * 60 * 1000) {
    return {
      ok: false,
      error: `Scheduled orders need at least ${Math.max(0, leadMin)} minutes notice. Please choose a later time.`,
    };
  }
  const maxDays = Number(profile?.scheduled_orders_max_days_ahead ?? 7);
  if (scheduledForMs > nowMs + Math.max(1, maxDays) * 24 * 60 * 60 * 1000) {
    return {
      ok: false,
      error: `Scheduled orders can be placed at most ${Math.max(1, maxDays)} days ahead.`,
    };
  }
  if (storeClosedAt(profile, scheduledForMs)) {
    return { ok: false, error: "The store is closed at the selected time. Please choose another time." };
  }
  return { ok: true };
}

// The whole decision in one call, used by createOrder.
export function evaluateStoreGate(input: StoreGateInput): StoreGateResult {
  const { profile, deliveryType, orderType } = input;
  const nowMs = typeof input.nowMs === "number" ? input.nowMs : Date.now();

  // Validate a client-supplied scheduled time (also closes the bypass where a
  // future scheduled_for let a closed store accept an effectively immediate order).
  let scheduledForMs: number | null = null;
  const raw = input.scheduledForMsRaw;
  if (raw !== null && raw !== undefined && raw !== "") {
    const parsed = typeof raw === "number" ? raw : new Date(raw).getTime();
    const check = validateScheduledFor(profile, parsed, nowMs);
    if (!check.ok) return { ok: false, status: 400, error: check.error, scheduled_for_ms: null };
    scheduledForMs = parsed;
  }

  const isDelivery = deliveryType === "delivery" || orderType === "delivery";
  if (!isDelivery) {
    // Pickup / dine-in / counter: item-level rules only (unchanged behaviour).
    return { ok: true, scheduled_for_ms: scheduledForMs };
  }

  // A delivery order is judged at the instant it will be fulfilled.
  const atMs = scheduledForMs ?? nowMs;
  const closed = storeClosedAt(profile, atMs);
  if (closed === "paused") {
    return { ok: false, status: 400, error: DELIVERY_PAUSED_MESSAGE, scheduled_for_ms: scheduledForMs };
  }
  if (closed === "hours") {
    return { ok: false, status: 400, error: DELIVERY_CLOSED_MESSAGE, scheduled_for_ms: scheduledForMs };
  }
  return { ok: true, scheduled_for_ms: scheduledForMs };
}