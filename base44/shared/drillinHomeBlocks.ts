// Drill-In home page blocks — single source of truth shared by the Design
// Studio (Home Page section), the live Drill-In home renderer, the backend
// design-config validation and the getPublicMenu popular-items aggregation.
//
// The vendor's configuration is ONE ordered array of { block, enabled } stored
// as `drillin_home_blocks` in design_config — never one key per block (that
// fault class has blocked saves before). The Hero card is deliberately NOT
// part of the list: it is always first, not reorderable, not removable.

export const DRILLIN_BLOCK_IDS = [
  'banners', 'menu_cta', 'offers', 'featured', 'popular', 'whats_new', 'rewards', 'about', 'hours_location',
] as const;

export const DRILLIN_BLOCK_LABELS: Record<string, { label: string; desc: string }> = {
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
// on; empty-data blocks (banners/about) self-hide when there is nothing to show.
export const DEFAULT_DRILLIN_HOME_BLOCKS: { block: string; enabled: boolean }[] = [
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
// any blocks the stored config predates (so a newly added block defaults in
// instead of disappearing). Missing/unset config → the default list.
export function resolveDrillinHomeBlocks(config: any = {}): { block: string; enabled: boolean }[] {
  const configured: any = Array.isArray(config?.drillin_home_blocks) ? config.drillin_home_blocks : [];
  const seen = new Set<string>();
  const out: { block: string; enabled: boolean }[] = [];
  for (const entry of configured) {
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.block !== 'string' || !DRILLIN_BLOCK_IDS.includes(entry.block as any)) continue;
    if (seen.has(entry.block)) continue;
    seen.add(entry.block);
    out.push({ block: entry.block, enabled: entry.enabled === true });
  }
  for (const b of DEFAULT_DRILLIN_HOME_BLOCKS) {
    if (!seen.has(b.block)) out.push({ ...b });
  }
  return out;
}

// Popular Items source: aggregate menu_item_id quantities across recent,
// non-cancelled orders and return the top ids. Pure — used by getPublicMenu
// (service role) and by the Design Studio preview (the vendor's own orders).
export function computePopularItemIds(orders: any[] = [], limit = 10): string[] {
  const counts = new Map<string, number>();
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