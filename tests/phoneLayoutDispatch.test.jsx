// @vitest-environment jsdom
//
// Phone layout dispatch — regression test for the Classic-on-phone bug.
//
// The web URL (/WebMenu) renders a layout per viewport width; the app surface
// (/CustomerMenu, what the PWA opens) renders the mobile surface's layout at
// any width. This table runs the REAL call sites — WebMenu and CustomerMenu
// rendered with their production data flow (getPublicMenu via react-query) —
// over {classic, foodgo, drillin, unknown, null} × {web URL, app surface} ×
// {375px, 1280px}, asserting which layout mounts and whether a bottom
// navigation is present.
//
// Must FAIL on classic / web URL / 375px today, where the phone visitor gets
// the desktop web layout (no bottom nav) instead of the classic mobile menu.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import WebMenu from '@/pages/WebMenu';
import CustomerMenu from '@/pages/CustomerMenu';

// jsdom lacks the browser APIs both menu surfaces touch on mount.
if (!window.matchMedia) {
  window.matchMedia = () => ({
    matches: false, media: '', onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; },
  });
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

// Footer-nav items in the v3 item model. 'MENUX7'/'CARTX7' are stub labels —
// they render ONLY inside CustomerMenuFooterNav (the classic mobile menu's
// bottom bar and the Drill-In bar), never on the desktop web return or in
// Foodgo (which draws its own bar).
const FOOTER_ITEMS = {
  version: 3,
  items: [
    { id: 'menu', label: 'MENUX7', icon: { type: 'lucide', name: 'utensils' }, destination: { type: 'menu' }, enabled: true },
    { id: 'cart', system: 'cart', label: 'CARTX7', icon: { type: 'lucide', name: 'shopping-cart' }, destination: { type: 'cart' }, enabled: true },
  ],
};

function makeMenuData(variant) {
  const design = { footer_menu_items: FOOTER_ITEMS };
  if (variant === 'foodgo') design.layout_variant = 'foodgo';
  else if (variant === 'drillin') { design.layout_variant = 'drillin'; design.drillin_hero_headline = 'DRILLIN MARKER'; }
  else if (variant === 'unknown') design.mobile_layout_variant = 'kioskish'; // not a registered option
  // Production shapes verified in the live PublicVendorProfile table (2026-10-13):
  // 22 of 23 vendors store NO web_layout_variant key at all; the ONE vendor
  // with a literal web_layout_variant ('classic', Golden Dragon) also stores
  // mobile_layout_variant='drillin' + layout_variant='drillin'.
  else if (variant === 'classic-explicit') {
    design.web_layout_variant = 'classic';   // literal stored 'classic'
    design.mobile_layout_variant = 'classic';
  } else if (variant === 'web-classic-drillin-mobile') {
    // Golden Dragon's exact stored shape: web='classic', mobile='drillin', shared='drillin'
    design.web_layout_variant = 'classic';
    design.mobile_layout_variant = 'drillin';
    design.layout_variant = 'drillin';
    design.drillin_hero_headline = 'DRILLIN MARKER';
  }
  // 'classic' and null set no layout keys at all → resolve to 'classic'.
  return {
    profile: {
      id: 'prof1', vendor_id: 'v1', vendor_store_name: 'Test Grill',
      vendor_currency: 'USD', claim_status: 'claimed', is_preview_mode: false,
      vendor_order_types: ['pickup', 'delivery'], vendor_operating_hours: {},
      vendor_delivery_radius: 5, design_config: design,
    },
    categories: [{ id: 'c1', name: 'Starters', vendor_id: 'v1' }],
    menuItems: [{ id: 'i1', vendor_id: 'v1', category_id: 'c1', name: 'Test Wings', base_price: 9.5, is_available: true, sort_order: 0 }],
    popular_item_ids: [], overlay: null, tables: [],
  };
}

vi.mock('@/api/base44Client', () => {
  const entitiesProxy = new Proxy({}, {
    get: () => ({
      subscribe: () => () => {},
      // Options object present → page shape; absent → plain array (SDK convention).
      filter: async (_q, opts) => (opts ? { items: [], next_cursor: null, has_more: false } : []),
      list: async (_q, opts) => (opts ? { items: [], next_cursor: null, has_more: false } : []),
      get: async () => { throw new Error('not found'); },
      count: async () => 0,
      aggregate: async () => ({ rows: [] }),
      create: async (d) => d, update: async () => ({}), delete: async () => ({}),
    }),
  });
  return {
    base44: {
      entities: entitiesProxy,
      functions: {
        invoke: async (name) => {
          if (name === 'getPublicMenu') return { data: globalThis.__testMenuData };
          return { data: {} };
        },
      },
      auth: {
        isAuthenticated: async () => false,
        me: async () => { throw new Error('guest'); },
        redirectToLogin: () => {}, logout: () => {},
      },
      analytics: { track: () => {} },
      users: { inviteUser: async () => ({}) },
    },
  };
});

