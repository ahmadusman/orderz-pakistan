import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { OPTION_SETS, DESIGN_SETTINGS_BY_ID } from '../base44/shared/designSettingsRegistry';
import { clampTemplateConfig } from '../base44/shared/designTemplateValidation';
import { normalizeFooterItems } from '../src/lib/footerNavItems';

const REPO_ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO_ROOT, p), 'utf8');

// ── 1. Safe-area: every registered footer bar style must render through a
//      bar surface that pads the iPhone home-indicator inset
//      (env(safe-area-inset-bottom)) the way the Deliveroo/Talabat/Grubhub/
//      EatEasy bars already do. Floating bars pad their wrapper; flush bars
//      pad (and extend) their own bar element. ─────────────────────────────
const BAR_SURFACES = {
  curved: ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  flat: ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  floating: ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  pill: ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  'notch-dark': ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  'notch-pink': ['src/components/webmenu/CustomerMenuFooterNav.jsx'],
  'bold-red-bar': ['src/components/webmenu/DoorDashNavBar.jsx'],
  'cherry-bar': ['src/components/webmenu/ZomatoNavBar.jsx'],
  'pakistan-notch': ['src/components/webmenu/PakistanNotchBar.jsx'],
  'orange-bar': ['src/components/webmenu/SkipTheDishesNavBar.jsx'],
  'crimson-bar': ['src/components/webmenu/GrubhubNavBar.jsx'],
  'teal-bar': ['src/components/webmenu/DeliverooNavBar.jsx'],
  'coral-bar': ['src/components/webmenu/TalabatNavBar.jsx'],
  'amber-bar': ['src/components/webmenu/EatEasyNavBar.jsx'],
};

describe('footer nav — safe-area padding', () => {
  it('every registered bar style maps to a live renderer surface', () => {
    const missing = OPTION_SETS.footer_menu_style.filter((s) => !BAR_SURFACES[s]);
    expect(missing, `Bar styles with no safe-area surface mapping (add the renderer file to BAR_SURFACES): ${missing.join(', ')}`).toEqual([]);
  });

  it('every bar surface pads env(safe-area-inset-bottom)', () => {
    const files = [...new Set(Object.values(BAR_SURFACES).flat())];
    for (const f of files) {
      expect(read(f).includes('env(safe-area-inset-bottom'), `${f} has no safe-area padding for the iPhone home indicator`).toBe(true);
    }
  });
});

// ── 2. Item model: an ordered v2 item list is the stored shape; the editor
//      writes the full normalized list (no merge needed — it edits the whole
//      array), and every bar style accepts and renders the vendor's items. ──
describe('footer nav — ordered item list survives saves and renders on every bar', () => {
  const SAVED = {
    footer_menu_items: {
      version: 3,
      items: [
        { id: 'menu', label: 'Menu', icon: { type: 'upload', url: 'https://cdn.example.com/menu.svg', opaque: false }, destination: { type: 'menu' }, enabled: true },
        { id: 'cart', system: 'cart', label: 'Basket', icon: { type: 'lucide', name: 'shopping-cart' }, destination: { type: 'cart' }, enabled: true },
        { id: 'chat', label: 'WhatsApp', icon: { type: 'lucide', name: 'message-circle' }, destination: { type: 'whatsapp' }, enabled: true },
        { id: 'orders', label: 'My Orders', icon: { type: 'lucide', name: 'receipt-text' }, destination: { type: 'orders' }, enabled: false },
      ],
    },
  };

  it('normalizeFooterItems round-trips a saved v2 list untouched', () => {
    const { items } = normalizeFooterItems(SAVED.footer_menu_items);
    expect(items[0].label).toBe('Menu');
    expect(items[1].label).toBe('Basket');
    expect(items[2].label).toBe('WhatsApp');
    expect(items[3].label).toBe('My Orders');
    expect(items[3].enabled).toBe(false);
    expect(items[0].icon.url).toBe('https://cdn.example.com/menu.svg');
  });

  it('a later save of a different setting leaves saved items untouched', () => {
    const { config } = clampTemplateConfig({ ...SAVED, footer_bg_color: '#111111' });
    expect(config.footer_bg_color).toBe('#111111');
    const { items } = normalizeFooterItems(config.footer_menu_items);
    expect(items[3].label).toBe('My Orders');
    expect(items[0].icon.url).toBe('https://cdn.example.com/menu.svg');
    expect(items[1].system).toBe('cart');
  });

  it('the editor writes the v3 item list (outdated configs read as the standard)', () => {
    const src = read('src/components/design/FooterNavTab.jsx');
    expect(src).toContain('normalizeFooterItems');
    expect(src).toContain('FOOTER_ITEMS_VERSION');
  });

  it('every brand bar accepts the vendor item list and renders vendor icons', () => {
    for (const bar of ['NotchNavBar', 'FoodpandaNotchBar', 'DoorDashNavBar', 'ZomatoNavBar', 'PakistanNotchBar', 'SkipTheDishesNavBar', 'GrubhubNavBar', 'DeliverooNavBar', 'TalabatNavBar', 'EatEasyNavBar']) {
      const src = read(`src/components/webmenu/${bar}.jsx`);
      expect(src.includes('itemsProp'), `${bar} must accept the vendor item list`).toBe(true);
      expect(src.includes('BarNavIcon'), `${bar} must render vendor icons via BarNavIcon`).toBe(true);
    }
  });

  it('the renderer normalizes items for every bar family, brand skins included', () => {
    const src = read('src/components/webmenu/CustomerMenuFooterNav.jsx');
    expect(src).toContain('normalizeFooterItems');
    expect(src).toContain('isItemRenderable');
  });
});

