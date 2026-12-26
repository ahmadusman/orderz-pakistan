// CUSTOMER-APPROVED UDHAAR — HTTP surface.
//
// Two callers, two proofs:
//   • the TILL proves itself with its terminal token (request, status,
//     manager_override, reset_pin)
//   • the CUSTOMER'S DISPLAY proves itself with its session token (verify,
//     set_pin) — the PIN is only ever accepted from the screen that scanned the
//     QR for this exact transaction
//
// The lifecycle itself lives in shared/udhaarAuth.ts, which the sale path also
// imports — so the approval the display gives and the debit the till writes can
// never disagree. No action here ever returns a PIN, a hash or a salt.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  approveAuthorization,
  authView,
  loadAuthorization,
  loadCustomer,
  overrideAuthorization,
  pushAuthToDisplay,
  requestAuthorization,
  resetCustomerPin,
  sessionByToken,
  setCustomerPin,
  verifyAuthorizationPin,
} from '../../shared/udhaarAuth.ts';
import { requireManagerPin } from '../../shared/managerPin.ts';
import { rateLimit } from '../../shared/rateLimit.ts';
import { findTerminalByToken } from '../../shared/terminalLookup.ts';
// Stage C — loyalty redemption PIN (same customer PIN as udhaar).
import { verifyPin, isValidPin, hashPin, newPinSalt } from '../../shared/udhaarPin.ts';

