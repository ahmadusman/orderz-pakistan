// @vitest-environment jsdom
//
// Classic Design 1 — the app-style home of the Classic template on the mobile
// surface. Tested through its REAL call site (ClassicDesign1Menu rendering the
// menu data exactly as CustomerMenu passes it), not through helpers:
//
//   1. Default is 'original' — an absent/unknown/typo'd token can never dispatch
//      the menu into Design 1, so every existing vendor is unchanged.
//   2. Every band renders from the vendor's own data (header, banner, category
//      tiles, deals, popular, category sections, bottom nav).
//   3. A plain dish adds straight to the cart; a dish with variations opens the
//      item sheet instead — the same split the classic menu makes.
//   4. Empty data degrades gracefully: no phantom deals/popular bands.
//   5. The brand colour reskins the design without moving its layout.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: { TableReservation: { create: vi.fn(async () => ({})) } },
    functions: { invoke: vi.fn(async () => ({ data: {} })) },
  },
}));

// The vendor's own Deals list (VendorDeal) arrives through this hook — held here
// so each test can say exactly what the store has published.
const dealState = vi.hoisted(() => ({ cards: [] }));
vi.mock('@/hooks/useVendorDeals', () => ({ default: () => dealState.cards }));

// Banners are the vendor's own Banner records, read through this hook.
const bannerState = vi.hoisted(() => ({ cards: [] }));
vi.mock('@/hooks/useVendorBanners', () => ({ default: () => bannerState.cards }));

import ClassicDesign1Menu from '@/components/classic/ClassicDesign1Menu';
import LayoutSection from '@/components/design/sections/LayoutSection';
import { resolveClassicDesign, CLASSIC_DESIGN_IDS } from '@/lib/classicDesigns';

// The real page mounts the menu inside the app's QueryClient provider, and
// ClassicDesign1Menu renders TableBookingDialog (a useMutation consumer) — so
// the test renders through the same wrapper the app supplies.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const Providers = ({ children }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const profile = {
  vendor_id: 'v1',
  vendor_store_name: 'Burger Point',
  vendor_logo_url: '',
  vendor_location: { address: '12 Main St, Toronto' },
  subscription_package: 'standard',
};

const categories = [
  { id: 'c1', name: 'Burgers', is_active: true },
  { id: 'c2', name: 'Drinks', is_active: true },
];

const menuItems = [
  { id: 'm1', name: 'Classic Burger', description: 'Beef patty, cheese', category_id: 'c1', base_price: 9.5, is_halal: true, is_available: true },
  { id: 'm2', name: 'Zinger', description: 'Crispy chicken', category_id: 'c1', base_price: 10, size_variations: [{ name: 'Regular', price: 10 }], is_available: true },
  { id: 'm3', name: 'Cola', category_id: 'c2', base_price: 2, is_available: true },
];

const offerItems = [
  { id: 'm1', name: 'Classic Burger', category_id: 'c1', base_price: 9.5, has_discount: true, discount_value: 20, discount_type: 'percentage' },
];

function renderMenu(props = {}) {
  const handlers = { onAddItem: vi.fn(), onOpenItem: vi.fn(), onShowCheckout: vi.fn() };
  const utils = render(
    <MemoryRouter>
      <ClassicDesign1Menu
        profile={profile}
        categories={categories}
        menuItems={menuItems}
        design={{ primary_color: '#e0245e', special_offers_title: 'Hot Deals', featured_title: 'Most Loved' }}
        currency="USD"
        isStoreOpen
        featuredItems={[menuItems[0]]}
        offerItems={offerItems}
        cart={[{ id: 'l1', quantity: 2 }]}
        customerAddress=""
        vendorId="v1"
        {...handlers}
        {...props}
      />
    </MemoryRouter>,
    { wrapper: Providers },
  );
  return { ...utils, ...handlers };
}

afterEach(() => {
  cleanup();
  dealState.cards = [];
  bannerState.cards = [];
});

