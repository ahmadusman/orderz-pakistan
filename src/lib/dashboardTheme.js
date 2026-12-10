// Vendor dashboard design tokens — the single source of truth for the
// dashboard's colour, radius and type system.
//
// Everything else derives from this file; no other place may hand-write a
// token value:
//   1. tailwind.config.js — imports vdColorGroup / vdRadiusGroup below to
//      build its `vd` colour and radius groups, and registers the vdTokens
//      plugin which generates the .vd-scope custom properties (light + dark)
//      plus the .vd-card / .vd-h1…h3 / .vd-seg-* component classes.
//   2. src/index.css — must NOT hand-write --vd-* declarations; the plugin
//      owns them. tests/dashboardTheme.test.js enforces all of this.
// Adding a token here makes it available everywhere (CSS var + Tailwind class).
//
// Light system: a cool grey page (#f1f3f6), white cards with a 1px line and a
// 14px radius, one coral accent. The icon rail is the only dark surface and
// stays dark navy in BOTH themes (rail / railDeep / railAccent / railMuted are
// never overridden by vdDarkColors).

export const vdColors = {
  page: '#F1F3F6',      // app background — light grey
  sidebar: '#FFFFFF',   // sub-tab bar / secondary chrome background
  card: '#FFFFFF',      // every card/section surface
  muted: '#F7F9FB',     // inset/secondary surface
  border: '#E7EAEF',    // card + chrome borders
  divider: '#EFF1F5',   // internal rules inside a card

  text: '#1F2733',      // primary
  textBody: '#3C4757',  // body
  textMuted: '#6B7482', // labels, meta, secondary

  accent: '#F26B4E',      // single accent — buttons, active nav, positive dots
  accentAlt: '#F59E42',   // secondary accent (secondary chart mark, gradients)
  accentSoft: '#FDEEE9',  // accent pill background
  accentText: '#B8412A',  // accent pill text (readable on accentSoft)
  accentBorder: '#F8CFC3', // accent-tinted card border (commission-savings card)

  warnBg: '#FBF1DA',      // alert banner background
  warnBorder: '#F2DFB4',  // alert banner border
  warnText: '#B4830E',    // alert banner text
  warnChip: '#FBF1DA',    // "Preparing", warning states
  warnChipText: '#B4830E',
  pausedDot: '#F59E42',   // the paused-store status dot in the top-bar pill

  danger: '#DC2626',      // solid danger — the alerts-off bell and blocked-alert states
  dangerChip: '#FDECEC',  // negative deltas, late orders
  dangerChipText: '#DC2626',

  success: '#16A34A',     // paid / on-time / positive states
  successChip: '#E8F6EC',
  successChipText: '#15803D',

  infoChip: '#E8EEFD',    // "New" order badge
  infoChipText: '#2A5FD6',

  // The icon rail — dark navy in both themes. The accent bar/icon on the
  // active rail module is coral, matching the app accent.
  rail: '#111827',
  railDeep: '#0B1220',
  railAccent: '#F26B4E',
  railMuted: '#94A3B8',

  // Chart series — data marks ONLY, never the brand accent (its OKLCH lightness
  // / chroma fall outside the legible band on a white card, so a segment drawn
  // in it reads as grey). Validated as a set on a white surface: worst
  // colourblind pair ΔE 9.2, worst normal-vision pair ΔE 24.0. Assign in the
  // fixed order series1 → series2 → series3; never cycle or invent a fourth.
  // seriesRef is the neutral comparison/reference series — never a competing
  // identity. series3 sits at 2.82:1 (< 3:1): wherever it appears, a visible
  // label or the legend/table text must carry the value too, never colour alone.
  series1: '#2a78d6',    // blue
  series2: '#eb6834',    // orange
  series3: '#1baf7a',    // aqua
  seriesRef: '#C9C5BC',  // neutral — comparison/reference series only
};

// Dark theme: the SAME token names, redefined so every page follows the theme
// without a single component knowing about it. Rail tokens are intentionally
// left untouched — the icon rail is dark in both themes.
export const vdDarkColors = {
  ...vdColors,
  page: '#0F1420',
  sidebar: '#111827',
  card: '#151B28',
  muted: '#1B2231',
  border: '#263041',
  divider: '#1F2836',

  text: '#F1F3F6',
  textBody: '#CBD5E1',
  textMuted: '#94A3B8',

  accentSoft: '#3A221C',
  accentText: '#F9B6A6',
  accentBorder: '#5A2E24',

  warnBg: '#2E2716',
  warnBorder: '#4A3D1D',
  warnText: '#F3D08A',
  warnChip: '#2E2716',
  warnChipText: '#F3D08A',
  pausedDot: '#F59E42',

  danger: '#F87171',
  dangerChip: '#3A1E1E',
  dangerChipText: '#FCA5A5',

  success: '#4ADE80',
  successChip: '#14301F',
  successChipText: '#86EFAC',

  infoChip: '#1B2A44',
  infoChipText: '#93B4F5',

  seriesRef: '#3A4353',
};