const PIN_ATTEMPT_MAX = 12;
const PIN_ATTEMPT_WINDOW_MS = 60_000;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const action = String(body?.action || '');

    // Cached lookup: the till polls `status` while the customer decides, and a
    // POSTerminal.filter() on every poll is an entity_list call — the budget
    // this wait used to exhaust.
    const findTerminal = async (token: string) => {
      const terminal = await findTerminalByToken(base44, token);
      if (!terminal || !terminal.is_activated || !terminal.is_active) return null;
      return terminal;
    };

    // ── CUSTOMER DISPLAY: approve a LOYALTY redemption with the PIN ──
    // Same session-token proof as udhaar verify, but approves a LoyaltyReservation
    // (points) using the customer's SAME PIN. Flips pin_confirm_status to
    // 'approved' so claimReservation can commit the hold. Never returns a PIN.
    if (action === 'loyalty_verify' || action === 'loyalty_set_pin') {
      const session = await sessionByToken(base44, body?.session_token);
      if (!session) {
        return Response.json({ ok: false, status: 'ended', error: 'This display session has ended. Ask the cashier for a new code.' }, { status: 409 });
      }
      const la = session.loyalty_auth;
      if (!la || !la.reservation_id) {
        return Response.json({ ok: false, status: 'none', error: 'No redemption is waiting on this screen.' }, { status: 409 });
      }
      if (!rateLimit(`loyalty-pin:${session.id}`, PIN_ATTEMPT_MAX, PIN_ATTEMPT_WINDOW_MS)) {
        return Response.json({ ok: false, status: 'throttled', error: 'Too many attempts. Wait a minute and try again.' }, { status: 429 });
      }

      const rrows = await base44.asServiceRole.entities.LoyaltyReservation.filter({ id: la.reservation_id });
      const reservation = (Array.isArray(rrows) ? rrows : rrows?.items || [])[0];
      if (!reservation || reservation.status !== 'reserved') {
        return Response.json({ ok: false, status: 'expired', error: 'This redemption is no longer active. Ask the cashier to re-apply it.' }, { status: 409 });
      }
      if (reservation.expires_at && new Date(reservation.expires_at).getTime() < Date.now()) {
        return Response.json({ ok: false, status: 'expired', error: 'This redemption has expired. Ask the cashier to re-apply it.' }, { status: 409 });
      }
      if (reservation.pin_confirm_status === 'approved') {
        return Response.json({ ok: true, status: 'approved' });
      }

      const crows = await base44.asServiceRole.entities.Customer.filter({ id: la.customer_id });
      let customer = (Array.isArray(crows) ? crows : crows?.items || [])[0];

      // Set-PIN (first time) — also approves this redemption.
      if (action === 'loyalty_set_pin') {
        const newPin = String(body?.pin || '').trim();
        if (!isValidPin(newPin)) return Response.json({ ok: false, error: 'Your PIN must be 4 to 6 digits.' }, { status: 400 });
        if (!customer) {
          customer = await base44.asServiceRole.entities.Customer.create({
            vendor_id: reservation.vendor_id,
            customer_phone: String(reservation.customer_phone || ''),
          });
        }
        if (customer.udhaar_pin_set && customer.udhaar_pin_hash) {
          return Response.json({ ok: false, status: 'already_set', error: 'A PIN already exists for this account. Enter it to approve.' }, { status: 409 });
        }
        const salt = newPinSalt();
        const hash = await hashPin(newPin, salt);
        await base44.asServiceRole.entities.Customer.update(customer.id, {
          udhaar_pin_hash: hash, udhaar_pin_salt: salt, udhaar_pin_set: true,
          udhaar_pin_fail_count: 0, udhaar_pin_locked_until: null,
        });
        await base44.asServiceRole.entities.LoyaltyReservation.update(reservation.id, { pin_confirm_status: 'approved' });
        await base44.asServiceRole.entities.CustomerDisplaySession.updateMany(
          { id: session.id, status: 'live' },
          { $set: { loyalty_auth: { ...la, status: 'approved', needs_enrollment: false } } },
        );
        return Response.json({ ok: true, status: 'approved' });
      }

      // Verify an existing PIN.
      if (!customer) return Response.json({ ok: false, status: 'needs_enrollment', error: 'No PIN is set yet. Set one to approve.' });
      if (customer.udhaar_pin_locked_until && new Date(customer.udhaar_pin_locked_until).getTime() > Date.now()) {
        return Response.json({ ok: false, status: 'locked', until: customer.udhaar_pin_locked_until, error: 'PIN locked after too many attempts. Try again later.' });
      }
      if (!customer.udhaar_pin_set || !customer.udhaar_pin_hash || !customer.udhaar_pin_salt) {
        return Response.json({ ok: false, status: 'needs_enrollment', error: 'Set your PIN first to approve.' });
      }
      const pin = String(body?.pin || '').trim();
      if (!isValidPin(pin)) return Response.json({ ok: false, status: 'awaiting_pin', error: 'Enter your PIN.' });
      const matches = await verifyPin(pin, customer.udhaar_pin_salt, customer.udhaar_pin_hash);
      if (matches) {
        await base44.asServiceRole.entities.LoyaltyReservation.update(reservation.id, { pin_confirm_status: 'approved' });
        await base44.asServiceRole.entities.Customer.update(customer.id, { udhaar_pin_fail_count: 0, udhaar_pin_locked_until: null });
        await base44.asServiceRole.entities.CustomerDisplaySession.updateMany(
          { id: session.id, status: 'live' },
          { $set: { loyalty_auth: { ...la, status: 'approved' } } },
        );
        return Response.json({ ok: true, status: 'approved' });
      }
      const fails = (Number(customer.udhaar_pin_fail_count) || 0) + 1;
      const lockUntil = fails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      await base44.asServiceRole.entities.Customer.update(customer.id, { udhaar_pin_fail_count: fails, udhaar_pin_locked_until: lockUntil });
      if (lockUntil) return Response.json({ ok: false, status: 'locked', until: lockUntil, error: 'PIN locked after too many attempts.' });
      return Response.json({ ok: false, status: 'wrong_pin', fails_left: Math.max(0, 5 - fails), error: 'Incorrect PIN.' });
    }

    // Same display-PIN proof as loyalty, but for a GIFT CARD. The PIN lives on
    // the GiftCard itself (gift_pin_*); the recipient sets it on first use, and
    // approving flips giftcard_auth.status to 'approved' so the POS redemption
    // may debit the card. Never returns a PIN.
    if (action === 'giftcard_verify' || action === 'giftcard_set_pin') {
      const session = await sessionByToken(base44, body?.session_token);
      if (!session) {
        return Response.json({ ok: false, status: 'ended', error: 'This display session has ended. Ask the cashier for a new code.' }, { status: 409 });
      }
      const ga = session.giftcard_auth;
      if (!ga || !ga.card_id) {
        return Response.json({ ok: false, status: 'none', error: 'No gift card is waiting on this screen.' }, { status: 409 });
      }
      if (!rateLimit(`giftcard-pin:${session.id}`, PIN_ATTEMPT_MAX, PIN_ATTEMPT_WINDOW_MS)) {
        return Response.json({ ok: false, status: 'throttled', error: 'Too many attempts. Wait a minute and try again.' }, { status: 429 });
      }
      if (ga.expires_at && new Date(ga.expires_at).getTime() < Date.now()) {
        return Response.json({ ok: false, status: 'expired', error: 'This has expired. Ask the cashier to re-apply the card.' }, { status: 409 });
      }
      if (ga.status === 'approved') return Response.json({ ok: true, status: 'approved' });

      const grows = await base44.asServiceRole.entities.GiftCard.filter({ id: ga.card_id });
      const card = (Array.isArray(grows) ? grows : grows?.items || [])[0];
      if (!card) {
        return Response.json({ ok: false, status: 'expired', error: 'Card not found. Ask the cashier to re-apply.' }, { status: 409 });
      }

      const approve = async () => {
        await base44.asServiceRole.entities.CustomerDisplaySession.update(session.id, {
          giftcard_auth: { ...ga, status: 'approved', needs_enrollment: false },
        });
      };

      // Set-PIN (first use) — also approves this redemption.
      if (action === 'giftcard_set_pin') {
        const newPin = String(body?.pin || '').trim();
        if (!isValidPin(newPin)) return Response.json({ ok: false, error: 'Your PIN must be 4 to 6 digits.' }, { status: 400 });
        if (card.gift_pin_set && card.gift_pin_hash) {
          return Response.json({ ok: false, status: 'already_set', error: 'A PIN already exists for this card. Enter it to approve.' }, { status: 409 });
        }
        const salt = newPinSalt();
        const hash = await hashPin(newPin, salt);
        await base44.asServiceRole.entities.GiftCard.update(card.id, {
          gift_pin_hash: hash, gift_pin_salt: salt, gift_pin_set: true, gift_pin_fail_count: 0, gift_pin_locked_until: null,
        });
        await approve();
        return Response.json({ ok: true, status: 'approved' });
      }

      // Verify an existing PIN.
      if (card.gift_pin_locked_until && new Date(card.gift_pin_locked_until).getTime() > Date.now()) {
        return Response.json({ ok: false, status: 'locked', until: card.gift_pin_locked_until, error: 'PIN locked after too many attempts. Try again later.' });
      }
      if (!card.gift_pin_set || !card.gift_pin_hash || !card.gift_pin_salt) {
        return Response.json({ ok: false, status: 'needs_enrollment', error: 'Set a PIN first to approve.' });
      }
      const pin = String(body?.pin || '').trim();
      if (!isValidPin(pin)) return Response.json({ ok: false, status: 'awaiting_pin', error: 'Enter the PIN.' });
      const matches = await verifyPin(pin, card.gift_pin_salt, card.gift_pin_hash);
      if (matches) {
        await base44.asServiceRole.entities.GiftCard.update(card.id, { gift_pin_fail_count: 0, gift_pin_locked_until: null });
        await approve();
        return Response.json({ ok: true, status: 'approved' });
      }
      const gfails = (Number(card.gift_pin_fail_count) || 0) + 1;
      const glock = gfails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      await base44.asServiceRole.entities.GiftCard.update(card.id, { gift_pin_fail_count: gfails, gift_pin_locked_until: glock });
      if (glock) return Response.json({ ok: false, status: 'locked', until: glock, error: 'PIN locked after too many attempts.' });
      return Response.json({ ok: false, status: 'wrong_pin', fails_left: Math.max(0, 5 - gfails), error: 'Incorrect PIN.' });
    }

    // ── TILL: ask the customer to approve ──
    if (action === 'request') {
      const terminal = await findTerminal(body?.terminal_token);
      if (!terminal) return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const customer = await loadCustomer(
        base44,
        terminal.vendor_id,
        String(body?.customer_id || '')
      );
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

      const result = await requestAuthorization({
        base44,
        vendor_id: terminal.vendor_id,
        terminal_id: terminal.id,
        customer,
        amount: body?.amount,
        transaction_id: body?.transaction_id,
        cashier_id: terminal.id,
      });
      if (result.status === 'error') {
        return Response.json({ error: result.error }, { status: 400 });
      }
      return Response.json({ success: true, ...result });
    }

    // ── TILL: poll the approval ──
    if (action === 'status') {
      const terminal = await findTerminal(body?.terminal_token);
      if (!terminal) return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const auth = await loadAuthorization(base44, body?.authorization_id);
      if (!auth || String(auth.vendor_id || '') !== String(terminal.vendor_id || '')) {
        return Response.json({ error: 'Approval not found' }, { status: 404 });
      }

      // An approval nobody answered inside its window is expired — close it so
      // it can never be committed later.
      if (auth.status === 'awaiting_pin' && auth.expires_at && new Date(auth.expires_at).getTime() < Date.now()) {
        await base44.asServiceRole.entities.UdhaarAuthorization.updateMany(
          { id: auth.id, status: 'awaiting_pin' },
          { $set: { status: 'expired' } }
        );
        await pushAuthToDisplay(base44, { ...auth, status: 'expired' });
        return Response.json({ success: true, ...authView({ ...auth, status: 'expired' }) });
      }

      const customer = await loadCustomer(base44, auth.vendor_id, auth.customer_id);
      const lockedUntil = customer?.udhaar_pin_locked_until || '';
      return Response.json({
        success: true,
        ...authView(auth),
        locked_until: lockedUntil,
        pin_set: customer?.udhaar_pin_set === true,
      });
    }

    // ── CUSTOMER DISPLAY: approve with the PIN ──
    if (action === 'verify') {
      const session = await sessionByToken(base44, body?.session_token);
      if (!session) {
        return Response.json(
          { ok: false, status: 'ended', error: 'This display session has ended. Ask the cashier for a new code.' },
          { status: 409 }
        );
      }
      // The customer screen is a shared, public surface — bound the guessing
      // rate before a PIN is even compared.
      if (!rateLimit(`udhaar-pin:${session.id}`, PIN_ATTEMPT_MAX, PIN_ATTEMPT_WINDOW_MS)) {
        return Response.json(
          { ok: false, status: 'throttled', error: 'Too many attempts. Wait a minute and try again.' },
          { status: 429 }
        );
      }
      const result = await verifyAuthorizationPin({
        base44,
        authorization_id: body?.authorization_id || session.udhaar_auth?.id,
        pin: body?.pin,
        session_token: body?.session_token,
      });
      return Response.json(result);
    }

    // ── CUSTOMER DISPLAY: set the PIN (enrollment), which approves this charge ──
    if (action === 'set_pin') {
      const session = await sessionByToken(base44, body?.session_token);
      if (!session) {
        return Response.json(
          { ok: false, error: 'This display session has ended. Ask the cashier for a new code.' },
          { status: 409 }
        );
      }

      // ── Standalone enrollment: the pad is on screen with NO charge on it ──
      // The customer is the one the SERVER wrote onto this session (staff asked
      // for it from the customer record), never an id posted from the browser.
      if (session.udhaar_auth?.mode === 'enrollment') {
        // Single use: once the PIN is saved the state flips to 'enrolled', so a
        // saved QR link can never come back and change the customer's PIN.
        if (session.udhaar_auth?.status !== 'awaiting_enrollment') {
          return Response.json(
            { ok: false, error: 'This PIN link has already been used. Ask staff for a new one.' },
            { status: 409 }
          );
        }
        const enrolled = await loadCustomer(
          base44,
          session.vendor_id,
          String(session.udhaar_auth?.customer_id || '')
        );
        if (!enrolled) return Response.json({ ok: false, error: 'Customer not found' }, { status: 404 });

        const savedPin = await setCustomerPin({ base44, customer: enrolled, pin: body?.pin });
        if (!savedPin.ok) return Response.json(savedPin, { status: 400 });

        // Done: the pad can never be used again on this link, and the screen
        // shows the confirmation instead of the keypad.
        await base44.asServiceRole.entities.CustomerDisplaySession.updateMany(
          { id: session.id, status: 'live' },
          { $set: { udhaar_auth: { ...session.udhaar_auth, status: 'enrolled' } } }
        );
        return Response.json({ ok: true, pin_set: true, enrolled: true });
      }

      const auth = await loadAuthorization(base44, session.udhaar_auth?.id);
      if (!auth || String(auth.vendor_id || '') !== String(session.vendor_id || '')) {
        return Response.json(
          { ok: false, error: 'Ask the cashier to start the udhaar approval first.' },
          { status: 409 }
        );
      }
      // The PIN may only ever be set for the customer whose charge is on this
      // screen — never for an arbitrary id posted from a browser.
      if (body?.customer_id && String(body.customer_id) !== String(auth.customer_id)) {
        return Response.json({ ok: false, error: 'That customer is not on this screen.' }, { status: 403 });
      }

      const customer = await loadCustomer(base44, auth.vendor_id, auth.customer_id);
      if (!customer) return Response.json({ ok: false, error: 'Customer not found' }, { status: 404 });

      const saved = await setCustomerPin({ base44, customer, pin: body?.pin });
      if (!saved.ok) return Response.json(saved, { status: 400 });

      // Setting the PIN on the amount shown IS the approval — the customer is
      // looking at this charge while they choose it.
      let approved = false;
      if (auth.status === 'awaiting_pin') {
        const result = await approveAuthorization(base44, auth, {
          status: 'approved',
          method: 'customer_pin',
          needs_enrollment: false,
        });
        approved = result.ok;
      }

      return Response.json({ ok: true, pin_set: true, approved });
    }

    // ── TILL: manager override with their own PIN + a reason ──
    if (action === 'manager_override') {
      const terminal = await findTerminal(body?.terminal_token);
      if (!terminal) return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const auth = await loadAuthorization(base44, body?.authorization_id);
      if (!auth || String(auth.vendor_id || '') !== String(terminal.vendor_id || '')) {
        return Response.json({ error: 'Approval not found' }, { status: 404 });
      }

      const result = await overrideAuthorization({
        base44,
        authorization_id: auth.id,
        manager_pin: body?.manager_pin,
        reason: body?.reason,
      });
      if (!result.ok) return Response.json({ error: result.error }, { status: 403 });
      return Response.json({ success: true, ...result });
    }

    // ── TILL: a manager resets a customer's PIN (never sees it) ──
    if (action === 'reset_pin') {
      const terminal = await findTerminal(body?.terminal_token);
      if (!terminal) return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const customer = await loadCustomer(base44, terminal.vendor_id, String(body?.customer_id || ''));
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

      const gate = await requireManagerPin({
        client: base44.asServiceRole,
        vendorId: terminal.vendor_id,
        pin: body?.manager_pin,
        terminalId: terminal.id,
        action: 'udhaar PIN reset',
      });
      if (!gate.ok) return Response.json({ error: gate.error }, { status: gate.status });

      await resetCustomerPin({ base44, customer });
      return Response.json({ success: true, pin_set: false });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    return Response.json({ error: e?.message || 'Something went wrong.' }, { status: 500 });
  }
});