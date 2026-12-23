// ON-DEMAND UDHAAR PIN ENROLLMENT — HTTP surface.
//
// The customer sets their own PIN; staff never see it and no staff screen ever
// renders a keypad. This endpoint only puts the pad on the customer's screen
// (the till's display, or their own phone from the QR) and reports whether the
// PIN has been set yet.
//
//   request → attach the "Set your Udhaar PIN" pad to the display session
//             (reset first when the customer already has a PIN — manager proof
//             and a reason are required, and the reset is logged)
//   status  → what that pad is showing, and whether the PIN is now set
//
// Two callers, two proofs, same as the charge flow: the till proves itself with
// its terminal token, the back office with a signed-in vendor session.
//
// Nothing here accepts, returns or logs a PIN, a hash or a salt. The PIN is
// posted by the display to manageUdhaarAuth's set_pin, which hashes it.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadCustomer,
  resetCustomerPin,
  sessionByToken,
  startEnrollment,
} from '../../shared/udhaarAuth.ts';
import { requireManagerPin } from '../../shared/managerPin.ts';
import { findTerminalByToken } from '../../shared/terminalLookup.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const action = String(body?.action || 'request');

    // ── THE CUSTOMER'S SCREEN: is the pad still up, and is the PIN set? ──
    // Public by design: the display session token is the proof, exactly as it
    // is for the charge approval.
    if (action === 'status') {
      // By id when the caller already knows it: this is polled every 2.5s while
      // the customer sets their PIN, and a filtered list per tick is what the
      // platform's entity_list budget rejects.
      const session = await sessionByToken(base44, body?.session_token, body?.session_id);
      if (!session) return Response.json({ success: true, status: 'ended', pin_set: false });

      const customerId = String(session.udhaar_auth?.customer_id || '');
      const customer = customerId
        ? await loadCustomer(base44, session.vendor_id, customerId)
        : null;

      return Response.json({
        success: true,
        status: session.udhaar_auth?.status || 'ended',
        mode: session.udhaar_auth?.mode || '',
        customer_name: session.udhaar_auth?.customer_name || '',
        pin_set: customer?.udhaar_pin_set === true,
        locked_until: customer?.udhaar_pin_locked_until || '',
        expires_at: session.expires_at || '',
      });
    }

    if (action !== 'request') {
      return Response.json({ error: 'Unknown action' }, { status: 400 });
    }

    // ── WHO IS ASKING: the till, or a signed-in vendor ──
    let vendor_id = '';
    let terminal_id = '';
    let terminal_name = '';
    const token = String(body?.terminal_token || '').trim();

    if (token) {
      const terminal = await findTerminalByToken(base44, token);
      if (!terminal || !terminal.is_activated || !terminal.is_active) {
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
      }
      vendor_id = terminal.vendor_id;
      terminal_id = terminal.id;
      terminal_name = terminal.terminal_name || '';
    } else {
      const me = await base44.auth.me().catch(() => null);
      if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      // Admin impersonation is the only case where the body may name a vendor.
      const requested = String(body?.vendor_id || '').trim();
      vendor_id = me.role === 'admin' && requested ? requested : me.id;
    }

    const customer = await loadCustomer(base44, vendor_id, String(body?.customer_id || ''));
    if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

    // ── A customer who ALREADY has a PIN is a security change ──
    // Clearing it must be a manager decision, with a written reason, and it is
    // recorded on the staff trail. The old PIN is never shown to anyone.
    let resetBy: any = null;
    if (customer.udhaar_pin_set === true) {
      const reason = String(body?.reason || '').trim();
      if (!reason) {
        return Response.json(
          {
            error: 'Give a reason for resetting this customer’s Udhaar PIN.',
            manager_required: true,
          },
          { status: 400 }
        );
      }

      const gate = await requireManagerPin({
        client: base44.asServiceRole,
        vendorId: vendor_id,
        pin: body?.manager_pin,
        terminalId: terminal_id,
        action: 'udhaar PIN reset',
      });
      if (!gate.ok) {
        return Response.json(
          { error: gate.error, manager_required: true },
          { status: gate.status }
        );
      }

      await resetCustomerPin({ base44, customer });
      resetBy = { manager: gate.manager, reason };

      try {
        await base44.asServiceRole.entities.StaffActivityLog.create({
          vendor_id,
          staff_id: gate.manager.id,
          staff_name: gate.manager.name,
          action_type: 'settings_changed',
          action_description: `Reset the Udhaar PIN of ${
            customer.customer_name || 'a customer'
          } — reason: ${reason}`,
          related_entity_type: 'Customer',
          related_entity_id: customer.id,
          // Only the activity log's declared metadata keys survive a write, so
          // the reason lives in the description and the manager in staff_id/name.
          metadata: {
            terminal_id,
            terminal_name,
            old_value: 'pin_set',
            new_value: 'pin_cleared',
          },
        });
      } catch {
        // The reset already happened; a failed log line must not undo it.
      }
    }

    // ── Put the pad on the customer's screen ──
    const enrollment = await startEnrollment({
      base44,
      vendor_id,
      terminal_id,
      customer,
    });
    const sessionToken = enrollment.session.session_token;

    return Response.json({
      success: true,
      customer_name: customer.customer_name || '',
      pin_set: false,
      reset: !!resetBy,
      manager_name: resetBy?.manager?.name || '',
      session_token: sessionToken,
      // So the waiting screen polls that session by id, never by list.
      session_id: enrollment.session.id,
      url_path: `/CustomerDisplay?token=${sessionToken}`,
      // false = the pad went onto the till's own display; true = the customer
      // has to open the QR on their phone.
      qr_required: enrollment.created === true,
      expires_at: enrollment.session.expires_at,
    });
  } catch (e: any) {
    return Response.json({ error: e?.message || 'Something went wrong.' }, { status: 500 });
  }
});