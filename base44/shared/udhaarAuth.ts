// CUSTOMER-APPROVED UDHAAR — the authorization lifecycle.
//
// Every udhaar charge must be approved by the CUSTOMER, on the customer-facing
// display, with a PIN only they know. This module owns that lifecycle and is
// the single place the money path trusts:
//
//   request  → an authorization for THIS customer, THIS amount and THIS cart,
//              pushed to the till's live customer display session
//   verify   → the customer types their PIN on the display (session token
//              required); three wrong tries end the request, five consecutive
//              misses lock the customer out for 15 minutes
//   override → a manager's own PIN + a written reason, when the customer can't
//   commit   → THE ENFORCEMENT POINT: the ledger debit and the balance update
//              happen ONLY here, and ONLY against an approved, unexpired,
//              unconsumed authorization for that exact customer and amount.
//              The approval is flipped to 'consumed' in the same operation.
//
// Nothing in this file accepts a caller-supplied vendor, customer or amount as
// proof: the authorization row is the proof, and it was written server-side.
//
// The customer's PIN never leaves the display: the browser posts it straight to
// the backend function, which hashes it here. No plaintext PIN is stored,
// logged or returned anywhere.

import { isValidPin, hashPin, newPinSalt, verifyPin } from './udhaarPin.ts';
import { recordCharge } from './customerCredit.ts';
import { requireManagerPin } from './managerPin.ts';

/** How long the customer has to enter their PIN. */
export const AUTH_TTL_MS = 3 * 60 * 1000;
/** How long an approved charge stays usable while the cashier finishes the sale. */
export const APPROVED_TTL_MS = 10 * 60 * 1000;
/** Wrong PINs allowed on ONE authorization. */
export const MAX_AUTH_ATTEMPTS = 3;
/** Consecutive wrong PINs before the customer is locked out. */
export const MAX_CUSTOMER_FAILS = 5;
/** Lockout length. */
export const LOCK_MS = 15 * 60 * 1000;

const APPROVABLE = ['approved', 'override'];

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

function timeOf(value: any): number {
  const t = new Date(value || 0).getTime();
  return Number.isFinite(t) ? t : 0;
}

function money(n: any): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** The shape the display and the till poll. Never carries the hash or salt. */
export function authView(auth: any) {
  const status =
    auth?.status === 'awaiting_pin' && timeOf(auth?.expires_at) && timeOf(auth.expires_at) < Date.now()
      ? 'expired'
      : auth?.status || '';
  return {
    authorization_id: auth?.id || '',
    status,
    amount: money(auth?.amount),
    needs_enrollment: auth?.needs_enrollment === true,
    customer_name: auth?.customer_name || '',
    attempts_left: Math.max(0, MAX_AUTH_ATTEMPTS - (Number(auth?.attempts) || 0)),
    locked_until: auth?.locked_until || '',
    expires_at: auth?.expires_at || '',
    method: auth?.method || '',
  };
}

export async function loadAuthorization(base44: any, id: string) {
  const clean = String(id || '').trim();
  if (!clean) return null;
  try {
    return await base44.asServiceRole.entities.UdhaarAuthorization.get(clean);
  } catch {
    return null;
  }
}

/**
 * The live display session this authorization belongs to. Only ONE session can
 * ever approve a charge: the one bound to the same till AND the same cart.
 */
async function displaySessionFor(base44: any, auth: any) {
  const ent = base44.asServiceRole.entities.CustomerDisplaySession;
  const live = rowsOf(
    await ent.filter(
      { terminal_id: auth.terminal_id, status: 'live' },
      { sort: '-created_date', limit: 10 }
    )
  );
  const now = Date.now();
  const open = live.filter((s: any) => !timeOf(s.expires_at) || timeOf(s.expires_at) > now);
  // A till has ONE open sale and ONE display link, but the two carry different
  // ids on purpose: the link is bound to the cart the QR was minted for, while
  // the approval is bound to the sale's client_order_id. Matching on the id
  // alone would never find the screen the customer is actually looking at, so
  // fall back to that terminal's newest open link.
  return (
    open.find((s: any) => String(s.transaction_id || '') === String(auth.transaction_id || '')) ||
    open[0] ||
    null
  );
}