export const vdRadii = {
  card: 14,   // cards and sections
  control: 9, // buttons, inputs, tabs, segmented-control tracks
  banner: 12,  // alert banners and checklist step boxes
  segment: 8,  // one segment inside a segmented-control track
  pill: 999,   // pills and avatars
};

export const vdType = {
  fontFamily: "'Geist', ui-sans-serif, system-ui, -apple-system, sans-serif",
  fontWeights: [400, 500, 600, 700],
  // Tabular numerals on the dashboard root so every number column aligns.
  fontFeatureSettings: "'tnum' 1",
  scale: {
    h1: { size: 25, weight: 700 }, // page title
    h2: { size: 18, weight: 600 }, // section heading
    h3: { size: 16, weight: 600 }, // card heading
    body: { size: 14 },
    meta: { size: 12.5 },
  },
};

export const vdElevation = {
  // One soft lift for every card surface.
  card: '0 1px 3px rgba(16, 24, 40, 0.08)',
  // The lift on the active segment of a segmented control.
  segActive: '0 1px 2px rgba(24, 24, 27, 0.16)',
};

// --- Derived wiring (no literal value is duplicated anywhere else) ----------

// Tailwind `vd` colour group: every token maps to its generated CSS variable.
// `body` / `meta` are class-side aliases so components can write the natural
// `text-vd-body` / `text-vd-meta` — they resolve to the textBody / textMuted
// tokens, never a separate value.
export const vdColorGroup = Object.fromEntries([
  ...Object.keys(vdColors).map((key) => [key, `var(--vd-${key})`]),
  ['body', 'var(--vd-textBody)'],
  ['meta', 'var(--vd-textMuted)'],
]);

// Tailwind `vd` radius group.
export const vdRadiusGroup = Object.fromEntries(
  Object.entries(vdRadii).map(([key, px]) => [key, `${px}px`])
);

const scopeVars = (colors) =>
  Object.fromEntries(Object.entries(colors).map(([key, hex]) => [`--vd-${key}`, hex]));

// Component classes emitted by the vdTokens plugin in tailwind.config.js. The
// --vd-* custom properties are generated here, scoped to .vd-scope (the
// dashboard root), so no customer-facing surface is affected. The dark block
// redefines the same names — the whole dashboard follows without a single
// page-level change.
export const vdScopeComponents = {
  '.vd-scope': {
    ...scopeVars(vdColors),
    fontFamily: vdType.fontFamily,
    fontFeatureSettings: vdType.fontFeatureSettings,
    color: 'var(--vd-text)',
    backgroundColor: 'var(--vd-page)',
  },
  '.dark .vd-scope, [data-theme="dark"] .vd-scope': scopeVars(vdDarkColors),
  // The dashboard card: 1px line + white + 14px radius + one soft lift.
  '.vd-card': {
    backgroundColor: 'var(--vd-card)',
    border: `1px solid var(--vd-border)`,
    borderRadius: `${vdRadii.card}px`,
    boxShadow: vdElevation.card,
  },
  '.vd-h1': {
    fontSize: `${vdType.scale.h1.size}px`,
    fontWeight: vdType.scale.h1.weight,
    lineHeight: 1.25,
    color: 'var(--vd-text)',
  },
  '.vd-h2': {
    fontSize: `${vdType.scale.h2.size}px`,
    fontWeight: vdType.scale.h2.weight,
    lineHeight: 1.35,
    color: 'var(--vd-text)',
  },
  '.vd-h3': {
    fontSize: `${vdType.scale.h3.size}px`,
    fontWeight: vdType.scale.h3.weight,
    lineHeight: 1.35,
    color: 'var(--vd-text)',
  },
  // The active segment of a segmented control — coral on white text.
  '.vd-seg-active': {
    backgroundColor: 'var(--vd-accent)',
    color: '#ffffff',
    boxShadow: vdElevation.segActive,
  },
  // Neutral active segment: card surface + primary text + the theme's single
  // 1px lift (the header's segmented controls).
  '.vd-seg-on': {
    backgroundColor: 'var(--vd-card)',
    color: 'var(--vd-text)',
    boxShadow: vdElevation.segActive,
  },
};