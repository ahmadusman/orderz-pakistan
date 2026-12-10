import { NAV_GROUPS, NAV_ITEMS_BY_ID, publicPageItem } from '@/lib/vendorNav';
import { createPageUrl } from '@/utils';
import { LayoutDashboard, ShoppingBag } from 'lucide-react';

// RAIL MODULES — the icon rail's eight entries, DERIVED from NAV_GROUPS.
// Nothing here redefines a route, a plan tier or a badge: every tab inside a
// module is the untouched NAV_GROUPS item, so gating and counts behave exactly
// as they did in the old sidebar. Only the grouping is new:
//
//   Home      → the 'today' group's dashboard item ONLY
//   Orders    → the rest of 'today'
//   Menu / Customers / Delivery / Market / Money / Store
//             → the menu / customers / delivery / marketing / business / setup
//               groups, in that order.
const groupById = (id) => NAV_GROUPS.find((g) => g.id === id);

// A group's representative icon is its first item's icon, so the rail can never
// drift from the navigation data.
const groupIcon = (id, fallback) => groupById(id)?.items?.[0]?.icon || fallback;

export const VENDOR_MODULES = [
  { id: 'home', label: 'Home', groupId: 'today', icon: LayoutDashboard, onlyIds: ['dashboard'] },
  { id: 'orders', label: 'Orders', groupId: 'today', icon: groupIcon('today', ShoppingBag), excludeIds: ['dashboard'] },
  { id: 'menu', label: 'Menu', groupId: 'menu', icon: groupIcon('menu', ShoppingBag) },
  { id: 'customers', label: 'Customers', groupId: 'customers', icon: groupIcon('customers', ShoppingBag) },
  { id: 'delivery', label: 'Delivery', groupId: 'delivery', icon: groupIcon('delivery', ShoppingBag) },
  { id: 'market', label: 'Market', groupId: 'marketing', icon: groupIcon('marketing', ShoppingBag) },
  { id: 'money', label: 'Money', groupId: 'business', icon: groupIcon('business', ShoppingBag) },
  { id: 'store', label: 'Store', groupId: 'setup', icon: groupIcon('setup', ShoppingBag) },
];

/**
 * The tabs of one rail module. `vendorSlug` only matters for Store, where the
 * existing Public Page external link is appended exactly as the sidebar did.
 */
export function moduleItems(module, vendorSlug) {
  if (!module) return [];
  const group = groupById(module.groupId);
  if (!group) return [];
  let items = group.items;
  if (module.onlyIds) items = items.filter((i) => module.onlyIds.includes(i.id));
  if (module.excludeIds) items = items.filter((i) => !module.excludeIds.includes(i.id));
  if (module.id === 'store') {
    const pub = publicPageItem(vendorSlug);
    if (pub) items = [...items, pub];
  }
  return items;
}

/**
 * Resolve the active rail module and tab from the current route: find the
 * NAV_ITEMS_BY_ID entry whose path is this page, then the module that holds it.
 */
export function resolveActiveNav(pathname) {
  const current =
    Object.values(NAV_ITEMS_BY_ID).find(
      (it) => !it.external && it.path && createPageUrl(it.path) === pathname
    ) || null;
  if (!current) return { item: null, module: null };
  const module =
    VENDOR_MODULES.find((m) => moduleItems(m).some((i) => i.id === current.id)) || null;
  return { item: current, module };
}

// Full-screen operational surfaces authenticate by terminal token (POS, kitchen,
// waiter pad, kiosk, queue display) and must never get the dashboard chrome.
const FULLSCREEN_VENDOR_PAGES = new Set([
  'StandardPOS', 'KitchenDisplay', 'WaiterInterface', 'KioskView', 'TokenQueueDisplay',
]);

// Every page reached from the rail, plus the dashboard itself. Used to decide
// which routes the shell wraps.
export const VENDOR_SHELL_PAGES = new Set(
  ['VendorDashboard', ...NAV_GROUPS.flatMap((g) => g.items.map((i) => i.path))].filter(
    (p) => p && !FULLSCREEN_VENDOR_PAGES.has(p)
  )
);