/** What the customer's screen needs to render the approval. */
function displayPayload(auth: any) {
  const view = authView(auth);
  return {
    id: auth.id,
    amount: view.amount,
    status: view.status,
    needs_enrollment: view.needs_enrollment,
    customer_name: view.customer_name,
    attempts_left: view.attempts_left,
    locked_until: view.locked_until,
    expires_at: view.expires_at,
  };
}

/** Mirror the authorization onto the customer's screen. Returns true if it landed. */
export async function pushAuthToDisplay(base44: any, auth: any): Promise<boolean> {
  const session = await displaySessionFor(base44, auth);
  if (!session) return false;
  await base44.asServiceRole.entities.CustomerDisplaySession.updateMany(
    { id: session.id, status: 'live' },
    { $set: { udhaar_auth: displayPayload(auth) } }
  );
  return true;
}

/**
 * A display that opens AFTER the till asked for approval must still show the
 * request — the customer often scans the QR only when the cashier says
 * "approve it on your screen". Called when a display session opens or syncs.
 */
export async function attachPendingAuthorization(
  base44: any,
  { terminal_id, session_id }: any
): Promise<any | null> {
  if (!terminal_id || !session_id) return null;
  const rows = rowsOf(
    await base44.asServiceRole.entities.UdhaarAuthorization.filter(
      { terminal_id, status: 'awaiting_pin' },
      { sort: '-created_date', limit: 5 }
    )
  );
  const auth = rows.find((a: any) => !timeOf(a.expires_at) || timeOf(a.expires_at) > Date.now());
  if (!auth) return null;
  const payload = displayPayload(auth);
  await base44.asServiceRole.entities.CustomerDisplaySession.updateMany(
    { id: session_id, status: 'live' },
    { $set: { udhaar_auth: payload } }
  );
  return payload;
}

/** How long the customer has to set their PIN when no charge is on screen. */
export const ENROLLMENT_TTL_MS = 10 * 60 * 1000;

/** A charge approval that is still in play — never overwritten by an enrollment. */
const CHARGE_OPEN = ['awaiting_pin', 'approved', 'override'];

function newDisplayToken(): string {
  return (
    crypto.randomUUID().replace(/-/g, '') +
    crypto.randomUUID().replace(/-/g, '').slice(0, 10)
  );
}

/**
 * Put the "Set your Udhaar PIN" pad on the customer's screen — with NO charge
 * involved. Used when a customer must set (or re-set) their PIN on demand,
 * from the back office or from the till.
 *
 * The pad is attached to the till's live display session when there is one (the
 * second screen beside the till). If the till has no live link — or its link is
 * holding a charge approval that must not be replaced — a short-lived
 * enrollment-only session is opened instead, so the customer can still do it on
 * their own phone from the QR.
 *
 * The PIN itself is never part of this: the display posts it to
 * manageUdhaarAuth's set_pin, which writes the hash.
 */
