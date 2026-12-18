import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { isDefaultTemplate, defaultMasterEnabled, WHATSAPP_STATUSES } from '../../shared/statusMessages.ts';

// Migration: WhatsAppStatusConfig clean-up after the message copy moved behind
// ONE resolver (base44/shared/statusMessages.ts).
//
// 1. CLEAR a per-status template that is byte-identical to the shared default
//    (or empty). Those are not overrides — keeping them would freeze today's
//    default copy as the vendor's own wording and stop future default fixes
//    from ever reaching them.
// 2. BACKFILL master_enabled wherever the record carries no boolean: the
//    settings save used to omit it, so a template-only save could leave the
//    vendor silently switched OFF. A stored true/false is a real choice and is
//    left exactly as it is.
//
// Never touches statuses, other vendors or anything else. A second run finds
// nothing to change (idempotent).
//
// Admin only. Body: { vendor_id?, dry_run?, limit? }
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dry_run === true;
    const limit = Math.min(Math.max(Number(body?.limit) || 5000, 1), 20000);
    const query = body?.vendor_id ? { vendor_id: body.vendor_id } : {};

    const PAGE = 200;
    const stats = {
      dry_run: dryRun,
      scanned: 0,
      templates_cleared: 0,
      master_backfilled: 0,
      unchanged: 0,
      samples: [] as any[],
    };

    // Vendor creation date decides the master default — fetched once per vendor.
    const createdCache = new Map<string, string | null>();
    const vendorCreated = async (vendorId: string) => {
      if (!vendorId) return null;
      if (createdCache.has(vendorId)) return createdCache.get(vendorId) ?? null;
      const u = await base44.asServiceRole.entities.User.get(vendorId).catch(() => null);
      createdCache.set(vendorId, u?.created_date ?? null);
      return u?.created_date ?? null;
    };

    let skip = 0;
    let hasMore = true;
    while (hasMore && stats.scanned < limit) {
      const page: any[] = await base44.asServiceRole.entities.WhatsAppStatusConfig.filter(
        query,
        '-created_date',
        PAGE,
        skip
      );
      hasMore = page.length === PAGE;
      skip += page.length;

      for (const rec of page) {
        if (stats.scanned >= limit) break;
        stats.scanned += 1;

        const patch: any = {};

        // 1. Drop defaults frozen as overrides.
        const stored = rec.templates || {};
        const cleared: string[] = [];
        for (const status of WHATSAPP_STATUSES) {
          const value = stored[status];
          if (value && isDefaultTemplate(status, value)) cleared.push(status);
        }
        if (cleared.length) {
          const nextTemplates: any = { ...stored };
          for (const status of cleared) nextTemplates[status] = '';
          patch.templates = nextTemplates;
          stats.templates_cleared += cleared.length;
        }

        // 2. Backfill a missing master toggle to the vendor's computed default.
        if (typeof rec.master_enabled !== 'boolean') {
          const created = await vendorCreated(rec.vendor_id);
          patch.master_enabled = defaultMasterEnabled(created);
          stats.master_backfilled += 1;
        }

        const keys = Object.keys(patch);
        if (!keys.length) {
          stats.unchanged += 1;
          continue;
        }

        if (stats.samples.length < 10) {
          stats.samples.push({
            id: rec.id,
            vendor_id: rec.vendor_id,
            templates_cleared: cleared,
            master_enabled: keys.includes('master_enabled') ? patch.master_enabled : rec.master_enabled,
          });
        }
        if (!dryRun) {
          await base44.asServiceRole.entities.WhatsAppStatusConfig.update(rec.id, patch);
        }
      }
    }

    return Response.json({ ok: true, ...stats });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}