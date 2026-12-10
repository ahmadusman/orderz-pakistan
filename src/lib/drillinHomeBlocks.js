// Frontend mirror of base44/shared/drillinHomeBlocks.ts — pure data + logic,
// same definitions. The backend copy is imported by the design-settings
// registry/validation and getPublicMenu; keep both in sync when a block is
// added. The Drill-In Home Page section and the live home renderer import
// from THIS copy.

export const DRILLIN_BLOCK_IDS = [
  'banners', 'menu_cta', 'offers', 'featured', 'popular', 'whats_new', 'rewards', 'about', 'hours_location',
];

export const DRILLIN_BLOCK_LABELS = {
  banners: { label: 'Banners', desc: 'Your promotional banner images — carousel or stacked' },
  menu_cta: { label: 'Menu CTA', desc: 'The "Start an order" card that opens the menu screen' },
  offers: { label: 'Offers', desc: 'Items with an active discount' },
  featured: { label: 'Featured Items', desc: 'Items you marked as featured' },
  popular: { label: 'Popular Items', desc: 'Most-ordered items, computed from your order history' },
  whats_new: { label: "What's New", desc: 'Your most recently added items' },
  rewards: { label: 'Rewards', desc: 'Loyalty block — shows only when a programme is active' },
  about: { label: 'About', desc: 'A short text block you write' },
  hours_location: { label: 'Hours & Location', desc: 'Store distance and directions card' },
};

// Default for vendors who have never opened the Home Page section. Preserves
// what a Drill-In home showed before blocks existed — hero, location row,
// rewards and offers — MINUS the "Popular Items" (featured strip) and
// "What's New" strips that used to render automatically without being asked
// for. Banners and the Menu CTA are the page's primary actions, so they are
// on; empty-data blocks self-hide when there is nothing to show.
export const DEFAULT_DRILLIN_HOME_BLOCKS = [
  { block: 'banners', enabled: true },
  { block: 'menu_cta', enabled: true },
  { block: 'offers', enabled: true },
  { block: 'featured', enabled: false },
  { block: 'popular', enabled: false },
  { block: 'whats_new', enabled: false },
  { block: 'rewards', enabled: true },
  { block: 'about', enabled: false },
  { block: 'hours_location', enabled: true },
];

// Normalises a design_config into a clean ordered block list: drops unknown
// or malformed entries, de-duplicates, keeps the vendor's order, and appends
// any blocks the stored config predates. Missing config → the default list.
export function resolveDrillinHomeBlocks(config = {}) {
  const configured = Array.isArray(config?.drillin_home_blocks) ? config.drillin_home_blocks : [];
  const seen = new Set();
  const out = [];
  for (const entry of configured) {
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.block !== 'string' || !DRILLIN_BLOCK_IDS.includes(entry.block)) continue;
    if (seen.has(entry.block)) continue;
    seen.add(entry.block);
    out.push({ block: entry.block, enabled: entry.enabled === true });
  }
  for (const b of DEFAULT_DRILLIN_HOME_BLOCKS) {
    if (!seen.has(b.block)) out.push({ ...b });
  }
  return out;
}

// Popular Items source for the Design Studio preview: aggregate menu_item_id
// quantities across the vendor's own recent, non-cancelled orders. The live
// menu uses the server-side aggregation from getPublicMenu instead.
export function computePopularItemIds(orders = [], limit = 10) {
  const counts = new Map();
  for (const o of orders || []) {
    if (!o || o.status === 'cancelled') continue;
    for (const line of o.items || []) {
      if (!line?.menu_item_id) continue;
      counts.set(line.menu_item_id, (counts.get(line.menu_item_id) || 0) + (Number(line.quantity) || 1));
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}