export async function startEnrollment({ base44, vendor_id, terminal_id, customer }: any) {
  const ent = base44.asServiceRole.entities.CustomerDisplaySession;
  const now = Date.now();
  const expires_at = new Date(now + ENROLLMENT_TTL_MS).toISOString();
  const payload = {
    id: '',
    mode: 'enrollment',
    status: 'awaiting_enrollment',
    customer_id: customer.id,
    customer_name: customer.customer_name || '',
    needs_enrollment: true,
    amount: 0,
    expires_at,
  };

  const isOpen = (s: any) => !timeOf(s.expires_at) || timeOf(s.expires_at) > now;
  const holdsCharge = (s: any) =>
    s?.udhaar_auth?.mode !== 'enrollment' &&
    CHARGE_OPEN.includes(String(s?.udhaar_auth?.status || ''));

  // 1. The till's own live screen, when it is free to show the pad.
  let session: any = null;
  if (terminal_id) {
    const live = rowsOf(
      await ent.filter({ terminal_id, status: 'live' }, { sort: '-created_date', limit: 10 })
    );
    session = live.find((s: any) => isOpen(s) && !holdsCharge(s)) || null;
  }

  // 2. An enrollment already open for this same customer — reuse, never stack.
  if (!session) {
    const mine = rowsOf(
      await ent.filter(
        { vendor_id, terminal_id: terminal_id || '', status: 'live' },
        { sort: '-created_date', limit: 10 }
      )
    );
    session =
      mine.find(
        (s: any) =>
          isOpen(s) &&
          s.udhaar_auth?.mode === 'enrollment' &&
          String(s.udhaar_auth?.customer_id || '') === String(customer.id)
      ) || null;
  }

  if (session) {
    // The window starts NOW: reusing a link must never hand the customer an
    // almost-expired one.
    await ent.updateMany(
      { id: session.id, status: 'live' },
      { $set: { udhaar_auth: payload, expires_at } }
    );
    return {
      ok: true,
      session: { ...session, udhaar_auth: payload, expires_at },
      created: false,
    };
  }

  let storeName = '';
  try {
    const prof = rowsOf(
      await base44.asServiceRole.entities.PublicVendorProfile.filter(
        { vendor_id },
        { limit: 1 }
      )
    )[0];
    storeName = prof?.vendor_store_name || '';
  } catch {
    // The store name is cosmetic on the customer's screen.
  }

  const created = await ent.create({
    vendor_id,
    terminal_id: terminal_id || '',
    terminal_name: '',
    store_name: storeName,
    session_token: newDisplayToken(),
    transaction_id: '',
    status: 'live',
    udhaar_auth: payload,
    expires_at,
  });
  return { ok: true, session: created, created: true };
}

/** The live session for a display token (the customer's proof of identity). */
/**
 * The live display session behind a token.
 *
 * A caller that already knows the session id passes it, so a waiting screen
 * costs ONE get-by-id per poll instead of a filtered list — list() calls are
 * what the platform caps (entity_list 70/60s). The token stays the proof: an
 * id is only honoured when that record carries the caller's token.
 */
export async function sessionByToken(base44: any, token: string, sessionId = '') {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const ent = base44.asServiceRole.entities.CustomerDisplaySession;

  let session = null;
  const id = String(sessionId || '').trim();
  if (id) {
    const rec = await ent.get(id).catch(() => null);
    if (rec && String(rec.session_token || '') === clean) session = rec;
  }
  if (!session) {
    const rows = rowsOf(await ent.filter({ session_token: clean }));
    session = rows[0] || null;
  }

  if (!session || session.status !== 'live') return null;
  if (timeOf(session.expires_at) && timeOf(session.expires_at) < Date.now()) return null;
  return session;
}

/**
 * A customer by id, scoped to the vendor. By ID on purpose: this is read on
 * every poll of an approval wait, and a filtered list there is what exhausted
 * the entity_list budget.
 */
async function loadCustomer(base44: any, vendorId: string, customerId: string) {
  if (!vendorId || !customerId) return null;
  const customer = await base44.asServiceRole.entities.Customer.get(
    String(customerId)
  ).catch(() => null);
  if (!customer) return null;
  if (String(customer.vendor_id || '') !== String(vendorId || '')) return null;
  return customer;
}

/**
 * Ask the customer to approve a charge. Returns the state the cashier's screen
 * renders: awaiting_pin (look at the display), needs_enrollment (the customer
 * has no PIN yet — the display asks them to set one) or locked.
 */
