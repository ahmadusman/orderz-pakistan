import { describe, it, expect } from 'vitest';
import {
  normalizeFooterItems,
  FOOTER_ITEMS_VERSION,
  validateDestination,
  BRAND_BAR_STYLES,
  isItemRenderable,
  defaultFooterItems,
  MAX_FOOTER_ITEMS,
  DESTINATION_TYPES,
} from '../src/lib/footerNavItems';
import { FOOTER_NAV_ICONS, resolveFooterNavIcon } from '../src/lib/footerNavIcons';

// ── 1. Item model (v3): ordered list of 3–5 vendor-defined items; cart is a
//      system item but renameable / re-iconable / repositionable / hideable.
//      Every older stored shape is the superseded bar → the standard bar. ────
describe('footer nav item model (v3)', () => {
  const STANDARD = ['Menu', 'Profile', 'Cart', 'Rewards', 'Gift Cards'];

  it('a legacy slot config yields the standard bar, not a migrated slot list', () => {
    const legacy = {
      left1: { label: 'Menu', icon_url: 'https://cdn.example.com/menu.svg' },
      cart: { label: 'Basket' },
      chat: { label: 'WhatsApp', enabled: false },
      orders: { label: 'My Orders' },
    };
    const { version, items } = normalizeFooterItems(legacy);
    expect(version).toBe(FOOTER_ITEMS_VERSION);
    expect(items.map((i) => i.label)).toEqual(STANDARD);
    expect(items[2].system).toBe('cart');
  });

  it('a stored v2 list is replaced by the standard bar', () => {
    const v2 = {
      version: 2,
      items: [
        { id: 'menu', label: 'Home', destination: { type: 'menu' }, enabled: true },
        { id: 'chat', label: 'Chat', destination: { type: 'whatsapp' }, enabled: true },
      ],
    };
    expect(normalizeFooterItems(v2).items.map((i) => i.label)).toEqual(STANDARD);
  });

  it('empty / missing config yields the five standard items, in order', () => {
    const { items } = normalizeFooterItems(undefined);
    expect(items.map((i) => i.label)).toEqual(['Menu', 'Profile', 'Cart', 'Rewards', 'Gift Cards']);
    expect(items.map((i) => i.destination.type)).toEqual(['menu', 'profile', 'cart', 'rewards', 'gift_cards']);
    expect(items.map((i) => i.icon.name)).toEqual(['utensils', 'user', 'shopping-cart', 'award', 'gift']);
    // Cart is the system item, found by role — never by array index.
    expect(items[2].system).toBe('cart');
    // The old Chat/WhatsApp item is gone from the default bar.
    expect(items.some((i) => i.destination.type === 'whatsapp')).toBe(false);
    expect(items.length).toBeLessThanOrEqual(MAX_FOOTER_ITEMS);
  });

  it('every destination carries a default icon the icon library resolves', () => {
    for (const entry of DESTINATION_TYPES) {
      expect(entry.defaultIcon, `${entry.type} needs a default icon`).toBeTruthy();
      expect(resolveFooterNavIcon(entry.defaultIcon), `${entry.type} → ${entry.defaultIcon} must resolve`).toBeTruthy();
    }
  });

  it('re-adds the system cart by role even when it sat third in the vendor list', () => {
    const { items } = normalizeFooterItems({
      version: FOOTER_ITEMS_VERSION,
      items: [
        { id: 'menu', label: 'Menu', destination: { type: 'menu' }, enabled: true },
        { id: 'profile', label: 'Profile', destination: { type: 'profile' }, enabled: true },
      ],
    });
    expect(items.some((i) => i.system === 'cart')).toBe(true);
    expect(items.find((i) => i.system === 'cart').label).toBe('Cart');
  });

  it('a v3 list always keeps the system cart even if an editor dropped it', () => {
    const v2 = {
      version: FOOTER_ITEMS_VERSION,
      items: [
        { id: 'a', label: 'Deals', icon: { type: 'lucide', name: 'percent' }, destination: { type: 'rewards' }, enabled: true },
        { id: 'menu', label: 'Menu', destination: { type: 'menu' }, enabled: true },
      ],
    };
    const { items } = normalizeFooterItems(v2);
    expect(items.some((i) => i.system === 'cart')).toBe(true);
  });

  it('caps the list at 5 items and sanitizes malformed entries', () => {
    const v3 = {
      version: FOOTER_ITEMS_VERSION,
      items: Array.from({ length: 7 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}`, destination: { type: 'menu' } })),
    };
    expect(normalizeFooterItems(v3).items.length).toBe(MAX_FOOTER_ITEMS);
    const junk = { version: FOOTER_ITEMS_VERSION, items: [null, { nope: true }, { id: 'ok' }] };
    const { items } = normalizeFooterItems(junk);
    expect(items.length).toBe(2); // junk dropped, cart re-added
  });

  it('defaults are well-formed', () => {
    const d = defaultFooterItems();
    expect(d.items.every((i) => i.label && i.icon && i.destination)).toBe(true);
  });
});

// ── 2. Destinations: picker types + save-time validation ─────────────────────
describe('destination validation', () => {
  it('accepts a bare-domain URL and rejects non-http schemes and empties', () => {
    expect(validateDestination({ type: 'url', value: 'instagram.com/store' })).toBeNull();
    expect(validateDestination({ type: 'url', value: 'https://example.com/menu?a=1' })).toBeNull();
    expect(validateDestination({ type: 'url', value: 'javascript:alert(1)' })).toMatch(/valid URL/i);
    expect(validateDestination({ type: 'url', value: '' })).toMatch(/link/i);
  });

  it('validates phone and WhatsApp numbers at 8–15 digits', () => {
    expect(validateDestination({ type: 'phone', value: '+92 300 1234567' })).toBeNull();
    expect(validateDestination({ type: 'phone', value: '12345' })).toMatch(/8–15/);
    expect(validateDestination({ type: 'whatsapp', value: '+1 (416) 555-0123' })).toBeNull();
    // no custom value = falls back to the store number — valid
    expect(validateDestination({ type: 'whatsapp' })).toBeNull();
  });

  it('category and product destinations require a chosen value', () => {
    expect(validateDestination({ type: 'category', value: 'c1' })).toBeNull();
    expect(validateDestination({ type: 'category' })).toMatch(/category/i);
    expect(validateDestination({ type: 'product' })).toMatch(/product/i);
  });

  it('all twelve destination types are registered and validated', () => {
    expect(DESTINATION_TYPES).toHaveLength(12);
    // Profile needs no value — the page itself asks a guest to sign in.
    expect(validateDestination({ type: 'profile' })).toBeNull();
    expect(validateDestination({ type: 'teleport' })).toMatch(/destination/i);
  });
});

// ── 3. Customer-side gating: an item pointing at a disabled feature does not
//      render at all — never as a dead button. ────────────────────────────────
describe('customer-side feature gating', () => {
  const item = (type, value) => ({ id: 'x', label: 'X', destination: { type, value }, enabled: true });

  it('rewards / gift cards render only when the plan includes them', () => {
    expect(isItemRenderable(item('rewards'), { rewardsEnabled: false })).toBe(false);
    expect(isItemRenderable(item('rewards'), { rewardsEnabled: true })).toBe(true);
    expect(isItemRenderable(item('gift_cards'), {})).toBe(false);
    expect(isItemRenderable(item('gift_cards'), { giftCardsEnabled: true })).toBe(true);
  });

  it('table booking renders only when the vendor enabled online booking', () => {
    expect(isItemRenderable(item('table_booking'), { bookingEnabled: true })).toBe(true);
    expect(isItemRenderable(item('table_booking'), {})).toBe(false);
  });

  it('whatsapp renders only with a store number and messaging on', () => {
    expect(isItemRenderable(item('whatsapp'), { whatsappNumber: '923001234567', messagingEnabled: true })).toBe(true);
    expect(isItemRenderable(item('whatsapp'), { whatsappNumber: '', messagingEnabled: true })).toBe(false);
    expect(isItemRenderable(item('whatsapp'), { whatsappNumber: '923001234567', messagingEnabled: false })).toBe(false);
  });

  it('phone renders only with a vendor phone; url/category/product need their value', () => {
    expect(isItemRenderable(item('phone'), { phone: '+14165550123' })).toBe(true);
    expect(isItemRenderable(item('phone'), {})).toBe(false);
    expect(isItemRenderable(item('url'))).toBe(false);
    expect(isItemRenderable(item('category', 'c1'))).toBe(true);
    expect(isItemRenderable(item('product', 'p1'))).toBe(true);
  });

  it('disabled items never render; menu / cart / orders / profile always render when enabled', () => {
    expect(isItemRenderable({ ...item('menu'), enabled: false }, {})).toBe(false);
    for (const t of ['menu', 'cart', 'orders']) expect(isItemRenderable(item(t), {})).toBe(true);
    // Profile is for guests too — no plan flag, no vendor setting gates it.
    expect(isItemRenderable(item('profile'), {})).toBe(true);
    expect(isItemRenderable(item('profile'), { rewardsEnabled: false, giftCardsEnabled: false })).toBe(true);
  });
});

// ── 4. Icon library: 30–45 restaurant-relevant, searchable, all resolvable ───
describe('footer nav icon library', () => {
  it('ships 30–45 restaurant-relevant icons with unique names and search labels', () => {
    expect(FOOTER_NAV_ICONS.length).toBeGreaterThanOrEqual(30);
    expect(FOOTER_NAV_ICONS.length).toBeLessThanOrEqual(45);
    expect(new Set(FOOTER_NAV_ICONS.map((i) => i.name)).size).toBe(FOOTER_NAV_ICONS.length);
    for (const icon of FOOTER_NAV_ICONS) {
      expect(icon.label, `${icon.name} needs a search label`).toBeTruthy();
      // lucide-react icons are forwardRef components (objects), not functions
      expect(icon.Icon, `${icon.name} needs a lucide component`).toBeTruthy();
    }
  });

  it('resolves the system icons and returns null (never throws) for unknown names', () => {
    for (const name of ['utensils', 'shopping-cart', 'message-circle', 'receipt-text', 'pizza', 'phone']) {
      expect(resolveFooterNavIcon(name)?.Icon).toBeTruthy();
    }
    expect(resolveFooterNavIcon('does-not-exist')).toBeNull();
  });
});

// ── 5. The standard bar reaches every restaurant: a brand-bar vendor, an
//      unclaimed listing and a vendor with no stored config all read the same
//      five items, because every shape older than v3 is the superseded bar. ──
describe('outdated footer configs fall back to the standard bar', () => {
  const STANDARD = ['Menu', 'Profile', 'Cart', 'Rewards', 'Gift Cards'];

  it('a brand-bar vendor with a legacy slot config gets the standard bar, never the old three', () => {
    const legacy = { left1: { label: 'Menu' }, home: { label: 'Cart' }, right1: { label: 'Chat' }, left2: { label: 'Search', enabled: true } };
    expect(normalizeFooterItems(legacy).items.map((i) => i.label)).toEqual(STANDARD);
  });

  it('a brand-bar vendor with no stored config gets the standard bar too', () => {
    expect(normalizeFooterItems(undefined).items.map((i) => i.label)).toEqual(STANDARD);
  });

  it('BRAND_BAR_STYLES covers exactly the ten brand bar values', () => {
    expect(BRAND_BAR_STYLES.size).toBe(10);
    for (const s of ['notch-dark', 'notch-pink', 'bold-red-bar', 'cherry-bar', 'pakistan-notch', 'orange-bar', 'crimson-bar', 'teal-bar', 'coral-bar', 'amber-bar']) {
      expect(BRAND_BAR_STYLES.has(s)).toBe(true);
    }
  });
});