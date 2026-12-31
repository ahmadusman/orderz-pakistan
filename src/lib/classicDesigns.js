// Selectable designs of the CLASSIC layout template on the mobile /
// customer-app surface (Design Studio → Layout → "Classic design").
//
// The ids must match OPTION_SETS.classic_design in
// base44/shared/designSettingsRegistry.ts (single source of truth). Adding a
// design means: one entry here, one id in both registries, and a component in
// src/components/classic/ — nothing else in the app needs to change.

export const CLASSIC_DESIGNS = [
  {
    id: 'original',
    label: 'Original',
    description: "Today's classic single-page menu.",
  },
  {
    id: 'design1',
    label: 'Design 1',
    description: 'App-style home: brand header, deals, popular, category sections.',
  },
  {
    id: 'design2',
    label: 'Design 2',
    description: 'Photo-forward home with an AI video header, popular cards and menu rows.',
  },
  // The eight shell-based designs below all share ClassicDesignShell's chrome
  // (app bar + location pill, header media, order-type selector, delivery map,
  // banners, bottom nav); only the menu body differs.
  {
    id: 'spotlight',
    label: 'Spotlight',
    description: 'One hero dish per category, then a tidy list of the rest.',
  },
  {
    id: 'compact',
    label: 'Compact',
    description: 'Dense two-column rows — the most dishes per screen.',
  },
  {
    id: 'gallery',
    label: 'Gallery',
    description: 'Photo grid of big dish cards, grouped by category.',
  },
  {
    id: 'rail',
    label: 'Rail',
    description: 'Each category as a sideways scrolling rail of cards.',
  },
  {
    id: 'magazine',
    label: 'Magazine',
    description: 'Editorial spread: a featured hero story over a two-column grid.',
  },
  {
    id: 'stories',
    label: 'Stories',
    description: 'Category story bubbles above a photo feed of dishes.',
  },
  {
    id: 'menucard',
    label: 'Menu Card',
    description: 'Printed fine-dining menu: serif dividers and dotted price leaders.',
  },
  {
    id: 'carousel',
    label: 'Carousel',
    description: 'Streaming-style rows: a swipeable strip of small cards per category.',
  },
  {
    id: 'bento',
    label: 'Bento',
    description: 'Mixed-size tile grid; featured dishes span larger hero tiles.',
  },
  {
    id: 'ticket',
    label: 'Ticket',
    description: 'Receipt look: monospace line items with dotted price leaders.',
  },
  {
    id: 'tabs',
    label: 'Tabs',
    description: 'Top category tabs swap to that category in a two-column grid.',
  },
  {
    id: 'lookbook',
    label: 'Lookbook',
    description: 'Full-bleed cinematic photo cards, one per dish, text overlaid.',
  },
  {
    id: 'counter',
    label: 'Counter',
    description: 'Bold quick-service board: big headers and price-leader rows.',
  },
  {
    id: 'pocket',
    label: 'Pocket',
    description: 'Airy, text-first list — no photos, generous whitespace.',
  },
  {
    id: 'split',
    label: 'Split',
    description: 'Sticky category rail on the left, item cards scrolling on the right.',
  },
  {
    id: 'deck',
    label: 'Deck',
    description: 'Each category as its own rounded, coloured-header card.',
  },
  {
    id: 'market',
    label: 'Market',
    description: 'Wholesome rounded cards on soft tinted bands; badges front and centre.',
  },
  // Festive occasion skins (Pakistan / Islamic calendar). Each reskins the whole
  // shell — app bar, category headers and bottom nav — to the occasion palette
  // and adds a festive hero + a matching greeting footer. Muharram & Shab-e-Barat
  // are deliberately solemn, not celebratory.
  {
    id: 'ramadan',
    label: 'Ramadan',
    description: 'Night-blue & gold lanterns for a blessed Ramadan — sehri & iftar ready.',
  },
  {
    id: 'eidfitr',
    label: 'Eid-ul-Fitr',
    description: 'Festive emerald & gold "Eid Mubarak" celebration skin.',
  },
  {
    id: 'eidadha',
    label: 'Eid-ul-Adha',
    description: 'Warm roast & amber theme for Bakra Eid grill menus.',
  },
  {
    id: 'independence',
    label: 'Independence Day',
    description: 'Green-and-white 14 August flag theme — Jashn-e-Azadi.',
  },
  {
    id: 'milad',
    label: 'Milad-un-Nabi',
    description: 'Green & gold mosque illumination for 12 Rabi-ul-Awwal.',
  },
  {
    id: 'shabebarat',
    label: 'Shab-e-Qadar',
    description: 'Deep night-sky navy & gold for Laylat al-Qadr, the Night of Power.',
  },
  {
    id: 'muharram',
    label: 'Muharram',
    description: 'Dignified black & green observed with respect — sabeel & niaz spirit.',
  },
];

export const CLASSIC_DESIGN_IDS = CLASSIC_DESIGNS.map((d) => d.id);

// Resolve the stored token. Unknown, empty or absent values fall back to
// 'original' — the always-working default — so a retired or typo'd token can
// never dispatch the menu into a broken design.
export function resolveClassicDesign(config = {}) {
  const value = config?.classic_design;
  return CLASSIC_DESIGN_IDS.includes(value) ? value : 'original';
}