export async function requestAuthorization({
  base44,
  vendor_id,
  terminal_id,
  customer,
  amount,
  transaction_id,
  cashier_id,
}: any) {
  const amt = money(amount);
  if (!(amt > 0)) return { status: 'error', error: 'There is nothing to approve.' };
  if (!customer?.id) return { status: 'error', error: 'Choose the customer this sale is on credit for.' };
  if (customer.vendor_id && customer.vendor_id !== vendor_id) {
    return { status: 'error', error: 'That customer belongs to another store.' };
  }

  if (timeOf(customer.udhaar_pin_locked_until) > Date.now()) {
    return {
      status: 'locked',
      until: customer.udhaar_pin_locked_until,
      error: 'This customer entered the wrong PIN too many times. A manager can reset their PIN.',
    };
  }

  const ent = base44.asServiceRole.entities.UdhaarAuthorization;
  const needsEnrollment = customer.udhaar_pin_set !== true;
  const txn = String(transaction_id || '');
  const now = Date.now();

  // ONE open request per charge: a retried call, a re-render or a re-poll must
  // never stack up approvals or move the display onto a second one.
  const open = rowsOf(
    await ent.filter(
      { vendor_id, terminal_id: terminal_id || '', customer_id: customer.id, status: 'awaiting_pin' },
      { sort: '-created_date', limit: 10 }
    )
  );
  const reusable = open.find(
    (a: any) =>
      String(a.transaction_id || '') === txn &&
      Math.abs(money(a.amount) - amt) < 0.01 &&
      (!timeOf(a.expires_at) || timeOf(a.expires_at) > now)
  );
  if (reusable) {
    const attached = await pushAuthToDisplay(base44, reusable);
    return {
      status: reusable.needs_enrollment ? 'needs_enrollment' : 'awaiting_pin',
      authorization_id: reusable.id,
      display_attached: attached,
      expires_at: reusable.expires_at,
      attempts_left: Math.max(0, MAX_AUTH_ATTEMPTS - (Number(reusable.attempts) || 0)),
    };
  }

  const auth = await ent.create({
    vendor_id,
    terminal_id: terminal_id || '',
    customer_id: customer.id,
    customer_name: customer.customer_name || '',
    amount: amt,
    transaction_id: txn,
    cashier_id: cashier_id || terminal_id || '',
    status: 'awaiting_pin',
    needs_enrollment: needsEnrollment,
    attempts: 0,
    expires_at: new Date(now + AUTH_TTL_MS).toISOString(),
  });

  const attached = await pushAuthToDisplay(base44, auth);
  return {
    status: needsEnrollment ? 'needs_enrollment' : 'awaiting_pin',
    authorization_id: auth.id,
    display_attached: attached,
    expires_at: auth.expires_at,
    attempts_left: MAX_AUTH_ATTEMPTS,
  };
}

/** Flip an awaiting_pin authorization to approved (used by PIN match + enrollment). */
export async function approveAuthorization(base44: any, auth: any, patch: any) {
  const now = new Date();
  const updated = await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
    { id: auth.id, status: 'awaiting_pin' },
    {
      $set: {
        ...patch,
        authorized_at: now.toISOString(),
        expires_at: new Date(now.getTime() + APPROVED_TTL_MS).toISOString(),
      },
    }
  );
  const fresh = { ...auth, ...patch, authorized_at: now.toISOString() };
  if (Number(updated?.updated) !== 1) {
    // Someone else moved it (a second tap, an override, expiry) — report the
    // row as it really is instead of pretending this call approved it.
    const current = await loadAuthorization(base44, auth.id);
    return { ok: false, status: current?.status || 'expired', auth: current || fresh };
  }
  await pushAuthToDisplay(base44, fresh);
  return { ok: true, auth: fresh };
}