async function mountCase({ variant, surface, width }) {
  globalThis.__testMenuData = makeMenuData(variant);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  const Page = surface === 'web' ? WebMenu : CustomerMenu;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/?vendor=v1']}>
        <Page />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// Which layout mounted + whether a bottom nav is present, per expected layout:
//   classic  → classic single-page MOBILE menu with the footer nav
//   desktop  → the desktop web return (category sidebar, NO footer nav)
//   foodgo   → FoodgoMenuLayout with its own bottom bar (cart FAB)
//   drillin  → DrillInMenuLayout with the footer nav on every screen
async function expectLayout(expected) {
  if (expected === 'classic') {
    await waitFor(() => expect(screen.getByText('MENUX7')).toBeTruthy());
    expect(document.querySelector('#of-web-menu')).toBeNull();      // no desktop web container
    expect(screen.queryByLabelText('filter')).toBeNull();           // not foodgo
    expect(screen.queryByText('DRILLIN MARKER')).toBeNull();        // not drill-in
  } else if (expected === 'desktop') {
    await waitFor(() => expect(document.querySelector('#of-web-menu')).toBeTruthy());
    expect(screen.queryByText('MENUX7')).toBeNull();                // no bottom nav on the desktop web return
    expect(screen.queryByLabelText('filter')).toBeNull();
    expect(screen.queryByText('DRILLIN MARKER')).toBeNull();
  } else if (expected === 'foodgo') {
    await waitFor(() => expect(screen.getByLabelText('filter')).toBeTruthy());
    expect(screen.getByLabelText('cart')).toBeTruthy();             // foodgo's own bottom bar
    expect(screen.queryByText('MENUX7')).toBeNull();
  } else if (expected === 'drillin') {
    await waitFor(() => expect(screen.getByText('DRILLIN MARKER')).toBeTruthy());
    expect(screen.getByText('MENUX7')).toBeTruthy();                // drill-in keeps the footer nav
    expect(document.querySelector('#of-web-menu')).toBeNull();
  }
}

beforeEach(() => cleanup());
afterEach(() => { cleanup(); delete globalThis.__testMenuData; });

describe('phone layout dispatch — {classic, foodgo, drillin, unknown, null} × {web URL, app surface} × {375px, 1280px}', () => {
  const cases = [
    // [variant, surface, width, expected layout]
    ['classic', 'web', 375, 'classic'],    // THE BUG — desktop renders today; must fail pre-fix
    ['classic', 'web', 1280, 'desktop'],
    ['foodgo', 'web', 375, 'foodgo'],
    ['foodgo', 'web', 1280, 'foodgo'],
    ['drillin', 'web', 375, 'drillin'],
    ['drillin', 'web', 1280, 'drillin'],
    ['unknown', 'web', 375, 'classic'],    // unrecognized value coerces to the working mobile layout
    ['unknown', 'web', 1280, 'desktop'],
    ['null', 'web', 375, 'classic'],       // missing preference → working mobile layout, never desktop
    ['null', 'web', 1280, 'desktop'],
    ['classic', 'app', 375, 'classic'],
    ['classic', 'app', 1280, 'classic'],
    ['foodgo', 'app', 375, 'foodgo'],
    ['foodgo', 'app', 1280, 'foodgo'],
    ['drillin', 'app', 375, 'drillin'],
    ['drillin', 'app', 1280, 'drillin'],
    ['unknown', 'app', 375, 'classic'],
    ['unknown', 'app', 1280, 'classic'],
    ['null', 'app', 375, 'classic'],
    ['null', 'app', 1280, 'classic'],
    // Real production shapes (the two actually stored in the DB):
    ['classic-explicit', 'web', 375, 'classic'],        // literal web='classic' → phone gets the mobile menu
    ['classic-explicit', 'web', 1280, 'desktop'],      // literal web='classic' → desktop keeps the web menu
    ['web-classic-drillin-mobile', 'web', 375, 'drillin'],  // Golden Dragon: phone renders the resolved MOBILE variant (drillin)
    ['web-classic-drillin-mobile', 'web', 1280, 'desktop'], // Golden Dragon: desktop honours web='classic'
  ];

  it.each(cases)('%s / %s / %spx renders %s', async (variant, surface, width, expected) => {
    mountCase({ variant, surface, width });
    await expectLayout(expected);
  });
});