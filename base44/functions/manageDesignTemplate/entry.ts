import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { validateTemplateConfig, sanitizeCapturedConfig, clampTemplateConfig } from '../../shared/designTemplateValidation.ts';
import { validateOverlayConfig } from '../../shared/seasonalOverlay.ts';
import { THEME_PRESETS } from '../../shared/themePresets.ts';

// Single backend entry point for the admin Design Template manager.
// Actions: save (draft), publish, unpublish, delete, capture (from a vendor),
// apply (snapshot a published template into a vendor's draft), seed.
//
// Security model (Part constraints):
//  - save/publish/unpublish/delete/capture/seed: admin-only (403 otherwise).
//  - apply: any authenticated vendor may apply a PUBLISHED template to their own
//    draft; admins may target another vendor. Applying returns the frozen
//    published_config — the studio copies it into the in-memory draft. Nothing
//    is stored as a live reference (Part 4 snapshot semantics).
//  - Vendors can never create or edit templates (entity RLS enforces this too).

function requireAdmin(user) {
  return user && user.role === 'admin';
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    // ---------- SAVE (create or update draft) ----------
    if (action === 'save') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const templateType = ['overlay', 'preset', 'theme'].includes(body.template_type) ? body.template_type : 'theme';
      const rawConfig = body.config || {};
      let config = rawConfig;
      let warnings: any[] = [];
      if (templateType === 'overlay') {
        const ov = validateOverlayConfig(rawConfig);
        if (ov.errors.length) return Response.json({ error: 'Overlay has invalid settings', errors: ov.errors }, { status: 400 });
        warnings = ov.warnings;
      } else {
        const v = validateTemplateConfig(rawConfig);
        if (v.errors.length) return Response.json({ error: 'Template has invalid settings', errors: v.errors }, { status: 400 });
        const n = clampTemplateConfig(rawConfig);
        config = n.config;
        warnings = [...v.warnings, ...n.warnings];
      }

      const meta = {
        name: String(body.name || '').trim(),
        description: String(body.description || '').trim(),
        category: body.category || 'general',
        market: body.market || 'both',
        cuisine_tags: Array.isArray(body.cuisine_tags) ? body.cuisine_tags : [],
        plan_requirement: body.plan_requirement || null,
        sort_order: Number(body.sort_order || 0),
        seasonal_window: body.seasonal_window || { enabled: false },
        preview_colors: Array.isArray(body.preview_colors) ? body.preview_colors : [],
        legacy_id: body.legacy_id || null,
        template_type: templateType,
      };
      if (!meta.name) return Response.json({ error: 'Name is required' }, { status: 400 });

      const versionEntry = {
        version: 1,
        config,
        saved_by_id: user.id,
        saved_by_name: user.full_name || user.email,
        saved_at: new Date().toISOString(),
        published: false,
        note: 'Initial draft',
      };

      if (body.id) {
        const existing = await base44.asServiceRole.entities.DesignTemplate.get(String(body.id));
        const versions = Array.isArray(existing.versions) ? existing.versions : [];
        const nextVersion = (versions.reduce((m, v) => Math.max(m, v.version || 0), 0) || 0) + 1;
        const updated = await base44.asServiceRole.entities.DesignTemplate.update(String(body.id), {
          ...meta,
          config,
          versions: [...versions, { ...versionEntry, version: nextVersion, note: body.note || 'Draft edit' }].slice(-50),
        });
        return Response.json({ template: updated, warnings });
      }
      const created = await base44.asServiceRole.entities.DesignTemplate.create({
        ...meta,
        config,
        published: false,
        published_config: {},
        versions: [versionEntry],
        applied_count: 0,
        applied_vendor_ids: [],
      });
      return Response.json({ template: created, warnings });
    }

    // ---------- PUBLISH ----------
    if (action === 'publish') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const t = await base44.asServiceRole.entities.DesignTemplate.get(String(body.id));
      if (t.template_type === 'overlay') {
        const ov = validateOverlayConfig(t.config || {});
        if (ov.errors.length) return Response.json({ error: 'Cannot publish an invalid overlay', errors: ov.errors }, { status: 400 });
      } else {
        const { errors } = validateTemplateConfig(t.config || {});
        if (errors.length) return Response.json({ error: 'Cannot publish an invalid template', errors }, { status: 400 });
      }
      const versions = Array.isArray(t.versions) ? t.versions : [];
      const nextVersion = (versions.reduce((m, v) => Math.max(m, v.version || 0), 0) || 0) + 1;
      const updated = await base44.asServiceRole.entities.DesignTemplate.update(String(body.id), {
        published: true,
        published_config: t.config || {},
        versions: [...versions, {
          version: nextVersion, config: t.config || {},
          saved_by_id: user.id, saved_by_name: user.full_name || user.email,
          saved_at: new Date().toISOString(), published: true, note: 'Published',
        }].slice(-50),
      });
      return Response.json({ template: updated });
    }

    // ---------- UNPUBLISH ----------
    if (action === 'unpublish') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const updated = await base44.asServiceRole.entities.DesignTemplate.update(String(body.id), { published: false });
      return Response.json({ template: updated });
    }

    // ---------- DELETE ----------
    if (action === 'delete') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      await base44.asServiceRole.entities.DesignTemplate.delete(String(body.id));
      return Response.json({ ok: true });
    }

    // ---------- CAPTURE FROM A VENDOR ----------
    if (action === 'capture') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const vendorId = String(body.vendor_id || '');
      if (!vendorId) return Response.json({ error: 'vendor_id is required' }, { status: 400 });
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      const profile = profiles[0];
      if (!profile) return Response.json({ error: 'Vendor profile not found' }, { status: 404 });
      const rawConfig = profile.design_config || {};
      const config = sanitizeCapturedConfig(rawConfig);
      const preview = [
        config.primary_color, config.background_color, config.secondary_color, config.accent_color,
      ].filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c));
      return Response.json({
        config,
        preview_colors: preview,
        vendor_name: profile.vendor_store_name || '',
      });
    }

    // ---------- APPLY (snapshot into a vendor's draft) ----------
    if (action === 'apply') {
      const templateId = String(body.template_id || '');
      const targetId = (requireAdmin(user) && body.target_vendor_id) ? String(body.target_vendor_id) : user.id;
      const t = await base44.asServiceRole.entities.DesignTemplate.get(templateId);
      if (!t) return Response.json({ error: 'Template not found' }, { status: 404 });
      if (!t.published) return Response.json({ error: 'This template is not published yet' }, { status: 403 });
      // Analytics: count this application. Never a live dependency.
      const ids = Array.isArray(t.applied_vendor_ids) ? t.applied_vendor_ids : [];
      const update: any = { applied_count: (t.applied_count || 0) + 1 };
      if (!ids.includes(targetId)) update.applied_vendor_ids = [...ids, targetId];
      await base44.asServiceRole.entities.DesignTemplate.update(templateId, update);
      // Record which template the vendor applied + when, inside design_config
      // (analytics only — the studio copies published_config into the draft;
      // this field is never read as a live reference).
      try {
        const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: targetId });
        if (profiles[0]) {
          const dc = { ...(profiles[0].design_config || {}), _applied_template: { id: templateId, name: t.name, at: new Date().toISOString() } };
          await base44.asServiceRole.entities.PublicVendorProfile.update(profiles[0].id, { design_config: dc });
        }
      } catch { /* analytics best-effort */ }
      return Response.json({ config: t.published_config || {}, template_id: templateId, template_name: t.name });
    }

    // ---------- SEED (one-time migration of hardcoded templates) ----------
    if (action === 'seed') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const incoming = Array.isArray(body.templates) ? body.templates : [];
      if (!incoming.length) return Response.json({ error: 'No templates supplied' }, { status: 400 });

      // Idempotent per-template: a template is skipped only if a record with the
      // same legacy_id already exists. This lets an admin re-run the seed after
      // adding definitions without duplicating stored ones, and no longer refuses
      // the whole batch just because presets (or other templates) occupy the table.
      const existing = await base44.asServiceRole.entities.DesignTemplate.filter({}, undefined, 500);
      const existingLegacyIds = new Set(existing.map((t) => t.legacy_id).filter(Boolean));

      const created: string[] = [];
      const skipped: string[] = [];
      const invalid: { id: string | null; errors: any[] }[] = [];
      const records: any[] = [];
      incoming.forEach((t, i) => {
        const legacyId = t.legacy_id || t.id || null;
        if (legacyId && existingLegacyIds.has(legacyId)) { skipped.push(legacyId); return; }
        const config = t.config || {};
        const { errors } = validateTemplateConfig(config);
        if (errors.length) { invalid.push({ id: legacyId, errors }); return; }
        records.push({
          name: t.name,
          description: t.description || '',
          category: t.category || 'general',
          market: t.market || 'both',
          cuisine_tags: t.cuisine_tags || [],
          plan_requirement: t.plan_requirement || null,
          published: true,
          config,
          published_config: config,
          preview_colors: t.preview_colors || [],
          sort_order: t.sort_order != null ? t.sort_order : i,
          seasonal_window: t.seasonal_window || { enabled: false },
          legacy_id: legacyId,
          template_type: t.template_type || 'theme',
          versions: [{
            version: 1, config,
            saved_by_id: user.id, saved_by_name: user.full_name || user.email,
            saved_at: new Date().toISOString(), published: true, note: 'Migrated from hardcoded definitions',
          }],
          applied_count: 0,
          applied_vendor_ids: [],
        });
        created.push(legacyId || `#${i}`);
      });

      if (records.length) await base44.asServiceRole.entities.DesignTemplate.bulkCreate(records);
      return Response.json({ seeded: records.length, created, skipped, invalid });
    }

    // ---------- SEED PRESETS (bundled theme presets) ----------
    // Idempotent: presets already in the DB (matched by name) are skipped, so an
    // admin can re-run this after adding a new preset without duplicating the
    // existing ones. Unlike the one-time `seed` migration above, this is NOT
    // blocked by the presence of theme/overlay templates.
    if (action === 'seed_presets') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      // Match by legacy_id OR name so re-running after adding a preset never
      // duplicates one that already exists (some older presets may carry a
      // legacy_id, some only a name). Report invalid presets instead of silently
      // dropping them — an out-of-range value surfaces here rather than the
      // preset quietly disappearing from the set.
      const existing = await base44.asServiceRole.entities.DesignTemplate.filter({ template_type: 'preset' }, undefined, 100);
      const existingKeys = new Set<string>();
      existing.forEach((t) => { if (t.legacy_id) existingKeys.add(t.legacy_id); if (t.name) existingKeys.add(t.name); });

      const created: string[] = [];
      const skipped: string[] = [];
      const invalid: { id: string | null; errors: any[] }[] = [];
      const toCreate: any[] = [];
      THEME_PRESETS.forEach((p, i) => {
        const legacyId = p.legacy_id || null;
        if ((legacyId && existingKeys.has(legacyId)) || existingKeys.has(p.name)) { skipped.push(legacyId || p.name); return; }
        const config = p.config || {};
        const { errors } = validateTemplateConfig(config);
        if (errors.length) { invalid.push({ id: legacyId, errors }); return; }
        toCreate.push({
          name: p.name,
          description: p.description || '',
          category: p.category || 'general',
          market: p.market || 'both',
          cuisine_tags: [],
          plan_requirement: p.plan_requirement || null,
          published: true,
          template_type: 'preset',
          config,
          published_config: config,
          preview_colors: p.preview_colors || [],
          sort_order: i,
          seasonal_window: { enabled: false },
          legacy_id: legacyId,
          versions: [{
            version: 1, config,
            saved_by_id: user.id, saved_by_name: user.full_name || user.email,
            saved_at: new Date().toISOString(), published: true, note: 'Seeded bundled preset',
          }],
          applied_count: 0,
          applied_vendor_ids: [],
        });
        created.push(legacyId || p.name);
      });

      if (toCreate.length) {
        await base44.asServiceRole.entities.DesignTemplate.bulkCreate(toCreate);
      }
      return Response.json({ seeded: toCreate.length, created, skipped, invalid });
    }

    // ---------- RESTORE A PAST VERSION ----------
    if (action === 'restore_version') {
      if (!requireAdmin(user)) return Response.json({ error: 'Admin only' }, { status: 403 });
      const t = await base44.asServiceRole.entities.DesignTemplate.get(String(body.id));
      const versions = Array.isArray(t.versions) ? t.versions : [];
      const v = versions.find((x) => String(x.version) === String(body.version));
      if (!v) return Response.json({ error: 'Version not found' }, { status: 404 });
      const nextVersion = (versions.reduce((m, x) => Math.max(m, x.version || 0), 0) || 0) + 1;
      const updated = await base44.asServiceRole.entities.DesignTemplate.update(String(body.id), {
        config: v.config || {},
        versions: [...versions, {
          version: nextVersion, config: v.config || {},
          saved_by_id: user.id, saved_by_name: user.full_name || user.email,
          saved_at: new Date().toISOString(), published: false, note: `Restored version ${v.version}`,
        }].slice(-50),
      });
      return Response.json({ template: updated });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}