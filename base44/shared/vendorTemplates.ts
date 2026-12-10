// VENDOR TEMPLATES — group-scoped design snapshots.
//
// One template set exists per restaurant GROUP, keyed by the same scope id the
// rest of the app uses (base44/shared/restaurantGroup.ts):
//
//   scope = PublicVendorProfile.group_id || that profile's vendor_id
//
// PublicVendorProfile.group_id is the SOURCE OF TRUTH for "which stores are in
// the group"; the user record's group_id is only a mirror kept in step here so
// row-level security on VendorTemplate / TemplateSchedule agrees with it.

export function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

/** The pooling key for a store: its group, or the store itself when standalone. */
export function groupScope(profile: any): string {
  const group = String(profile?.group_id || '').trim();
  if (group) return group;
  return String(profile?.vendor_id || '');
}

/** The message every locked branch gets when it tries to change its design. */
export const DESIGN_LOCK_ERROR = "This branch's design is managed by the main store.";

/**
 * A cloned branch never controls the group's design: its profile carries
 * design_locked = true and every design write (apply, save, fork, rename,
 * duplicate, delete, schedule, publish) is refused server-side. Only the
 * group's master store (design_locked = false) may change the look.
 */
export function isDesignLocked(profile: any): boolean {
  return profile?.design_locked === true;
}

/** [primary, secondary, accent] for a template thumbnail. */
export function previewColorsFromConfig(config: any): string[] {
  return ['primary_color', 'secondary_color', 'accent_color']
    .map((key) => String(config?.[key] || '').trim())
    .filter(Boolean);
}

/**
 * The caller's own PublicVendorProfile, resolved server-side (never from the
 * request body). Admins may target another store by passing vendor_id.
 */
export async function resolveStoreProfile(base44: any, user: any, requestedVendorId?: string) {
  const vendorId = user?.role === 'admin' && requestedVendorId
    ? String(requestedVendorId)
    : String(user?.id || '');
  const profile = rowsOf(
    await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId })
  )[0] || null;
  return { vendorId, profile };
}

/** Every store in the scope: the group's profiles, or just the standalone store. */
export async function scopeProfiles(base44: any, profile: any): Promise<any[]> {
  const group = String(profile?.group_id || '').trim();
  if (!group) return [profile];
  const rows = rowsOf(await base44.asServiceRole.entities.PublicVendorProfile.filter({ group_id: group }));
  return rows.length ? rows : [profile];
}

/**
 * Make a template LIVE across its whole group: writes its design_config to every
 * storefront in the scope and flips is_current so exactly one template is current.
 * Service role — used by the user-initiated apply AND by the scheduled runner,
 * which has no caller at all.
 */
export async function applyTemplateToGroup(base44: any, template: any, profile: any) {
  const scope = groupScope(profile);
  const config = template?.design_config && typeof template.design_config === 'object'
    ? template.design_config
    : {};
  const members = await scopeProfiles(base44, profile);

  const results = await Promise.allSettled(members.map(async (member) => {
    // The live design the storefronts read.
    await base44.asServiceRole.entities.PublicVendorProfile.update(member.id, { design_config: config });
    // Keep the member's own studio draft + RLS group mirror in step.
    try {
      await base44.asServiceRole.entities.User.update(member.vendor_id, { design_config: config, group_id: scope });
    } catch (_) {
      // Unclaimed admin listing without a user record — the storefront still updated.
    }
  }));

  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed) {
    throw new Error(`Could not update ${failed} of ${members.length} storefronts. Please try again.`);
  }

  // Exactly one template is current per group.
  await base44.asServiceRole.entities.VendorTemplate.updateMany(
    { group_id: scope, is_current: true },
    { $set: { is_current: false } }
  );
  await base44.asServiceRole.entities.VendorTemplate.update(template.id, { is_current: true });

  return { scope, members: members.length, design_config: config };
}

/**
 * Mirror the resolved scope onto the store's user record, so the RLS rules on
 * group-scoped entities (which read {{user.data.group_id}}) match the profile.
 * Service role — the field is admin-locked for app users.
 */
export async function syncUserScope(base44: any, vendorId: string, scope: string) {
  if (!vendorId || !scope) return;
  try {
    await base44.asServiceRole.entities.User.update(vendorId, { group_id: scope });
  } catch (_) {
    // Admin-created unclaimed listings have no user record — nothing to sync.
  }
}