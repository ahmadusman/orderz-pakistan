// touch redeploy festive ids
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  DESIGN_LOCK_ERROR,
  groupScope,
  isDesignLocked,
  previewColorsFromConfig,
  resolveStoreProfile,
  rowsOf,
  scopeProfiles,
  syncUserScope,
} from '../../shared/vendorTemplates.ts';

// MY TEMPLATES — CRUD for the group's saved design snapshots.
//
// Every action resolves the caller's scope from their own PublicVendorProfile
// (service role), so a store can only ever list or touch its own group's rows.
// Actions: list, save_current, fork_catalog, rename, duplicate, delete,
// schedule, cancel_schedule, apply_group_design (fan the master's live look out
// to every branch in the group).

const MAX_TEMPLATES = 100;

async function loadTemplate(base44, id, scope) {
  const row = await base44.asServiceRole.entities.VendorTemplate
    .get(String(id))
    .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
  if (!row) return { error: 'Template not found.', status: 404 };
  if (String(row.group_id || '') !== scope) return { error: 'This template belongs to another group.', status: 403 };
  return { row };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();

    const { vendorId, profile } = await resolveStoreProfile(base44, user, body.vendor_id);
    if (!profile) return Response.json({ error: 'Store profile not found.' }, { status: 400 });
    const scope = groupScope(profile);
    await syncUserScope(base44, vendorId, scope);

    // A cloned branch may SEE the group's template library but never change it:
    // save, fork, rename, duplicate, delete and schedule are all refused here,
    // server-side (the UI hiding the buttons is not the guard).
    if (action !== 'list' && isDesignLocked(profile)) {
      return Response.json({ error: DESIGN_LOCK_ERROR }, { status: 403 });
    }

    const list = async () => rowsOf(
      await base44.asServiceRole.entities.VendorTemplate.filter({ group_id: scope }, 'sort_order', MAX_TEMPLATES)
    );

    // Schedules are group-wide too, so they ride along with the template list.
    const schedules = async () => rowsOf(
      await base44.asServiceRole.entities.TemplateSchedule.filter({ group_id: scope }, '-apply_at', 100)
    );

    if (action === 'list') {
      return Response.json({
        ok: true,
        templates: await list(),
        schedules: await schedules(),
        group_id: scope,
        is_grouped: !!String(profile.group_id || '').trim(),
      });
    }

    if (action === 'save_current') {
      const name = String(body.name || '').trim();
      if (!name) return Response.json({ error: 'Give your template a name.' }, { status: 400 });
      const existing = await list();
      if (existing.length >= MAX_TEMPLATES) {
        return Response.json({ error: 'You have reached the template limit — delete one first.' }, { status: 400 });
      }
      // Snapshot the LIVE design the storefront is showing right now.
      let snapshot = profile.design_config;
      if (!snapshot || typeof snapshot !== 'object' || Object.keys(snapshot).length === 0) {
        const owner = await base44.asServiceRole.entities.User
          .get(vendorId)
          .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        snapshot = owner?.design_config || {};
      }
      const template = await base44.asServiceRole.entities.VendorTemplate.create({
        group_id: scope,
        created_by_vendor_id: vendorId,
        name,
        design_config: snapshot || {},
        preview_colors: previewColorsFromConfig(snapshot),
        is_current: false,
        source: 'vendor_saved',
        sort_order: existing.length,
      });
      return Response.json({ ok: true, template });
    }

    if (action === 'fork_catalog') {
      const catalogId = String(body.template_id || '').trim();
      if (!catalogId) return Response.json({ error: 'template_id is required.' }, { status: 400 });
      const catalog = await base44.asServiceRole.entities.DesignTemplate
        .get(catalogId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!catalog) return Response.json({ error: 'Template not found.' }, { status: 404 });
      if (catalog.published !== true) return Response.json({ error: 'That template is not published.' }, { status: 403 });
      const config = (catalog.published_config && Object.keys(catalog.published_config).length
        ? catalog.published_config
        : catalog.config) || {};
      const existing = await list();
      const colors = Array.isArray(catalog.preview_colors) && catalog.preview_colors.length
        ? catalog.preview_colors.slice(0, 3)
        : previewColorsFromConfig(config);
      const template = await base44.asServiceRole.entities.VendorTemplate.create({
        group_id: scope,
        created_by_vendor_id: vendorId,
        name: String(body.name || catalog.name || 'Catalog template').trim(),
        description: catalog.description || '',
        design_config: config,
        preview_colors: colors,
        is_current: false,
        source: 'catalog',
        sort_order: existing.length,
      });
      return Response.json({ ok: true, template });
    }

    if (action === 'rename') {
      const name = String(body.name || '').trim();
      if (!name) return Response.json({ error: 'Give your template a name.' }, { status: 400 });
      const { row, error, status } = await loadTemplate(base44, body.template_id, scope);
      if (error) return Response.json({ error }, { status });
      const template = await base44.asServiceRole.entities.VendorTemplate.update(row.id, { name });
      return Response.json({ ok: true, template });
    }

    if (action === 'duplicate') {
      const { row, error, status } = await loadTemplate(base44, body.template_id, scope);
      if (error) return Response.json({ error }, { status });
      const existing = await list();
      const template = await base44.asServiceRole.entities.VendorTemplate.create({
        group_id: scope,
        created_by_vendor_id: vendorId,
        name: `${row.name} copy`,
        description: row.description || '',
        design_config: row.design_config || {},
        preview_colors: Array.isArray(row.preview_colors) ? row.preview_colors : [],
        is_current: false,
        source: row.source || 'vendor_saved',
        sort_order: existing.length,
      });
      return Response.json({ ok: true, template });
    }

    if (action === 'delete') {
      const { row, error, status } = await loadTemplate(base44, body.template_id, scope);
      if (error) return Response.json({ error }, { status });
      await base44.asServiceRole.entities.VendorTemplate.delete(row.id);
      return Response.json({ ok: true, deleted: row.id });
    }

    if (action === 'schedule') {
      const { row, error, status } = await loadTemplate(base44, body.template_id, scope);
      if (error) return Response.json({ error }, { status });
      const applyAt = String(body.apply_at || '').trim();
      if (!applyAt || isNaN(new Date(applyAt).getTime())) {
        return Response.json({ error: 'Choose when the template should apply.' }, { status: 400 });
      }
      const recurrence = body.recurrence === 'yearly' ? 'yearly' : 'none';
      let revertId = String(body.revert_template_id || '').trim();
      let revertAt = String(body.revert_at || '').trim();
      if (revertId) {
        const revert = await loadTemplate(base44, revertId, scope);
        if (revert.error) return Response.json({ error: revert.error }, { status: revert.status });
        if (!revertAt || isNaN(new Date(revertAt).getTime())) {
          return Response.json({ error: 'Choose when the design should switch back.' }, { status: 400 });
        }
      } else {
        revertId = '';
        revertAt = '';
      }

      const payload: any = {
        group_id: scope,
        template_id: row.id,
        apply_at: new Date(applyAt).toISOString(),
        recurrence,
        status: 'pending',
      };
      if (revertId) {
        payload.revert_template_id = revertId;
        payload.revert_at = new Date(revertAt).toISOString();
      }
      const schedule = await base44.asServiceRole.entities.TemplateSchedule.create(payload);
      return Response.json({ ok: true, schedule });
    }

    if (action === 'cancel_schedule') {
      const scheduleId = String(body.schedule_id || '').trim();
      if (!scheduleId) return Response.json({ error: 'schedule_id is required.' }, { status: 400 });
      const row = await base44.asServiceRole.entities.TemplateSchedule
        .get(scheduleId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!row) return Response.json({ error: 'Schedule not found.' }, { status: 404 });
      if (String(row.group_id || '') !== scope) {
        return Response.json({ error: 'This schedule belongs to another group.' }, { status: 403 });
      }
      if (row.status === 'cancelled' || row.status === 'reverted') {
        return Response.json({ ok: true, schedule: row });
      }
      const schedule = await base44.asServiceRole.entities.TemplateSchedule.update(row.id, { status: 'cancelled' });
      return Response.json({ ok: true, schedule });
    }

    // Fan the master's just-published look out to every branch in the group.
    // The master's Design Studio calls this right after it publishes its own
    // storefront, so a design change reaches every branch immediately. A design-
    // locked branch is already refused above — it only ever receives the look.
    if (action === 'apply_group_design') {
      const incoming = body.design_config;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return Response.json({ error: 'design_config is required.' }, { status: 400 });
      }
      // Brand assets travel with the look (logo + header image). Banners and the
      // physical branch details (address, hours, contact, payments) never do.
      const brand: Record<string, any> = {};
      for (const f of ['vendor_logo_url', 'vendor_logo_bg_color', 'vendor_header_bg_image']) {
        if (body[f] !== undefined) brand[f] = body[f];
      }
      // Each branch keeps its OWN location identity — its branch label, linked-
      // branches list and branch-picker toggle — so the picker still shows the
      // right names. Everything else of the look comes from the master.
      const BRANCH_OWN = ['branch_label', 'branch_links', 'branch_selector_enabled'];
      const members = await scopeProfiles(base44, profile);
      const results = await Promise.allSettled(members.map(async (member: any) => {
        const own = (member?.design_config && typeof member.design_config === 'object') ? member.design_config : {};
        const merged: Record<string, any> = { ...incoming };
        for (const k of BRANCH_OWN) {
          if (own[k] !== undefined) merged[k] = own[k];
        }
        await base44.asServiceRole.entities.PublicVendorProfile.update(member.id, { design_config: merged, ...brand });
        // Keep each store's own studio draft (User.design_config) in step, so a
        // branch admin opening the Studio sees the live look, and the RLS group
        // mirror stays correct.
        try {
          await base44.asServiceRole.entities.User.update(member.vendor_id, { design_config: merged, ...brand, group_id: scope });
        } catch (_) {
          // Unclaimed admin listing with no user record — the storefront still updated.
        }
      }));
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed) {
        return Response.json({ error: `Could not update ${failed} of ${members.length} branches. Please try again.` }, { status: 500 });
      }
      return Response.json({ ok: true, applied_to: members.length, group_id: scope });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}