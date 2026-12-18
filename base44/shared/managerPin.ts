// THE MANAGER-PIN GATE for sensitive till actions.
//
// Refunding money, cancelling a paid order, raising/resolving an issue and
// dispatching a delivery are manager decisions. The till has no vendor session,
// so the only proof a manager is present is their staff PIN — and that proof
// must be checked HERE, on the server. A client-side PIN dialog is a hint, not
// a control: anyone can post the action directly.
//
// Hardening rules this module enforces:
//   • Fail closed. A missing, malformed, unknown or non-manager PIN refuses the
//     action — there is no "skip" path and no fallback to the terminal's own
//     authority.
//   • Rate limited per vendor AND per terminal, consumed BEFORE the staff lookup
//     so a flood of guesses never even reaches the staff table.
//   • The PIN and its stored form never leave this module: the caller gets an
//     id + name + role, and nothing else.
//
// The staff record stores the PIN in `pin_code` (the same field the existing
// POS override check and waiter login read); this gate never writes or logs it.

import { rateLimit } from './rateLimit.ts';

/** Attempts allowed per window, per vendor and per terminal. */
const PIN_ATTEMPT_MAX = 8;
const PIN_ATTEMPT_WINDOW_MS = 60_000;

export type ManagerActor = {
  id: string;
  name: string;
  role: string;
};

export type ManagerPinResult =
  | { ok: true; manager: ManagerActor }
  | { ok: false; status: number; error: string };

/**
 * Verify a manager PIN for one sensitive action.
 *
 * `vendorId` scopes the lookup (a manager of another store can never approve
 * here); `terminalId` adds a second rate-limit bucket so one till can't be used
 * to burn the whole store's budget.
 */
export async function requireManagerPin({
  client,
  vendorId,
  pin,
  terminalId,
  action,
}: {
  client: any;
  vendorId: string;
  pin: unknown;
  terminalId?: string;
  action: string;
}): Promise<ManagerPinResult> {
  const raw = String(pin ?? '').trim();

  // Shape check first — a blank PIN is a refusal, not a bypass.
  if (!/^\d{4,8}$/.test(raw)) {
    return {
      ok: false,
      status: 400,
      error: `Enter the manager PIN to approve this ${action}.`,
    };
  }

  // Consume budget BEFORE the lookup: guessing is what this protects against.
  const vendorBudget = rateLimit(`manager-pin:${vendorId}`, PIN_ATTEMPT_MAX, PIN_ATTEMPT_WINDOW_MS);
  const terminalBudget = terminalId
    ? rateLimit(`manager-pin:${terminalId}`, PIN_ATTEMPT_MAX, PIN_ATTEMPT_WINDOW_MS)
    : true;
  if (!vendorBudget || !terminalBudget) {
    return {
      ok: false,
      status: 429,
      error: 'Too many PIN attempts. Wait a minute and try again.',
    };
  }

  let matches: any[] = [];
  try {
    matches = await client.entities.Staff.filter({
      vendor_id: vendorId,
      pin_code: raw,
      is_active: true,
    });
  } catch {
    // A lookup failure must never fall through as "approved".
    return { ok: false, status: 503, error: 'Could not verify the manager PIN. Try again.' };
  }

  const staff = matches && matches[0];
  // Same authority the existing POS price-override gate accepts: a manager, or
  // a staff member explicitly trusted with order edits.
  const isManager = !!staff && (staff.role === 'manager' || staff.permissions?.edit_orders === true);
  if (!isManager) {
    return {
      ok: false,
      status: 403,
      error: `That PIN cannot approve this ${action}. A manager PIN is required.`,
    };
  }

  // Sanitised: no pin_code, no permissions blob, no record — just who approved.
  return {
    ok: true,
    manager: {
      id: staff.id,
      name: staff.name || 'Manager',
      role: staff.role || 'manager',
    },
  };
}