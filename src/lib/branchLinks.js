// Linked branches — presentation-only links between SEPARATE single-vendor
// stores. Nothing is shared: each branch keeps its own menu, cart, orders and
// loyalty. All this does is open on a small "choose a location" page and jump
// the customer to the sibling store's own menu.
//
// Config lives on design_config (branch_label, branch_links, branch_selector_enabled)
// so it travels with the vendor's design draft/publish like every other setting.

// Query flag a sibling opens with. It means "arrived from another branch's
// picker", so this store opens straight to its menu instead of showing its own
// picker back — that is what stops the two pickers from bouncing forever.
export const BRANCH_BYPASS_PARAM = 'b';

// Normalised sibling links. Blank/incomplete rows are dropped so a half-typed
// row never renders a dead card.
export function branchLinksOf(design) {
  const raw = Array.isArray(design?.branch_links) ? design.branch_links : [];
  return raw
    .map((l) => ({ label: String(l?.label || '').trim(), url: String(l?.url || '').trim() }))
    .filter((l) => l.url);
}

// The picker is on unless the vendor turned it off, and only while there is at
// least one sibling to choose between.
export function branchPickerActive(design) {
  return design?.branch_selector_enabled !== false && branchLinksOf(design).length > 0;
}

// Where a sibling ends up. Full URLs and site-relative paths are used as
// typed; anything else is treated as a vendor slug on THIS app, opened on
// whichever menu the visitor is already using (web menu or the app menu).
export function resolveBranchUrl(url, menuPath = '/WebMenu') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^(https?:)?\/\//i.test(raw) || raw.startsWith('/')) return raw;
  // A bare hostname (menu.example.com) — dots are never in a vendor slug.
  if (raw.includes('.') && !raw.includes('/')) return `https://${raw}`;
  return `${menuPath}?slug=${encodeURIComponent(raw.replace(/^\/+/, ''))}`;
}

// Append the skip flag, respecting an existing query string.
export function withBranchBypass(url) {
  const raw = String(url || '');
  return `${raw}${raw.includes('?') ? '&' : '?'}${BRANCH_BYPASS_PARAM}=1`;
}

const pickedKey = (vendorId) => `of_branch_picked:${vendorId || 'default'}`;

// Session-scoped so the picker shows again on the next fresh visit (intended),
// but not on every in-page navigation.
export function isBranchPicked(vendorId) {
  try {
    return window.sessionStorage.getItem(pickedKey(vendorId)) === '1';
  } catch {
    return false;
  }
}

export function markBranchPicked(vendorId) {
  try {
    window.sessionStorage.setItem(pickedKey(vendorId), '1');
  } catch {
    /* storage blocked (private mode) — the picker simply shows again */
  }
}

export function clearBranchPicked(vendorId) {
  try {
    window.sessionStorage.removeItem(pickedKey(vendorId));
  } catch {
    /* no-op */
  }
}

const VENDOR_ID_RE = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

// Which store a branch link points at. Sibling links are typed by hand in the
// Design Studio, so every shape in use is read: ?vendor=<id>, ?slug= / ?s= /
// ?store=<slug>, and /vendor/<slug>. Returns empty values for a link to another
// site (nothing to look up there).
export function parseBranchTarget(url) {
  const raw = String(url || '').trim();
  if (!raw) return { slug: null, vendorId: null };
  let parsed;
  try {
    parsed = new URL(raw, typeof window !== 'undefined' ? window.location.origin : 'https://app.local');
  } catch {
    return { slug: null, vendorId: null };
  }
  const params = parsed.searchParams;
  const vendorParam = (params.get('vendor') || params.get('vendor_id') || '').trim();
  const vendorId = VENDOR_ID_RE.test(vendorParam) ? vendorParam : null;
  const slug = ['slug', 's', 'store'].map((key) => (params.get(key) || '').trim()).find(Boolean)
    || (vendorParam && !vendorId ? vendorParam : '')
    || (parsed.pathname.match(/^\/vendor\/([^/]+)\/?$/) || [])[1]
    || null;
  return { slug: slug ? decodeURIComponent(slug) : null, vendorId };
}

// Straight-line distance in km between two {lat, lng} points.
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}