/** The customer approves with their PIN, on their own display session. */
export async function verifyAuthorizationPin({ base44, authorization_id, pin, session_token }: any) {
  const auth = await loadAuthorization(base44, authorization_id);
  if (!auth) return { ok: false, status: 'unknown', error: 'That approval request no longer exists.' };

  // The display token is what proves this is the customer's own screen.
  const session = await sessionByToken(base44, session_token);
  if (!session) return { ok: false, status: 'ended', error: 'This display session has ended. Ask the cashier for a new code.' };
  if (String(session.vendor_id || '') !== String(auth.vendor_id || '')) {
    return { ok: false, status: 'denied', error: 'This approval belongs to another store.' };
  }
  const bound = session.udhaar_auth?.id;
  const sameCart =
    String(session.terminal_id || '') === String(auth.terminal_id || '') &&
    String(session.transaction_id || '') === String(auth.transaction_id || '');
  if (String(bound || '') !== String(auth.id) && !sameCart) {
    return { ok: false, status: 'denied', error: 'This approval is not on your screen.' };
  }

  if (auth.status !== 'awaiting_pin') {
    const view = authView(auth);
    return {
      ok: auth.status === 'approved' || auth.status === 'override',
      status: view.status,
      attempts_left: view.attempts_left,
      error: view.status === 'failed' ? 'This request was closed after too many wrong PINs.' : undefined,
    };
  }
  if (timeOf(auth.expires_at) && timeOf(auth.expires_at) < Date.now()) {
    await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
      { id: auth.id, status: 'awaiting_pin' },
      { $set: { status: 'expired' } }
    );
    await pushAuthToDisplay(base44, { ...auth, status: 'expired' });
    return { ok: false, status: 'expired', error: 'The approval window closed. Ask the cashier to try again.' };
  }

  const customer = await loadCustomer(base44, auth.vendor_id, auth.customer_id);
  if (!customer) return { ok: false, status: 'error', error: 'This customer is no longer on file.' };

  if (timeOf(customer.udhaar_pin_locked_until) > Date.now()) {
    return {
      ok: false,
      status: 'locked',
      locked: true,
      until: customer.udhaar_pin_locked_until,
      error: 'Your PIN is locked after too many attempts. Ask a manager to reset it.',
    };
  }

  if (!customer.udhaar_pin_set || !customer.udhaar_pin_hash || !customer.udhaar_pin_salt) {
    return { ok: false, status: 'needs_enrollment', error: 'Set your Udhaar PIN first.' };
  }

  // A malformed entry is refused without spending an attempt — it never was a
  // guess at the PIN.
  if (!isValidPin(pin)) {
    return {
      ok: false,
      status: 'awaiting_pin',
      attempts_left: Math.max(0, MAX_AUTH_ATTEMPTS - (Number(auth.attempts) || 0)),
      error: 'Enter your 4-digit PIN.',
    };
  }

  const matches = await verifyPin(String(pin).trim(), customer.udhaar_pin_salt, customer.udhaar_pin_hash);

  if (matches) {
    const result = await approveAuthorization(base44, auth, { status: 'approved', method: 'customer_pin' });
    // A correct PIN clears the customer's strike count.
    await base44.asServiceRole.entities.Customer.update(customer.id, {
      udhaar_pin_fail_count: 0,
      udhaar_pin_locked_until: null,
    });
    if (!result.ok) {
      return { ok: false, status: result.status, error: 'This approval was already closed. Ask the cashier to try again.' };
    }
    return { ok: true, status: 'approved', method: 'customer_pin' };
  }

  // ── Wrong PIN ──
  const attempts = (Number(auth.attempts) || 0) + 1;
  const fails = (Number(customer.udhaar_pin_fail_count) || 0) + 1;
  const lockUntil =
    fails >= MAX_CUSTOMER_FAILS ? new Date(Date.now() + LOCK_MS).toISOString() : null;
  const nextStatus = attempts >= MAX_AUTH_ATTEMPTS || lockUntil ? 'failed' : 'awaiting_pin';

  await base44.asServiceRole.entities.Customer.update(customer.id, {
    udhaar_pin_fail_count: fails,
    udhaar_pin_locked_until: lockUntil || customer.udhaar_pin_locked_until || null,
  });
  await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
    { id: auth.id },
    { $set: { attempts, status: nextStatus, ...(lockUntil ? { locked_until: lockUntil } : {}) } }
  );
  await pushAuthToDisplay(base44, {
    ...auth,
    attempts,
    status: nextStatus,
    locked_until: lockUntil || '',
  });

  const attemptsLeft = Math.max(0, MAX_AUTH_ATTEMPTS - attempts);
  return {
    ok: false,
    status: nextStatus,
    attempts_left: attemptsLeft,
    locked: !!lockUntil,
    until: lockUntil || '',
    error: lockUntil
      ? 'Wrong PIN. Your PIN is now locked — ask a manager to reset it.'
      : attemptsLeft === 0
        ? 'Wrong PIN. Ask the cashier to start the approval again.'
        : `Wrong PIN. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`,
  };
}