describe('resolveClassicDesign', () => {
  it('defaults to original so no existing vendor changes', () => {
    expect(resolveClassicDesign({})).toBe('original');
    expect(resolveClassicDesign(undefined)).toBe('original');
    expect(resolveClassicDesign({ classic_design: 'design7' })).toBe('original');
    // The three original designs stay first (so the default keeps working) and
    // the eight shell-based designs follow.
    expect(CLASSIC_DESIGN_IDS).toEqual([
      'original', 'design1', 'design2',
      'spotlight', 'compact', 'gallery', 'rail', 'magazine', 'stories', 'menucard', 'carousel',
    ]);
  });

  it('honours an explicit design1', () => {
    expect(resolveClassicDesign({ classic_design: 'design1' })).toBe('design1');
  });
});

describe('ClassicDesign1Menu', () => {
  it('renders every band from the vendor’s own data', () => {
    const { container } = renderMenu();

    // Brand header: logo + Deliver-to address, and nothing else (banners moved
    // out of it, down below Deals & Offers — covered in the Banner band suite).
    expect(screen.getByText('Deliver to')).toBeTruthy();
    expect(document.querySelector('.vlogo')).toBeTruthy();

    // Category tiles and the section heading share the category name
    expect(screen.getAllByText('Burgers').length).toBeGreaterThanOrEqual(2);

    // Deals band uses the vendor's own title and discount label
    expect(screen.getByText('Hot Deals')).toBeTruthy();
    expect(screen.getByText('20% OFF')).toBeTruthy();

    // Popular band uses the vendor's own title
    expect(screen.getByText('Most Loved')).toBeTruthy();

    // The menu itself, with its real formatted price (the featured dish also
    // shows its price in the Popular card, so burger's price appears twice)
    expect(screen.getAllByText('USD 9.50').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('USD 2.00')).toBeTruthy();

    // EXACTLY ONE bottom bar, and it is the configurable Classic bar
    // (CustomerMenuFooterNav) — never a second, hardcoded tab bar.
    expect(container.querySelectorAll('.fixed.bottom-0').length).toBe(1);
  });

  it('reads the vendor footer configuration — order, labels and the Profile item', () => {
    renderMenu({
      design: {
        primary_color: '#e0245e',
        footer_menu_items: {
          version: 3,
          items: [
            { id: 'profile', label: 'ACCOUNTX9', icon: { type: 'lucide', name: 'user-round' }, destination: { type: 'profile' }, enabled: true },
            { id: 'menu', label: 'MENUX9', icon: { type: 'lucide', name: 'utensils' }, destination: { type: 'menu' }, enabled: true },
            { id: 'cart', system: 'cart', label: 'CARTX9', icon: { type: 'lucide', name: 'shopping-cart' }, destination: { type: 'cart' }, enabled: true },
          ],
        },
      },
    });
    expect(screen.getAllByText('ACCOUNTX9').length).toBe(1);
    expect(screen.getAllByText('MENUX9').length).toBe(1);
    expect(screen.getAllByText('CARTX9').length).toBe(1);
    // The hardcoded tab bar's labels are gone with it.
    expect(screen.queryByText('Rewards')).toBeNull();
    expect(screen.queryByText('Search')).toBeNull();
  });

  it('stays a centred phone column on a wide screen, with one bar', () => {
    const { container } = renderMenu();
    const root = container.firstChild;
    expect(root.getAttribute('style')).toContain('max-width: 480px');
    expect(root.getAttribute('style')).toContain('margin: 0px auto');

    // ONE bottom bar for the whole Classic family.
    expect(container.querySelectorAll('.fixed.bottom-0').length).toBe(1);
  });

  it('adds a plain dish straight to the cart but opens a dish with options', () => {
    const { onAddItem, onOpenItem } = renderMenu();

    fireEvent.click(screen.getByLabelText('Add Cola to cart'));
    expect(onAddItem).toHaveBeenCalledTimes(1);
    expect(onAddItem.mock.calls[0][0].id).toBe('m3');

    fireEvent.click(screen.getByLabelText('Add Zinger to cart'));
    expect(onOpenItem).toHaveBeenCalledTimes(1);
    expect(onOpenItem.mock.calls[0][0].id).toBe('m2');
    expect(onAddItem).toHaveBeenCalledTimes(1);
  });

  it('marks an unavailable dish instead of offering Add', () => {
    renderMenu({
      menuItems: [{ id: 'm9', name: 'Sold Out Wrap', category_id: 'c1', base_price: 7, is_available: false }],
      featuredItems: [],
      offerItems: [],
    });
    expect(screen.getByText('Unavailable')).toBeTruthy();
    expect(screen.queryByLabelText('Add Sold Out Wrap to cart')).toBeNull();
  });

  it('hides deals, banners, popular and sections when there is nothing to show', () => {
    renderMenu({ categories: [], menuItems: [], featuredItems: [], offerItems: [] });
    expect(screen.queryByText('Hot Deals')).toBeNull();
    expect(screen.queryByText('Most Loved')).toBeNull();
    expect(document.querySelector('.c1-banner')).toBeNull();
    expect(screen.getByText('This menu has no dishes available right now.')).toBeTruthy();
  });

  it('reskins on the vendor colour without changing the layout', () => {
    const { container: red, unmount } = renderMenu({ design: { primary_color: '#e0245e' } });
    const redStructure = red.textContent;
    const redStyle = red.firstChild.getAttribute('style');
    expect(redStyle).toContain('--brand: #e0245e');
    unmount();

    const { container: dark } = renderMenu({ design: { primary_color: '#123456' } });
    const darkStyle = dark.firstChild.getAttribute('style');
    expect(darkStyle).toContain('--brand: #123456');
    // A dark brand still needs white type on it.
    expect(darkStyle).toContain('--on-brand: #ffffff');
    expect(redStyle).toContain('--on-brand: #ffffff');

    // Same layout, same content — only the colour token differs.
    expect(dark.textContent).toBe(redStructure);
  });
});

