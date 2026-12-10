import { base44 } from '@/api/base44Client';
import { LANDING_SEED_BLOCKS } from '@/lib/landingSeed';

export const LANDING_CONTENT_KEY = 'home';

/**
 * Blocks the public page should render, in order.
 *
 * - No LandingContent record yet → seed it from the built-in defaults (admin-only
 *   write; a visitor's failed seed is harmless) and render those same defaults.
 * - Record with an empty `blocks` array → fall back to the defaults, so the page
 *   never renders blank.
 */
export async function loadLandingBlocks({ preview = false } = {}) {
  const rows = await base44.entities.LandingContent.filter({ key: LANDING_CONTENT_KEY });
  const record = rows[0];

  if (!record) {
    await seedLandingContent();
    return LANDING_SEED_BLOCKS;
  }

  // ?preview=1 shows the unpublished draft — admins only, never the public.
  if (preview) {
    const user = await base44.auth.me().catch(() => null);
    if (user?.role === 'admin' && Array.isArray(record.draft_blocks) && record.draft_blocks.length > 0) {
      return record.draft_blocks;
    }
  }

  if (Array.isArray(record.blocks) && record.blocks.length > 0) return record.blocks;
  return LANDING_SEED_BLOCKS;
}

/**
 * One-time seed: captures today's hardcoded sections as blocks. Writing the
 * record is admin-only, so a public visitor's attempt is silently skipped —
 * they still get the same defaults rendered.
 */
export async function seedLandingContent() {
  try {
    return await base44.entities.LandingContent.create({
      key: LANDING_CONTENT_KEY,
      blocks: LANDING_SEED_BLOCKS,
      draft_blocks: [],
      updated_at: new Date().toISOString(),
      updated_by: 'seed',
    });
  } catch {
    return null;
  }
}