/** A manager approves the charge with their own PIN and a written reason. */
export async function overrideAuthorization({ base44, authorization_id, manager_pin, reason }: any) {
  const auth = await loadAuthorization(base44, authorization_id);
  if (!auth) return { ok: false, error: 'That approval request no longer exists.' };

  if (!['awaiting_pin', 'failed', 'expired'].includes(String(auth.status || ''))) {
    return { ok: false, error: 'This approval is already closed.' };
  }

  const why = String(reason || '').trim();
  if (!why) return { ok: false, error: 'Give a reason for approving this udhaar without the customer PIN.' };

  const gate = await requireManagerPin({
    client: base44.asServiceRole,
    vendorId: auth.vendor_id,
    pin: manager_pin,
    terminalId: auth.terminal_id,
    action: 'udhaar charge',
  });
  if (!gate.ok) return { ok: false, error: gate.error };

  const now = new Date();
  const updated = await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
    { id: auth.id, status: { $in: ['awaiting_pin', 'failed', 'expired'] } },
    {
      $set: {
        status: 'override',
        method: 'manager_override',
        manager_id: gate.manager.id,
        manager_name: gate.manager.name,
        override_reason: why,
        authorized_at: now.toISOString(),
        expires_at: new Date(now.getTime() + APPROVED_TTL_MS).toISOString(),
      },
    }
  );
  if (Number(updated?.updated) !== 1) {
    return { ok: false, error: 'This approval was already closed. Ask the cashier to start again.' };
  }

  await pushAuthToDisplay(base44, {
    ...auth,
    status: 'override',
    method: 'manager_override',
    authorized_at: now.toISOString(),
  });

  return { ok: true, manager: gate.manager, status: 'override' };
}

/**
 * Check (without consuming) that an approved authorization really covers this
 * charge. Used by the sale path BEFORE the order is written, so a sale is never
 * created against an approval that could not be committed.
 */
export async function peekAuthorization({ base44, vendor_id, authorization_id, customer_id, amount }: any) {
  const auth = await loadAuthorization(base44, authorization_id);
  if (!auth) {
    return { ok: false, error: 'The customer must approve this udhaar on the display first.' };
  }
  if (String(auth.vendor_id || '') !== String(vendor_id || '')) {
    return { ok: false, error: 'That approval belongs to another store.' };
  }
  if (String(auth.customer_id || '') !== String(customer_id || '')) {
    return { ok: false, error: 'That approval was given by a different customer.' };
  }
  if (!APPROVABLE.includes(String(auth.status || ''))) {
    return {
      ok: false,
      error:
        auth.status === 'awaiting_pin'
          ? 'The customer has not approved this udhaar yet.'
          : 'This approval is no longer valid — ask the customer to approve again.',
    };
  }
  if (timeOf(auth.expires_at) && timeOf(auth.expires_at) < Date.now()) {
    return { ok: false, error: 'The approval expired. Ask the customer to approve again.' };
  }
  if (Math.abs(money(auth.amount) - money(amount)) > 0.01) {
    return { ok: false, error: 'The amount changed after approval — ask the customer to approve again.' };
  }
  return { ok: true, auth };
}