// The deals band reads BOTH offer sources through @/lib/specialOffers: the
// vendor's own Deals list (each one FEATURING a menu item) and the vendor's
// discounted dishes (what the web Special Offers block shows). It hides only
// when neither has anything.
describe('Deals band — every offer source', () => {
  const featuredDeal = { id: 'd1', product_id: 'm1', eyebrow: '2 FOR 1', headline: 'Any 2 pizzas for $25' };

  it('shows a deal that features a product even when no dish is discounted', () => {
    dealState.cards = [featuredDeal];
    renderMenu({ offerItems: [] });

    expect(screen.getByText('Hot Deals')).toBeTruthy();
    expect(screen.getByText('2 FOR 1')).toBeTruthy();
    expect(screen.getByText('Any 2 pizzas for $25')).toBeTruthy();
  });

  it('stands the product name in when the deal has no copy of its own', () => {
    dealState.cards = [{ id: 'd2', product_id: 'm3' }];
    renderMenu({ offerItems: [], featuredItems: [] });
    expect(document.querySelectorAll('.deal').length).toBe(1);
    expect(screen.getAllByText('Cola').length).toBeGreaterThanOrEqual(1);
  });

  it('shows discounted dishes from the shared offers list alongside them', () => {
    dealState.cards = [featuredDeal];
    renderMenu({ offerItems });
    expect(screen.getByText('20% OFF')).toBeTruthy();
    expect(screen.getByText('Any 2 pizzas for $25')).toBeTruthy();
    expect(screen.getAllByText('Classic Burger').length).toBeGreaterThanOrEqual(1);
  });

  it('a deal card opens the product it features', () => {
    dealState.cards = [featuredDeal];
    const { onOpenItem } = renderMenu({ offerItems: [] });
    const deals = document.querySelectorAll('.deal');
    expect(deals.length).toBe(1);
    expect(deals[0].tagName).toBe('BUTTON');
    fireEvent.click(deals[0]);
    expect(onOpenItem).toHaveBeenCalledTimes(1);
    expect(onOpenItem.mock.calls[0][0].id).toBe('m1');
  });

  it('keeps the curved card CSS: square card, brand block under a photo curved UP', () => {
    dealState.cards = [featuredDeal];
    renderMenu({ offerItems: [] });

    expect(document.querySelector('.deal .dtop')).toBeTruthy();
    const css = Array.from(document.querySelectorAll('style')).map((s) => s.textContent).join('\n');
    expect(css).toContain('.c1-deals .deal { aspect-ratio: 1; }');
    // The divider broke the other way: the brand block's bottom is straight and
    // sits UNDER the photo, whose rounded top corners rise in the middle.
    expect(css).toContain('.c1-deals .deal .dtop { z-index: 1; }');
    expect(css.replace(/\s+/g, ' ')).toContain(
      '.c1-deals .deal .dimg { position: relative; z-index: 2; border-radius: 50% 50% 0 0 / 20px 20px 0 0; }',
    );
    expect(css).not.toContain('0 0 50% 50% / 0 0 26px 26px');

    // The photo still tucks up into the band, and the band is tall enough
    // that a two-line headline keeps clear air above it.
    const img = document.querySelector('.deal .dimg');
    expect(img.style.marginTop).toBe('-14px');
    expect(document.querySelector('.deal .dtop').style.height).toBe('58%');
  });

  it('stays hidden when neither source has an offer', () => {
    dealState.cards = [];
    renderMenu({ offerItems: [] });
    expect(screen.queryByText('Hot Deals')).toBeNull();
    expect(document.querySelector('.deal')).toBeNull();
  });
});

