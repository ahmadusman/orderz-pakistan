import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const DEFAULT_BRANCH_LIMIT = 5;

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const action = body.action;

    // ── CREATE BRANCH ──────────────────────────────────────────────
    if (action === 'create') {
      if (!String(body.branch_name || '').trim()) {
        return Response.json({ error: 'branch_name is required' }, { status: 400 });
      }

      // Admin creating a branch ON BEHALF OF another vendor. The role is read
      // from the session, never the body: a non-admin who passes
      // parent_vendor_id is ignored and creates under their own account.
      const adminOnBehalf = user.role === 'admin'
        && Boolean(body.parent_vendor_id)
        && body.parent_vendor_id !== user.id;

      const parentVendorId = adminOnBehalf ? body.parent_vendor_id : user.id;

      // A branch is a sub-location of ONE vendor: it inherits that vendor's
      // menu, design, loyalty and gift cards by carrying the same vendor id.
      //
      // The parent is resolved by its PublicVendorProfile FIRST: an unclaimed
      // admin-created listing has a generated vendor_id and NO User record, and
      // it must still be able to own branches. The User row (when there is one)
      // only fills what the profile leaves blank.
      let parentRecord = user;
      let parentProfile = null;
      if (adminOnBehalf) {
        const profiles = await base44.asServiceRole.entities.PublicVendorProfile
          .filter({ vendor_id: parentVendorId });
        parentProfile = profiles[0] || null;
        // A generated vendor_id (UUID) is not a User record id, and asking for
        // one throws — the profile above is then the only parent record.
        try {
          const targets = await base44.asServiceRole.entities.User.filter({ id: parentVendorId });
          parentRecord = targets[0] || null;
        } catch {
          parentRecord = null;
        }
        if (!parentProfile && !parentRecord) {
          return Response.json({ error: 'Vendor not found' }, { status: 404 });
        }
      }

      const pickConfig = (key, fallback) => {
        const raw = adminOnBehalf
          ? [parentProfile?.[key], parentRecord?.[key]].find((v) => v !== undefined && v !== null && v !== ''
            && !(typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0))
          : parentRecord?.[key];
        return raw === undefined || raw === null || raw === '' ? fallback : raw;
      };

      // Branch limit. A vendor needs a yearly subscription; an admin acting on
      // a vendor's behalf bypasses that gate, and going over the limit is
      // allowed (with a warning) instead of refused.
      const isYearly = parentRecord?.is_yearly_subscriber === true;
      const override = parentRecord?.branch_limit_override;
      const vendorLimit = (override != null && override > 0) ? override : (isYearly ? DEFAULT_BRANCH_LIMIT : 0);

      if (!adminOnBehalf && vendorLimit === 0) {
        return Response.json({
          error: 'A yearly subscription is required to create franchise branches. Please upgrade to a yearly plan.'
        }, { status: 403 });
      }

      const limit = adminOnBehalf
        ? ((override != null && override > 0) ? override : DEFAULT_BRANCH_LIMIT)
        : vendorLimit;

      // Count existing branches (service role for accurate count)
      const existing = await base44.asServiceRole.entities.Branch.filter({ parent_vendor_id: parentVendorId });
      let warning;
      if (existing.length >= limit) {
        if (!adminOnBehalf) {
          return Response.json({
            error: `Branch limit reached (${existing.length}/${limit}). You can request more branches from the admin.`
          }, { status: 403 });
        }
        warning = `This vendor is over its branch limit (${existing.length}/${limit}). The branch was created anyway.`;
      }

      // Create branch, inheriting relevant config from parent
      const slug = (body.branch_name || 'branch').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

      // H14: Branch.create is locked to admin-only at the entity RLS so a vendor
      // can't self-grant branches by writing the entity directly and bypassing the
      // limit + yearly-subscription gate above. The limit-checked creation therefore
      // runs as service role (which bypasses RLS) — this function is now the ONLY
      // way a branch is created, and the checks above are its single gate.
      const branch = await base44.asServiceRole.entities.Branch.create({
        parent_vendor_id: parentVendorId,
        parent_vendor_name: pickConfig('vendor_store_name', 'Unknown'),
        branch_name: body.branch_name,
        branch_store_name: body.branch_store_name || body.branch_name,
        branch_slug: slug,
        branch_logo_url: body.branch_logo_url || pickConfig('vendor_logo_url', ''),
        branch_location: body.branch_location || { lat: 0, lng: 0, address: '' },
        branch_phone: body.branch_phone || pickConfig('vendor_phone', ''),
        branch_whatsapp: body.branch_whatsapp || pickConfig('vendor_whatsapp', ''),
        branch_email: body.branch_email || pickConfig('vendor_email', ''),
        branch_manager_name: body.branch_manager_name || '',
        branch_manager_phone: body.branch_manager_phone || '',
        is_active: true,
        orders_paused: false,
        branch_operating_hours: body.branch_operating_hours || pickConfig('vendor_operating_hours', {}),
        branch_delivery_config: body.branch_delivery_config || pickConfig('vendor_delivery_config', { type: 'none' }),
        branch_delivery_radius: body.branch_delivery_radius || pickConfig('vendor_delivery_radius', 5),
        branch_currency: pickConfig('vendor_currency', 'USD'),
        branch_tax: pickConfig('vendor_tax', { name: '', percentage: 0 }),
        branch_payment_methods: body.branch_payment_methods || pickConfig('vendor_payment_methods', {}),
        design_config: pickConfig('design_config', {}),
        total_orders: 0,
        total_revenue: 0
      });

      // IMPORT cleanup (admin only): retire the UNCLAIMED listing the details
      // were imported from so the same restaurant isn't left behind as a
      // duplicate. A claimed vendor is never deleted here — that would remove a
      // real business's live store — and neither is the parent itself.
      let deleted_source = false;
      if (adminOnBehalf && body.delete_source_vendor_id
        && body.delete_source_vendor_id !== parentVendorId) {
        const sources = await base44.asServiceRole.entities.PublicVendorProfile
          .filter({ vendor_id: body.delete_source_vendor_id });
        const source = sources[0];
        if (source && source.claim_status === 'unclaimed') {
          await base44.asServiceRole.entities.MenuItem.deleteMany({ vendor_id: source.vendor_id });
          await base44.asServiceRole.entities.Category.deleteMany({ vendor_id: source.vendor_id });
          await base44.asServiceRole.entities.PublicVendorProfile.delete(source.id);
          deleted_source = true;
        }
      }

      return Response.json({
        success: true,
        branch,
        remaining: Math.max(0, limit - existing.length - 1),
        deleted_source,
        ...(warning ? { warning } : {})
      });
    }

    // ── DELETE BRANCH ───────────────────────────────────────────────
    if (action === 'delete') {
      const branchId = body.branch_id;
      if (!branchId) return Response.json({ error: 'branch_id is required' }, { status: 400 });

      // Verify ownership
      const branches = await base44.entities.Branch.filter({ id: branchId, parent_vendor_id: user.id });
      if (branches.length === 0) {
        return Response.json({ error: 'Branch not found or not owned by you' }, { status: 404 });
      }

      await base44.entities.Branch.delete(branchId);
      return Response.json({ success: true });
    }

    // ── TOGGLE BRANCH STATUS (activate/suspend) ────────────────────
    if (action === 'toggle_status') {
      const branchId = body.branch_id;
      if (!branchId) return Response.json({ error: 'branch_id is required' }, { status: 400 });

      const branches = await base44.entities.Branch.filter({ id: branchId, parent_vendor_id: user.id });
      if (branches.length === 0) {
        return Response.json({ error: 'Branch not found or not owned by you' }, { status: 404 });
      }

      const branch = branches[0];
      const newActive = !branch.is_active;
      const updated = await base44.entities.Branch.update(branchId, {
        is_active: newActive,
        orders_paused: newActive ? false : true
      });

      return Response.json({ success: true, branch: updated });
    }

    // ── SYNC MENU TO BRANCH (mark sync timestamp) ──────────────────
    if (action === 'sync_menu') {
      const branchId = body.branch_id;
      if (!branchId) return Response.json({ error: 'branch_id is required' }, { status: 400 });

      const branches = await base44.entities.Branch.filter({ id: branchId, parent_vendor_id: user.id });
      if (branches.length === 0) {
        return Response.json({ error: 'Branch not found or not owned by you' }, { status: 404 });
      }

      const updated = await base44.entities.Branch.update(branchId, {
        menu_synced_at: new Date().toISOString()
      });

      return Response.json({ success: true, branch: updated });
    }

    // ── ADMIN: SET BRANCH LIMIT OVERRIDE ───────────────────────────
    if (action === 'admin_set_limit') {
      if (user.role !== 'admin') {
        return Response.json({ error: 'Admin access required' }, { status: 403 });
      }

      const targetVendorId = body.vendor_id;
      const newLimit = body.branch_limit_override;

      if (!targetVendorId) return Response.json({ error: 'vendor_id is required' }, { status: 400 });

      await base44.asServiceRole.entities.User.update(targetVendorId, {
        branch_limit_override: newLimit,
        is_yearly_subscriber: true
      });

      return Response.json({ success: true });
    }

    return Response.json({ error: 'Invalid action. Use: create, delete, toggle_status, sync_menu, admin_set_limit' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});