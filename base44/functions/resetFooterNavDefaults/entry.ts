import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// ONE-TIME FOOTER NAV RESET (admin).
//
// The default customer footer changed to the five-item standard bar:
//   Menu · Profile · Cart · Rewards · Gift Cards
// Vendors whose stored design_config still carries the OLD bar (a customised
// list, a legacy slot object, or nothing at all) would keep rendering it, so
// this migration OVERWRITES design_config.footer_menu_items for EVERY vendor in
// both places the menu reads it from:
//   - User.design_config               (the vendor's editable/published draft)
//   - PublicVendorProfile.design_config (the live public menu)
// so the new bar goes live immediately without each vendor re-publishing.
//
// It deliberately overwrites customised footers too (a full reset to the new
// standard) and is safe to re-run: it always writes the same five items.
//
// Mirror of src/lib/footerNavItems.js defaultFooterItems() — the vendor-facing
// source of truth. Every item id, label, icon and destination must match it.

const DEFAULT_ITEMS = [
  { id: 'menu', system: 'menu', label: 'Menu', icon: { type: 'lucide', name: 'utensils' }, destination: { type: 'menu' }, enabled: true },
  { id: 'profile', label: 'Profile', icon: { type: 'lucide', name: 'user' }, destination: { type: 'profile' }, enabled: true },
  { id: 'cart', system: 'cart', label: 'Cart', icon: { type: 'lucide', name: 'shopping-cart' }, destination: { type: 'cart' }, enabled: true },
  { id: 'rewards', label: 'Rewards', icon: { type: 'lucide', name: 'award' }, destination: { type: 'rewards' }, enabled: true },
  { id: 'gift_cards', label: 'Gift Cards', icon: { type: 'lucide', name: 'gift' }, destination: { type: 'gift_cards' }, enabled: true },
];

const PAGE = 200;
const CHUNK = 100;
const MAX_ROWS = 20000;

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

// Streams every record in the query. The SDK returns a page for the options
// form; a plain array (older client / test double) ends the loop.
async function pageAll(Entity: any, query: any): Promise<any[]> {
  const rows: any[] = [];
  let cursor: string | null = null;
  while (rows.length < MAX_ROWS) {
    const res: any = await Entity.filter(query, cursor ? { limit: PAGE, cursor } : { limit: PAGE });
    rows.push(...rowsOf(res));
    if (Array.isArray(res) || !res?.has_more || !res?.next_cursor) break;
    cursor = res.next_cursor;
  }
  return rows;
}

// The whole design_config with ONLY the footer replaced — every other design
// setting (colours, layout, hero, banners …) is preserved untouched.
function withNewFooter(design: any) {
  return {
    ...(design && typeof design === 'object' ? design : {}),
    footer_menu_items: { version: 3, items: DEFAULT_ITEMS },
  };
}

// The User entity has no paged filter (its list goes through the app-users
// endpoints), so vendor drafts are read by id, in small $in batches.
async function vendorsById(UserEntity: any, ids: string[]): Promise<any[]> {
  const out: any[] = [];
  for (const batch of chunk(ids, 50)) {
    const rows: any = await UserEntity.filter({ id: { $in: batch } });
    out.push(...rowsOf(rows));
  }
  return out;
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const dry_run = body?.dry_run === true;

    const Profile = base44.asServiceRole.entities.PublicVendorProfile;
    const profiles = await pageAll(Profile, {});
    const vendorIds = [...new Set(profiles.map((p: any) => p.vendor_id).filter(Boolean))];
    const vendorDrafts = await vendorsById(base44.asServiceRole.entities.User, vendorIds);

    const profilePatches = profiles.map((p: any) => ({ id: p.id, design_config: withNewFooter(p.design_config) }));
    const draftPatches = vendorDrafts.map((u: any) => ({ id: u.id, design_config: withNewFooter(u.design_config) }));

    let profiles_updated = 0;
    let vendor_drafts_updated = 0;
    const failures: string[] = [];

    // Each record carries its OWN design_config (everything else preserved),
    // so this is a per-record update — batched for a little concurrency.
    if (!dry_run) {
      const UserEntity = base44.asServiceRole.entities.User;
      for (const batch of chunk(profilePatches, CHUNK)) {
        await Promise.all(batch.map((patch) =>
          Profile.update(patch.id, { design_config: patch.design_config })
            .then(() => { profiles_updated += 1; })
            .catch((e: any) => { failures.push(`profile ${patch.id}: ${e?.message || e}`); })
        ));
      }
      for (const batch of chunk(draftPatches, CHUNK)) {
        await Promise.all(batch.map((patch) =>
          UserEntity.update(patch.id, { design_config: patch.design_config })
            .then(() => { vendor_drafts_updated += 1; })
            .catch((e: any) => { failures.push(`vendor ${patch.id}: ${e?.message || e}`); })
        ));
      }
    }

    return Response.json({
      ok: true,
      dry_run,
      items: DEFAULT_ITEMS.map((i) => i.label),
      profiles_scanned: profiles.length,
      vendor_drafts_scanned: vendorDrafts.length,
      profiles_updated,
      vendor_drafts_updated,
      vendors_updated: dry_run ? 0 : Math.max(profiles_updated, vendor_drafts_updated),
      failures,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || String(error) || 'Migration failed' }, { status: 500 });
  }
}