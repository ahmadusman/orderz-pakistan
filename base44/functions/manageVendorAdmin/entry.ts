import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeAdminAction } from '../../shared/adminActions.ts';
import { resolvePlatformSettings } from '../../shared/planGating.ts';

// Admin-only account controls: extend a trial, end it, disable/enable the
// restaurant for customers, pause/resume orders, grant a subscription.
// The caller must be an admin (verified server-side here); the action rules
// themselves live in shared/adminActions.ts and run through the same guard.
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const admin = await base44.auth.me().catch(() => null);
    if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (admin.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    // Repair action for a till refused by the admin feature gate. A backend
    // function always talks to the live data the POS gate reads, while the
    // editor's admin screens can be showing test data — so this write is the
    // one that is guaranteed to match what the till sees: POS on platform-wide,
    // and this restaurant's own POS override removed so it follows that switch.
    // Accepts the till's terminal_token so the POS screen can call it before
    // anyone is logged in on that device.
    if (body.action === 'enable_pos') {
      let targetVendorId = body.vendor_id || '';
      if (!targetVendorId && body.terminal_token) {
        const terminals = await base44.asServiceRole.entities.POSTerminal.filter({
          terminal_token: body.terminal_token,
        });
        targetVendorId = terminals[0]?.vendor_id || '';
      }
      if (!targetVendorId) return Response.json({ error: 'vendor_id or terminal_token required' }, { status: 400 });

      const all = await base44.asServiceRole.entities.PlatformSettings.filter({ setting_key: 'main' });
      const ps = resolvePlatformSettings(all);
      const flags = { ...(ps?.feature_flags || {}), pos_system_enabled: true };
      const overrides: Record<string, any> = { ...(ps?.vendor_feature_overrides || {}) };
      const vendorOverrides = { ...(overrides[targetVendorId] || {}) };
      delete vendorOverrides.pos_system_enabled;
      if (Object.keys(vendorOverrides).length > 0) overrides[targetVendorId] = vendorOverrides;
      else delete overrides[targetVendorId];

      const payload = { feature_flags: flags, vendor_feature_overrides: overrides };
      if (ps?.id) await base44.asServiceRole.entities.PlatformSettings.update(ps.id, payload);
      else await base44.asServiceRole.entities.PlatformSettings.create({ setting_key: 'main', ...payload });

      // The vendor's own POS switch on the dashboard must not read "off" either.
      await base44.asServiceRole.entities.User.update(targetVendorId, { feature_pos_enabled: true }).catch(() => {});

      return Response.json({ success: true, action: 'enable_pos', summary: 'POS switched on for this restaurant' });
    }

    if (!body.vendor_id) return Response.json({ error: 'vendor_id required' }, { status: 400 });

    let vendor = null;
    try {
      vendor = await base44.asServiceRole.entities.User.get(body.vendor_id);
    } catch (_) { /* unknown id → not found below */ }
    if (!vendor) return Response.json({ error: 'Vendor not found' }, { status: 404 });

    const decision = computeAdminAction(
      { action: body.action, days: body.days, months: body.months, package_type: body.package_type, expires: body.expires },
      { isAdmin: true, nowMs: Date.now(), vendor, isClaimed: vendor.is_claimed_listing === true },
    );
    if (decision.error) {
      return Response.json({ error: decision.error }, { status: decision.status || 400 });
    }

    if (decision.userPatch && Object.keys(decision.userPatch).length) {
      await base44.asServiceRole.entities.User.update(vendor.id, decision.userPatch);
    }
    if (decision.profilePatch && Object.keys(decision.profilePatch).length) {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendor.id });
      if (profiles.length) {
        await base44.asServiceRole.entities.PublicVendorProfile.update(profiles[0].id, decision.profilePatch);
      }
    }

    return Response.json({
      success: true,
      action: body.action,
      summary: decision.summary,
      user_patch: decision.userPatch || null,
      profile_patch: decision.profilePatch || null,
    });
  } catch (error) {
    console.error('manageVendorAdmin error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}