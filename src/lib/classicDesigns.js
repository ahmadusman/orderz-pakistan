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
];

export const CLASSIC_DESIGN_IDS = CLASSIC_DESIGNS.map((d) => d.id);

// Resolve the stored token. Unknown, empty or absent values fall back to
// 'original' — the always-working default — so a retired or typo'd token can
// never dispatch the menu into a broken design.
export function resolveClassicDesign(config = {}) {
  const value = config?.classic_design;
  return CLASSIC_DESIGN_IDS.includes(value) ? value : 'original';
}