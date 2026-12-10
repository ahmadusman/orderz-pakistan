// Footer-nav item model (v3).
//
// Storage shape (design_config.footer_menu_items):
//   v3:    { version: 3, items: [{ id, system?, label, icon, destination, enabled }] }
//   older: a v2 item list, or the legacy slot object keyed
//          left1/left2/home/right1/right2/cart/chat/orders with
//          { label, icon_url, enabled }.
//
// Anything older than v3 is the bar the five-item standard REPLACED, so it is
// not migrated field-by-field: normalizeFooterItems returns the standard bar
// instead. That puts the standard on every restaurant — claimed or unclaimed,
// published or draft, with or without a stored config — without a per-vendor
// database write. A vendor's own list is stored as v3 by the editor and then
// always wins.
//
// The list is ordered — array position IS the item's position in the bar.
// Cart is a system item: fixed behaviour (badge + checkout), but like any other
// item it is renameable, re-iconable, repositionable and hideable.
// Pure, no React — imported by the renderer, the editor and the tests.

export const MAX_FOOTER_ITEMS = 5;

// The only stored shape read as the vendor's own list. Anything older (v2
// lists, legacy slot objects) is the superseded bar → the standard below.
export const FOOTER_ITEMS_VERSION = 3;

// Each destination carries the icon its item adopts when a vendor adds one of
// that type (the editor applies it automatically; the vendor can re-icon after).
export const DESTINATION_TYPES = [
  { type: 'menu', label: 'Menu', defaultIcon: 'utensils' },
  { type: 'category', label: 'A category', defaultIcon: 'list' },
  { type: 'product', label: 'A product', defaultIcon: 'tag' },
  { type: 'cart', label: 'Cart', defaultIcon: 'shopping-cart' },
  { type: 'orders', label: 'Order history', defaultIcon: 'receipt-text' },
  { type: 'profile', label: 'Profile', defaultLabel: 'Profile', defaultIcon: 'user' },
  { type: 'rewards', label: 'Rewards', defaultIcon: 'award' },
  { type: 'table_booking', label: 'Book a table', defaultIcon: 'calendar' },
  { type: 'gift_cards', label: 'Gift cards', defaultIcon: 'gift' },
  { type: 'whatsapp', label: 'WhatsApp', defaultIcon: 'message-circle' },
  { type: 'phone', label: 'Phone call', defaultIcon: 'phone' },
  { type: 'url', label: 'External URL', defaultIcon: 'external-link' },
];

// The ten brand bar appearance skins (design_config.footer_menu_style). Purely
// visual — they draw the vendor's items like every other bar style.
export const BRAND_BAR_STYLES = new Set([
  'notch-dark', 'notch-pink', 'bold-red-bar', 'cherry-bar', 'pakistan-notch',
  'orange-bar', 'crimson-bar', 'teal-bar', 'coral-bar', 'amber-bar',
]);

// Icon objects: { type: 'lucide', name } (built-in library) or
// { type: 'upload', url, opaque } — opaque=false keeps the legacy tinted-silhouette
// rendering for transparent artwork; opaque=true renders full colour.
export function defaultFooterItems() {
  return {
    version: FOOTER_ITEMS_VERSION,
    items: [
      { id: 'menu', system: 'menu', label: 'Menu', icon: { type: 'lucide', name: 'utensils' }, destination: { type: 'menu' }, enabled: true },
      { id: 'profile', label: 'Profile', icon: { type: 'lucide', name: 'user' }, destination: { type: 'profile' }, enabled: true },
      { id: 'cart', system: 'cart', label: 'Cart', icon: { type: 'lucide', name: 'shopping-cart' }, destination: { type: 'cart' }, enabled: true },
      { id: 'rewards', label: 'Rewards', icon: { type: 'lucide', name: 'award' }, destination: { type: 'rewards' }, enabled: true },
      { id: 'gift_cards', label: 'Gift Cards', icon: { type: 'lucide', name: 'gift' }, destination: { type: 'gift_cards' }, enabled: true },
    ],
  };
}

// Finds the system cart item by role — never by array position, because the
// default order (Menu · Profile · Cart · Rewards · Gift Cards) puts Cart third.
function defaultCartItem() {
  return defaultFooterItems().items.find((it) => it.system === 'cart');
}

