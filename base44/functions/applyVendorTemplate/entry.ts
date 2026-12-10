import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { applyTemplateToGroup, DESIGN_LOCK_ERROR, groupScope, isDesignLocked, resolveStoreProfile } from '../../shared/vendorTemplates.ts';

// APPLY A GROUP TEMPLATE — goes live on EVERY storefront in the group.
//
// Security model:
//  - the caller must be signed in;
//  - the caller's store (its PublicVendorProfile) must belong to the SAME scope
//    as the template — a template from another group is refused with 403;
//  - the caller's store must not be design-locked (admin lock, 403);
//  - only then is the group-wide write performed with the service role, because
//    it must touch profiles the caller cannot write through RLS.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const templateId = String(body.template_id || body.templateId || '').trim();
    if (!templateId) return Response.json({ error: 'template_id is required.' }, { status: 400 });

    const { vendorId, profile } = await resolveStoreProfile(base44, user, body.vendor_id);
    if (!profile) return Response.json({ error: 'Store profile not found.' }, { status: 400 });
    const scope = groupScope(profile);

    // A cloned branch never controls the group's design — it only receives it.
    // The flag lives on the store's own profile, never in the request body.
    if (isDesignLocked(profile)) {
      return Response.json({ error: DESIGN_LOCK_ERROR }, { status: 403 });
    }

    // Design lock: an admin can also freeze a store's design outright. That flag
    // lives on the store's own user record.
    const vendorUser = await base44.asServiceRole.entities.User
      .get(vendorId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (vendorUser?.design_locked === true) {
      return Response.json({ error: 'Your store’s design is locked. Ask an admin to unlock it.' }, { status: 403 });
    }

    const template = await base44.asServiceRole.entities.VendorTemplate
      .get(templateId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!template) return Response.json({ error: 'Template not found.' }, { status: 404 });
    if (String(template.group_id || '') !== scope) {
      return Response.json({ error: 'This template belongs to another group.' }, { status: 403 });
    }

    // Same group-wide write the scheduled runner performs — one implementation.
    let applied;
    try {
      applied = await applyTemplateToGroup(base44, template, profile);
    } catch (e: any) {
      return Response.json({ error: e.message }, { status: 500 });
    }

    return Response.json({
      ok: true,
      template_id: template.id,
      template_name: template.name,
      group_id: applied.scope,
      applied_to: applied.members,
      design_config: applied.design_config,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}