// The banner band: the vendor's Banner records, placed BELOW Deals & Offers —
// out of the brand header — in the shape design_config.banner_orientation picks.
describe('Banner band', () => {
  const banner = (id, productId) => ({
    id,
    image_url: `https://example.com/${id}.jpg`,
    product_id: productId || '',
  });

  it('sits below Deals & Offers and nowhere in the brand header', () => {
    dealState.cards = [{ id: 'd1', product_id: 'm1', eyebrow: '2 FOR 1', headline: 'Any 2 pizzas' }];
    bannerState.cards = [banner('b1', 'm2'), banner('b2')];
    renderMenu();

    const dealsSection = document.querySelector('.c1-deals');
    const bannerSection = document.querySelector('.c1-banner').closest('section');
    expect(dealsSection).toBeTruthy();
    expect(bannerSection).toBeTruthy();
    // Deals first, banners after it in document order.
    expect(dealsSection.compareDocumentPosition(bannerSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // The header ends at the logo + address + save heart row.
    const header = document.querySelector('.vlogo').closest('div[style*="linear-gradient"]');
    expect(header.querySelector('.c1-banner')).toBeNull();
  });

  it('a linked banner opens its product; an unlinked one opens nothing', () => {
    bannerState.cards = [banner('b1', 'm2'), banner('b2')];
    const { onOpenItem } = renderMenu();

    const cards = document.querySelectorAll('.c1-banner');
    expect(cards.length).toBe(2);
    expect(cards[0].tagName).toBe('BUTTON');
    expect(cards[1].tagName).toBe('DIV');

    fireEvent.click(cards[0]);
    expect(onOpenItem).toHaveBeenCalledTimes(1);
    expect(onOpenItem.mock.calls[0][0].id).toBe('m2');
  });

  it('horizontal is one wide 2:1 slide at a time with dots', () => {
    bannerState.cards = [banner('b1', 'm2'), banner('b2')];
    renderMenu({ design: { primary_color: '#e0245e', banner_orientation: 'horizontal' } });

    expect(document.querySelector('.c1-banner').style.aspectRatio).toBe('2 / 1');
    expect(screen.getByLabelText('Banner 1')).toBeTruthy();
    expect(screen.getByLabelText('Banner 2')).toBeTruthy();
  });

  it('vertical is a portrait row with no auto-advance dots', () => {
    bannerState.cards = [banner('b1', 'm2'), banner('b2')];
    renderMenu({ design: { primary_color: '#e0245e', banner_orientation: 'vertical' } });

    expect(document.querySelector('.c1-banner').style.aspectRatio).toBe('3 / 4');
    expect(screen.queryByLabelText('Banner 1')).toBeNull();
  });

  it('hides the whole band when no banner is active', () => {
    bannerState.cards = [];
    renderMenu();
    expect(document.querySelector('.c1-banner')).toBeNull();
  });
});

// Where the vendor actually picks the design: Design Studio → Layout. The
// picker must be FINDABLE — rendered through the real LayoutSection.
describe('LayoutSection — Classic design picker', () => {
  const renderLayout = (config) => render(<LayoutSection config={config} setConfig={() => {}} />);

  it('offers Design 1 on a classic menu', () => {
    renderLayout({ layout_variant: 'classic', primary_color: '#2e6be6' });
    expect(screen.getByText('Classic design')).toBeTruthy();
    expect(screen.getByText('Design 1')).toBeTruthy();
  });

  it('is still there on a Drill-In menu, saying why it has no effect', () => {
    renderLayout({ layout_variant: 'drillin', primary_color: '#2e6be6' });
    expect(screen.getByText('Design 1')).toBeTruthy();
    expect(screen.getByText(/not Classic/)).toBeTruthy();
  });
});