function sanitizeIcon(icon) {
  if (icon && icon.type === 'upload' && typeof icon.url === 'string' && icon.url) {
    return { type: 'upload', url: icon.url, opaque: icon.opaque !== false };
  }
  if (icon && icon.type === 'lucide' && typeof icon.name === 'string' && icon.name) {
    return { type: 'lucide', name: icon.name };
  }
  return null;
}

function sanitizeItem(it) {
  const system = it.system === 'cart' ? 'cart' : undefined;
  return {
    id: String(it.id),
    ...(system ? { system } : {}),
    label: typeof it.label === 'string' && it.label.trim() ? it.label.trim() : 'Item',
    icon: sanitizeIcon(it.icon) || { type: 'lucide', name: 'utensils' },
    destination: it.destination && typeof it.destination === 'object' ? it.destination : { type: 'menu' },
    enabled: it.enabled !== false,
  };
}

/**
 * normalizeFooterItems — the single read-path for footer_menu_items.
 * A v3 list is the vendor's own and is read as-is. Every older shape (a v2
 * list, a legacy slot object, or nothing at all) is the bar the standard
 * replaced, so it yields the standard five-item bar.
 */
export function normalizeFooterItems(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) {
    return defaultFooterItems();
  }
  if (raw.version !== FOOTER_ITEMS_VERSION) return defaultFooterItems();

  let items = raw.items
    .filter((it) => it && typeof it === 'object' && typeof it.id === 'string')
    .map(sanitizeItem);
  // Cart is a system item — always present, whoever edited the list last,
  // and it counts toward the 5-item cap.
  if (!items.some((it) => it.system === 'cart')) {
    items.splice(Math.min(1, items.length), 0, defaultCartItem());
  }
  items = items.slice(0, MAX_FOOTER_ITEMS);
  if (!items.some((it) => it.system === 'cart')) items[items.length - 1] = defaultCartItem();
  return { version: FOOTER_ITEMS_VERSION, items };
}

const PHONE_DIGITS = (v) => String(v || '').replace(/\D/g, '');

/**
 * validateDestination — used by the editor before a destination is written to
 * the draft. Returns null when valid, otherwise a vendor-readable error.
 */
export function validateDestination(dest) {
  if (!dest || typeof dest !== 'object' || !DESTINATION_TYPES.some((d) => d.type === dest.type)) {
    return 'Pick a destination for this item.';
  }
  if ((dest.type === 'category' || dest.type === 'product') && !(typeof dest.value === 'string' && dest.value)) {
    return dest.type === 'category' ? 'Choose which category this item opens.' : 'Choose which product this item opens.';
  }
  if (dest.type === 'phone' || (dest.type === 'whatsapp' && dest.value)) {
    const digits = PHONE_DIGITS(dest.value);
    if (digits.length < 8 || digits.length > 15) {
      return 'Enter a valid phone number (8–15 digits, country code included).';
    }
  }
  if (dest.type === 'url') {
    const value = String(dest.value || '').trim();
    if (!value) return 'Enter the link this item opens.';
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      if (!/^https?:$/.test(url.protocol)) throw new Error('bad protocol');
    } catch {
      return 'Enter a valid URL (e.g. instagram.com/yourstore).';
    }
  }
  return null;
}

/**
 * isItemRenderable — the customer-side gate. An item pointing at a feature the
 * vendor has disabled (or that its plan doesn't include, or that has no
 * number/link set) is not rendered at all — never rendered as a dead button.
 */
export function isItemRenderable(item, ctx = {}) {
  if (!item || item.enabled === false) return false;
  const d = item.destination || {};
  switch (d.type) {
    case 'whatsapp':
      return Boolean(ctx.whatsappNumber) && ctx.messagingEnabled !== false;
    case 'phone':
      return Boolean(ctx.phone);
    case 'rewards':
      return ctx.rewardsEnabled === true;
    case 'gift_cards':
      return ctx.giftCardsEnabled === true;
    case 'table_booking':
      return ctx.bookingEnabled === true;
    case 'profile':
      // Always available — guests included; the profile page asks them to sign in.
      return true;
    case 'category':
    case 'product':
    case 'url':
      return Boolean(d.value);
    default: // menu, cart, orders
      return true;
  }
}