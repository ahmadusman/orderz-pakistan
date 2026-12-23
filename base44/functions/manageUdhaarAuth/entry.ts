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

const PIN_ATTEMPT_MAX = 12;
const PIN_ATTEMPT_WINDOW_MS = 60_000;

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const action = String(body?.action || '');

    const findTerminal = async (token: string) => {
      const clean = String(token || '').trim();
      if (!clean) return null;
      const rows = rowsOf(
        await base44.asServiceRole.entities.POSTerminal.filter({ terminal_token: clean })
      );
      const terminal = rows[0];
      if (!terminal || !terminal.is_activated || !terminal.is_active) return null;
      return terminal;
    };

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