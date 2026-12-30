// touch: redeploy to pick up festive classic_design ids (ramadan…muharram)
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateTemplateConfig, clampTemplateConfig } from '../../shared/designTemplateValidation.ts';
import { DESIGN_LOCK_ERROR, isDesignLocked, rowsOf } from '../../shared/vendorTemplates.ts';

// Server-side design-config gate for the vendor Design Studio publish.
//
// The vendor save path writes `design_config` straight onto the vendor's own
// records, so the same validation the admin template editor enforces must run
// here too — otherwise a vendor (or a stale draft) could persist unknown keys
// or out-of-guardrail values straight to the live menu. This function is pure
// validation + normalisation: it never touches the database. The studio calls
// it before persisting, blocks on hard errors, and applies the returned
// (clamped / card-nudged) config so the draft matches what was actually saved.
//
//   - validateTemplateConfig REJECTS unknown keys and invalid values (errors).
//   - clampTemplateConfig CLAMPS radius 0–28, base_size 14–18, hero_overlay
//     0–0.7, and nudges the card background away from the page background when
//     the two sit within 3% relative luminance (warnings explain each change).
//
// Auth: any authenticated vendor may sanitize their own draft. No DB access.

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Design lock: a cloned branch's look is managed by the group's main store.
    // Every publish runs through this gate, so a locked branch can never save a
    // design of its own — the UI hiding Publish is not the guard.
    const profiles = rowsOf(
      await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: user.id })
    );
    if (isDesignLocked(profiles[0])) {
      return Response.json({ ok: false, error: DESIGN_LOCK_ERROR }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const raw = body.config && typeof body.config === 'object' ? body.config : {};

    const v = validateTemplateConfig(raw);
    if (v.errors.length) {
      return Response.json({ ok: false, errors: v.errors, warnings: v.warnings });
    }

    const { config, warnings } = clampTemplateConfig(raw);
    return Response.json({ ok: true, config, warnings: [...v.warnings, ...warnings] });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}