// The vendor rail + sub-tab shell is a PRESENTATION refactor: it must present
// exactly the navigation the sidebar already had — same items, same routes,
// same gating — grouped into eight rail modules. These tests pin that contract
// against NAV_GROUPS so a future edit can't silently drop or duplicate a page.
import { describe, it, expect } from 'vitest';
import { NAV_GROUPS, NAV_ITEMS_BY_ID, isItemLocked } from '../src/lib/vendorNav.js';
import {
  VENDOR_MODULES, moduleItems, resolveActiveNav, VENDOR_SHELL_PAGES,
} from '../src/lib/vendorNavModules.js';

describe('rail modules', () => {
  it('has the eight modules in the agreed order', () => {
    expect(VENDOR_MODULES.map((m) => m.label)).toEqual([
      'Home', 'Orders', 'Menu', 'Customers', 'Delivery', 'Market', 'Money', 'Store',
    ]);
  });

  it('Home is the dashboard item only', () => {
    const home = VENDOR_MODULES.find((m) => m.id === 'home');
    expect(moduleItems(home).map((i) => i.id)).toEqual(['dashboard']);
  });

  it('Orders is the rest of the today group', () => {
    const orders = VENDOR_MODULES.find((m) => m.id === 'orders');
    // pending_payments sits in Today for starter+ vendors (featureRegistry:
    // group 'today', minPlan 'starter') — it is a real tile, not a gap.
    expect(moduleItems(orders).map((i) => i.id)).toEqual([
      'orders', 'pending_payments', 'kitchen', 'pos', 'tables', 'token',
    ]);
  });

  it('loses no item: every NAV_GROUPS item appears in exactly one module', () => {
    const presented = VENDOR_MODULES.flatMap((m) => moduleItems(m).map((i) => i.id));
    const fromData = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));
    expect([...presented].sort()).toEqual([...fromData].sort());
    expect(new Set(presented).size).toBe(presented.length);
  });

  it('keeps the Public Page link on Store only when the vendor has a slug', () => {
    const store = VENDOR_MODULES.find((m) => m.id === 'store');
    expect(moduleItems(store).some((i) => i.id === 'public_page')).toBe(false);
    const withSlug = moduleItems(store, 'pizza-palace');
    expect(withSlug[withSlug.length - 1]).toMatchObject({
      id: 'public_page', href: '/WebMenu?slug=pizza-palace', external: true,
    });
  });

  it('does not change gating: each module tab keeps its own minPlan', () => {
    const kitchen = moduleItems(VENDOR_MODULES.find((m) => m.id === 'orders'))
      .find((i) => i.id === 'kitchen');
    expect(kitchen.minPlan).toBe('all_in_one');
    expect(isItemLocked(kitchen, 'standard')).toBe(true);
    expect(isItemLocked(kitchen, 'all_in_one')).toBe(false);
  });
});

describe('active module resolution', () => {
  it('maps each module page to its rail module', () => {
    const cases = {
      '/VendorDashboard': 'home',
      '/OrderManagement': 'orders',
      '/MenuManagement': 'menu',
      '/CRM': 'customers',
      '/DeliveryZoneManagement': 'delivery',
      '/CouponManagement': 'market',
      '/Money': 'money',
      '/StoreSettings': 'store',
    };
    Object.entries(cases).forEach(([path, moduleId]) => {
      expect(resolveActiveNav(path).module?.id, path).toBe(moduleId);
    });
  });

  it('resolves the tab itself from NAV_ITEMS_BY_ID', () => {
    expect(resolveActiveNav('/LoyaltyManagement').item.id).toBe('loyalty');
    expect(resolveActiveNav('/nope')).toEqual({ item: null, module: null });
  });
});

describe('which pages get the shell', () => {
  it('covers every rail destination plus the dashboard', () => {
    expect(VENDOR_SHELL_PAGES.has('VendorDashboard')).toBe(true);
    expect(VENDOR_SHELL_PAGES.has('Money')).toBe(true);
    expect(VENDOR_SHELL_PAGES.has('StoreSettings')).toBe(true);
  });

  it('never wraps the full-screen terminal surfaces', () => {
    ['StandardPOS', 'KitchenDisplay', 'WaiterInterface', 'KioskView', 'TokenQueueDisplay'].forEach((p) => {
      expect(VENDOR_SHELL_PAGES.has(p), p).toBe(false);
    });
  });

  it('leaves customer and admin pages out', () => {
    ['Home', 'WebMenu', 'CustomerMenu', 'AdminDashboard'].forEach((p) => {
      expect(VENDOR_SHELL_PAGES.has(p), p).toBe(false);
    });
  });
});