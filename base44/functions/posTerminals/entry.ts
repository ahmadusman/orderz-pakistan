import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { isEntitledCapped, isAdminDisabled } from '../../shared/planGating.ts';
import {
  generateTerminalToken,
  getPlatformSettings,
  resolveActingVendor,
} from '../../shared/posTerminalAdmin.ts';

// POS terminal management for the vendor dashboard (list / create / delete).
//
// Split out of managePOSTerminal, which is at its size limit — and because these
// three dashboard actions need one thing it could not do: act for the vendor an
// ADMIN is viewing (resolveActingVendor). The gate itself is unchanged: same
// plan cap, same resolved PlatformSettings, same isAdminDisabled rule the till
// enforces, so the dashboard and the till can no longer disagree.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { action } = body;

    const vendor = await resolveActingVendor(base44, body.vendor_id);
    if (!vendor) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (action === 'list_terminals') {
      const terminals = await base44.asServiceRole.entities.POSTerminal.filter({
        vendor_id: vendor.id,
      });
      return Response.json({
        success: true,
        terminals: terminals.map((t) => ({
          id: t.id,
          terminal_token: t.terminal_token,
          terminal_name: t.terminal_name,
          terminal_type: t.terminal_type || 'counter',
          assigned_section: t.assigned_section || '',
          is_activated: t.is_activated,
          is_active: t.is_active,
          menu_filter_mode: t.menu_filter_mode || 'all',
          assigned_menu_item_ids: t.assigned_menu_item_ids || [],
          last_login_date: t.last_login_date,
          created_date: t.created_date,
        })),
      });
    }

    if (action === 'generate_token') {
      const ps = await getPlatformSettings(base44);
      // A vendor whose plan does not include POS cannot create a terminal.
      if (!isEntitledCapped(vendor.subscription_package, 'pos', vendor.is_claimed_listing, ps))
        return Response.json(
          { error: 'Your plan does not include the POS system. Upgrade to All-in-One to create a POS terminal.' },
          { status: 403 },
        );
      if (isAdminDisabled(ps, vendor.id, 'pos'))
        return Response.json(
          { error: 'The POS system is switched off for this restaurant by your platform administrator. Ask your admin to turn it back on under Admin → Feature Control.' },
          { status: 403 },
        );

      const token = generateTerminalToken();
      const terminal = await base44.asServiceRole.entities.POSTerminal.create({
        vendor_id: vendor.id,
        terminal_token: token,
        terminal_name: body.terminal_name || 'POS Terminal',
        terminal_type: body.terminal_type || 'counter',
        assigned_section: body.assigned_section || '',
        // Waiter tablets have no device-PIN activation step — their person-layer
        // is the staff PIN — so they are usable the moment the token exists.
        is_activated: body.terminal_type === 'waiter',
        is_active: true,
      });
      return Response.json({
        success: true,
        terminal_id: terminal.id,
        token,
        terminal_name: terminal.terminal_name,
      });
    }

    if (action === 'delete_terminal') {
      const terminal = await base44.asServiceRole.entities.POSTerminal.get(body.terminal_id);
      if (!terminal || terminal.vendor_id !== vendor.id)
        return Response.json({ error: 'Not found' }, { status: 404 });

      await base44.asServiceRole.entities.POSTerminal.delete(body.terminal_id);
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});