// ── 3. No registered select value without a live render path — the
//      generalisation of the preview-only fault class that shipped
//      layout_mobile_nav_style:floating_pill / :bottom_bar (wireframe-only
//      sketches, no live behaviour) before. A value referenced ONLY by the
//      schematic wireframe, the option labels or the studio chrome is a
//      control that lies: it must either be implemented live or removed. ──
describe('registered select values all have a live render path', () => {
  // Surfaces that only DRAW the setting — the wireframe sketch, the Design
  // Studio chrome and its option labels, the registry itself, and the admin
  // template editor. A value referenced only here has no live render path.
  const PREVIEW_ONLY = (rel) =>
    rel.includes('Wireframe.jsx') ||
    rel.includes('PresetMiniature') ||
    rel.startsWith('src/components/design/') ||
    rel.startsWith('src/pages/DesignStudio.jsx') ||
    rel.includes('designSettingsRegistry') ||
    rel.startsWith('src/components/admin/templates');

  const liveFiles = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const rel = path.relative(REPO_ROOT, p).split(path.sep).join('/');
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(jsx?|tsx?)$/.test(rel) && !PREVIEW_ONLY(rel)) {
        liveFiles.push({ rel, src: read(rel) });
      }
    }
  })(path.join(REPO_ROOT, 'src'));

  // Fallback values whose live behaviour IS "no special casing" — they are the
  // else-branch of the same renderer file their siblings special-case, so they
  // need no literal in live code.
  const FALLBACK_VALUES = { footer_menu_style: 'curved' };

  // Font keys are consumed dynamically: the family value flows through
  // injectGoogleFont into a Google Fonts stylesheet URL (themeUtils.js), so a
  // font name never appears as a literal in live code. Their option list is
  // single-sourced from the registry FONTS constant and re-validated on save.
  const DYNAMIC_KEYS = new Set(['font_family', 'welcome_message_font']);

  it('every registered select value is referenced in live menu code', () => {
    const dead = [];
    for (const [key, values] of Object.entries(OPTION_SETS)) {
      if (DESIGN_SETTINGS_BY_ID[key]?.type !== 'select') continue; // skip section lists
      if (DYNAMIC_KEYS.has(key)) continue;
      for (const value of values) {
        if (FALLBACK_VALUES[key] === value) continue;
        const live = liveFiles.filter((f) => f.src.includes(value));
        if (live.length === 0) dead.push(`${key}:${value}`);
      }
    }
    expect(dead, `Select values with no live render path (wireframe-only — implement or remove): ${dead.join(', ')}`).toEqual([]);
  });
});