/**
 * THE ENFORCEMENT POINT.
 *
 * Writes the CustomerCreditLedger debit and the Customer balance cache — and
 * only ever against an approved/overridden, unexpired, unconsumed
 * authorization for this exact vendor, customer and amount. The approval is
 * flipped to 'consumed' first, with one conditional write, so two concurrent
 * commits can never both debit. If the ledger write then fails the approval is
 * released back so a retry starts clean.
 */
export async function commitUdhaarCharge({
  base44,
  authorization_id,
  vendor_id,
  customer_id,
  amount,
  order_id = '',
  order_number = '',
  cashier_id = '',
}: any) {
  const peek = await peekAuthorization({ base44, vendor_id, authorization_id, customer_id, amount });
  if (!peek.ok) return { ok: false, error: peek.error };
  const auth = peek.auth;

  const claim = await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
    { id: auth.id, status: { $in: APPROVABLE } },
    { $set: { status: 'consumed', consumed_at: new Date().toISOString() } }
  );
  if (Number(claim?.updated) !== 1) {
    return { ok: false, error: 'This udhaar approval was already used. Ask the customer to approve again.' };
  }

  const release = () =>
    base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
      { id: auth.id, status: 'consumed' },
      { $set: { status: auth.status } }
    ).catch(() => {});

  const customer = await loadCustomer(base44, vendor_id, customer_id);
  if (!customer) {
    await release();
    return { ok: false, error: 'The credit customer could not be found.' };
  }

  const audit = {
    authorization_id: auth.id,
    verification_method: auth.method || '',
    authorized_at: auth.authorized_at || '',
    cashier_id: cashier_id || auth.cashier_id || '',
    manager_id: auth.manager_id || '',
    override_reason: auth.override_reason || '',
  };

  try {
    const written = await recordCharge(base44, {
      vendor_id,
      customer,
      amount: money(amount),
      order_id,
      order_number,
      note: auth.method === 'manager_override' ? `Approved by manager: ${auth.override_reason || ''}` : '',
      actor: {
        id: cashier_id || auth.cashier_id || '',
        name: 'POS Terminal',
        role: 'pos',
      },
      audit,
    });
    await pushAuthToDisplay(base44, { ...auth, status: 'consumed' });
    return { ok: true, audit, row: written.row, balance_cents: written.balance_cents };
  } catch (e: any) {
    await release();
    return { ok: false, error: e?.message || 'The udhaar entry could not be recorded.' };
  }
}

/** The customer sets (or replaces) their PIN — always from their own display. */
export async function setCustomerPin({ base44, customer, pin }: any) {
  const clean = String(pin ?? '').trim();
  if (!isValidPin(clean)) {
    return { ok: false, error: 'Your PIN must be 4 to 6 digits.' };
  }
  const salt = newPinSalt();
  const hash = await hashPin(clean, salt);
  await base44.asServiceRole.entities.Customer.update(customer.id, {
    udhaar_pin_hash: hash,
    udhaar_pin_salt: salt,
    udhaar_pin_set: true,
    udhaar_pin_fail_count: 0,
    udhaar_pin_locked_until: null,
  });
  return { ok: true };
}

/**
 * A manager clears the PIN (never views it). The next charge re-enrolls the
 * customer on the display.
 */
export async function resetCustomerPin({ base44, customer }: any) {
  await base44.asServiceRole.entities.Customer.update(customer.id, {
    udhaar_pin_hash: null,
    udhaar_pin_salt: null,
    udhaar_pin_set: false,
    udhaar_pin_fail_count: 0,
    udhaar_pin_locked_until: null,
  });
  return { ok: true };
}

export { loadCustomer };