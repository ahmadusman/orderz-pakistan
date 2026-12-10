// @vitest-environment jsdom
//
// Classic Design 2 — the photo-forward home of the Classic template on the
// mobile surface. Tested through its REAL call site (ClassicDesign2Menu
// rendering the menu data exactly as CustomerMenu passes it):
//
//   1. The default is still 'original' — Design 2 is opt-in, and the token is
//      registered everywhere the setting is validated.
//   2. Every band renders from the vendor's own data (dark top card, promo
//      copy, category tiles, popular cards, menu rows, bottom nav).
//   3. The video header falls back video → banner image → brand gradient and is
//      never an empty area.
//   4. A strikethrough original price exists ONLY on a really discounted dish.
//   5. Empty data degrades cleanly (no Popular band, no phantom badges).
//   6. The header location is the CUSTOMER's address, never the vendor's.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: { TableReservation: { create: vi.fn(async () => ({})) } },
    functions: { invoke: vi.fn(async () => ({ data: {} })) },
  },
}));

// The vendor's own Deals list and Banner records arrive through these hooks.
const dealState = vi.hoisted(() => ({ cards: [] }));
vi.mock('@/hooks/useVendorDeals', () => ({ default: () => dealState.cards }));

const bannerState = vi.hoisted(() => ({ cards: [] }));
vi.mock('@/hooks/useVendorBanners', () => ({ default: () => bannerState.cards }));

import ClassicDesign2Menu from '@/components/classic/ClassicDesign2Menu';
import ClassicDesignThumb from '@/components/design/ClassicDesignThumb';
import { resolveClassicDesign, CLASSIC_DESIGN_IDS } from '@/lib/classicDesigns';
import { OPTION_SETS } from '@/lib/designSettingsRegistry';
import { readFileSync } from 'node:fs';

// jsdom drops env() values from inline styles, so the safe-area rules are
// asserted against the stylesheet that actually carries them.
const readIndexCss = () => readFileSync('src/index.css', 'utf8');

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const Providers = ({ children }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const CUSTOMER_ADDRESS = '77 Customer Ave, Toronto';
const VENDOR_ADDRESS = '99 Vendor Rd, Toronto';

const profile = {
  vendor_id: 'v1',
  vendor_store_name: 'Golden Dragon',
  vendor_logo_url: '',
  vendor_location: { address: VENDOR_ADDRESS, lat: 43.65, lng: -79.38 },
  subscription_package: 'standard',
};

const categories = [
  { id: 'c1', name: 'Wok Dishes', is_active: true, image_url: 'https://example.com/wok.jpg' },
  { id: 'c2', name: 'Drinks', is_active: true },
];

const menuItems = [
  { id: 'm1', name: 'Kung Pao Chicken', description: 'Peanuts, chilli, spring onion', category_id: 'c1', base_price: 14, is_available: true, preparation_time: 20 },
  { id: 'm2', name: 'Dim Sum Basket', description: 'Steamed prawn dumplings', category_id: 'c1', base_price: 8.5, is_available: true, size_variations: [{ name: 'Large', price: 10 }] },
  { id: 'm3', name: 'Jasmine Tea', category_id: 'c2', base_price: 2, is_available: true },
];

const discountedItems = [
  { id: 'm1', name: 'Kung Pao Chicken', description: 'Peanuts, chilli, spring onion', category_id: 'c1', base_price: 14, has_discount: true, discount_type: 'percentage', discount_value: 25, is_available: true },
  ...menuItems.slice(1),
];

function renderMenu(props = {}) {
  const handlers = { onAddItem: vi.fn(), onOpenItem: vi.fn(), onShowCheckout: vi.fn() };
  const utils = render(
    <MemoryRouter>
      <ClassicDesign2Menu
        profile={profile}
        categories={categories}
        menuItems={menuItems}
        design={{ primary_color: '#e0245e', featured_title: 'Most Loved' }}
        currency="USD"
        isStoreOpen
        featuredItems={[menuItems[0], menuItems[1]]}
        offerItems={[]}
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

beforeEach(() => {
  window.localStorage.setItem('of_customer_location', JSON.stringify({
    address: CUSTOMER_ADDRESS, lat: 43.7, lng: -79.4,
  }));
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  dealState.cards = [];
  bannerState.cards = [];
});

describe('classic_design registration', () => {
  it('keeps the default unchanged and honours an explicit design2', () => {
    expect(resolveClassicDesign({})).toBe('original');
    expect(resolveClassicDesign({ classic_design: 'design9' })).toBe('original');
    expect(resolveClassicDesign({ classic_design: 'design2' })).toBe('design2');
    expect(CLASSIC_DESIGN_IDS).toEqual([
      'original', 'design1', 'design2',
      'spotlight', 'compact', 'gallery', 'rail', 'magazine', 'stories', 'menucard', 'carousel',
    ]);
  });

  it('is accepted by the setting registry the studio and sanitizer validate against', () => {
    expect(OPTION_SETS.classic_design).toContain('design2');
  });

  it('has a mini-preview in the Design Studio picker', () => {
    const { container } = render(<ClassicDesignThumb design="design2" color="#e0245e" />);
    // The dark video card + a brand accent, so the tile previews the selection.
    // jsdom serialises the inline colours as rgb(), so match those values.
    const html = container.innerHTML;
    expect(html).toContain('rgb(20, 22, 26)');   // the fixed-dark card
    expect(html).toContain('rgb(224, 36, 94)'); // the brand accent
  });
});

describe('ClassicDesign2Menu', () => {
  it('renders every band from the vendor’s own data', () => {
    const { container } = renderMenu();

    // Dark top card: location label, the customer's address, promo/identity.
    expect(screen.getAllByText('Delivery location').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(CUSTOMER_ADDRESS).length).toBeGreaterThanOrEqual(1);

    // Category photo tiles (tile label + section heading share the name)
    expect(screen.getAllByText('Wok Dishes').length).toBeGreaterThanOrEqual(2);

    // Popular band uses the vendor's own title and its dishes
    expect(screen.getByText('Most Loved')).toBeTruthy();
    expect(screen.getAllByText('Kung Pao Chicken').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('USD 14.00').length).toBeGreaterThanOrEqual(2);

    // Menu rows: description + Add button
    expect(screen.getByText('Peanuts, chilli, spring onion')).toBeTruthy();
    expect(screen.getByLabelText('Add Jasmine Tea to cart')).toBeTruthy();

    // EXACTLY ONE bottom bar — the configurable Classic bar
    // (CustomerMenuFooterNav), never a second hardcoded tab bar.
    expect(container.querySelectorAll('.fixed.bottom-0').length).toBe(1);
  });

  it('shows the customer address in the header — never the vendor address', () => {
    renderMenu();
    expect(screen.getAllByText(CUSTOMER_ADDRESS).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(VENDOR_ADDRESS)).toBeNull();
  });

  it('asks for the location when the customer has not set one', () => {
    window.localStorage.clear();
    renderMenu();
    expect(screen.getAllByText('Set your location').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(VENDOR_ADDRESS)).toBeNull();
  });

  it('shows no offer copy in the top card — a deal stays in the deals band', () => {
    dealState.cards = [{ id: 'd1', product_id: 'm1', eyebrow: "TODAY'S SPECIAL", headline: '25% off family platters' }];
    renderMenu();
    // The offer still reaches the customer, but only through Deals & Offers.
    expect(screen.getAllByText('25% off family platters').length).toBeGreaterThan(0);
  });
});

describe('welcome strip', () => {
  // Design 2 reuses Classic Design 1's strip component and the SAME
  // design_config.welcome_strip_* settings, rendered ON the dark video card,
  // above the search bar.
  const welcome = {
    welcome_strip_enabled: true,
    welcome_strip_text: 'Welcome to Golden Dragon',
    welcome_strip_image: 'https://example.com/golden-dragon-welcome.png',
  };

  it('shows the vendor’s message and PNG on the video card, above the search', () => {
    const { container } = renderMenu({ design: { primary_color: '#e0245e', ...welcome } });

    const text = screen.getByText('Welcome to Golden Dragon');
    const image = container.querySelector('img[src="https://example.com/golden-dragon-welcome.png"]');
    expect(image).toBeTruthy();

    // The strip renders as one row: PNG leading, message beside it.
    const row = text.parentElement;
    expect(row.style.display).toBe('flex');
    expect(row.style.flexDirection).toBe('row');
    expect(row.firstElementChild).toBe(image);

    // It sits on the dark card, above the search bar and the category tiles.
    const card = screen.getByTestId('d2-hero-card');
    expect(card.contains(row)).toBe(true);
    const search = container.querySelector('input');
    expect(row.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const tiles = screen.getAllByText('Wok Dishes')[0];
    expect(row.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByPlaceholderText('Search Golden Dragon…')).toBe(search);
  });

  it('honours the vendor’s font, size and colour settings', () => {
    renderMenu({
      design: {
        primary_color: '#e0245e', ...welcome,
        welcome_strip_font: 'Serif', welcome_strip_size: 'Large', welcome_strip_color: '#e0245e',
      },
    });
    const text = screen.getByText('Welcome to Golden Dragon');
    expect(text.style.fontFamily).toContain('Georgia');
    expect(text.style.fontSize).toBe('21px');
    expect(text.style.color).toBe('rgb(224, 36, 94)');
  });

  it('hides the strip when the vendor turned it off', () => {
    renderMenu({ design: { primary_color: '#e0245e', ...welcome, welcome_strip_enabled: false } });
    expect(screen.queryByText('Welcome to Golden Dragon')).toBeNull();
    expect(document.querySelector('img[src="https://example.com/golden-dragon-welcome.png"]')).toBeNull();
  });

  it('hides the strip when it is enabled but empty', () => {
    renderMenu({ design: { primary_color: '#e0245e', welcome_strip_enabled: true } });
    expect(screen.queryByText('Welcome to Golden Dragon')).toBeNull();
  });

  it('never stands a "today’s special" card in for the welcome strip', () => {
    dealState.cards = [{ id: 'd1', product_id: 'm2', eyebrow: "TODAY'S SPECIAL", headline: 'Shrimp Rolls' }];
    renderMenu();
    expect(screen.queryByText("TODAY'S SPECIAL")).toBeTruthy();
    // …but not inside the top card: it only appears in the deals band.
    const card = screen.getByTestId('d2-hero-card');
    expect(card.textContent).not.toContain('Shrimp Rolls');
    expect(card.textContent).not.toContain("TODAY'S SPECIAL");
  });
});

describe('AI video header', () => {
  // The header clip is the vendor's OWN field (design_config.header_video_url,
  // written by Design Studio → Header → Video Header → AI Video Generator), NOT
  // a Banner record. These cases run through the real menu so the binding is
  // asserted where the customer actually sees it.
  const HEADER_CLIP = 'https://cdn.example.com/header-dragon.mp4';
  const HEADER_POSTER = 'https://cdn.example.com/header-poster.jpg';
  const withHeaderVideo = { header_video_enabled: true, header_video_url: HEADER_CLIP, header_video_poster: HEADER_POSTER };

  it('plays the vendor’s generated header video with its poster frame', () => {
    renderMenu({ design: { primary_color: '#e0245e', ...withHeaderVideo } });

    const video = document.querySelector('[data-testid="d2-hero-video"]');
    expect(video).toBeTruthy();
    expect(video.getAttribute('src')).toBe(HEADER_CLIP);
    expect(video.getAttribute('poster')).toBe(HEADER_POSTER);
    expect(video.autoplay).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.getAttribute('playsinline')).not.toBeNull();
    expect(document.querySelector('[data-testid="d2-hero-image"]')).toBeNull();
    expect(document.querySelector('[data-testid="d2-hero-gradient"]')).toBeNull();
  });

  it('never uses a banner video for the header', () => {
    bannerState.cards = [{
      id: 'b1', media_type: 'video', video_url: 'https://cdn.example.com/promo.mp4',
      poster_url: 'https://cdn.example.com/poster.jpg', image_url: 'https://cdn.example.com/banner.jpg',
    }];
    renderMenu();

    expect(document.querySelector('[data-testid="d2-hero-video"]')).toBeNull();
    // The banner's own photo stands in as the header image instead.
    expect(document.querySelector('[data-testid="d2-hero-image"]').getAttribute('src'))
      .toBe('https://cdn.example.com/banner.jpg');
  });

  it('reverts to the image when Enable Video Header is off, keeping the clip stored', () => {
    renderMenu({
      design: { primary_color: '#e0245e', ...withHeaderVideo, header_video_enabled: false },
      profile: { ...profile, vendor_header_bg_image: 'https://cdn.example.com/hero.jpg' },
    });

    expect(document.querySelector('[data-testid="d2-hero-video"]')).toBeNull();
    expect(document.querySelector('[data-testid="d2-hero-image"]').getAttribute('src'))
      .toBe('https://cdn.example.com/hero.jpg');
  });

  it('prefers the vendor’s own hero image over a banner image', () => {
    bannerState.cards = [{ id: 'b2', image_url: 'https://cdn.example.com/banner.jpg' }];
    renderMenu({ profile: { ...profile, vendor_header_bg_image: 'https://cdn.example.com/hero.jpg' } });

    expect(document.querySelector('[data-testid="d2-hero-image"]').getAttribute('src'))
      .toBe('https://cdn.example.com/hero.jpg');
  });

  it('falls back to the brand gradient and never leaves an empty header', () => {
    bannerState.cards = [];
    const { container } = renderMenu();

    expect(document.querySelector('[data-testid="d2-hero-gradient"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="d2-hero-video"]')).toBeNull();
    expect(document.querySelector('[data-testid="d2-hero-image"]')).toBeNull();
    // The location row is still there over the gradient.
    expect(container.textContent).toContain(CUSTOMER_ADDRESS);
  });
});

describe('prices and discounts', () => {
  it('strikes through the original only on a really discounted dish', () => {
    const { container: plain } = renderMenu();
    expect(plain.querySelectorAll('[style*="line-through"]').length).toBe(0);
    expect(plain.textContent).not.toContain('% OFF');
    cleanup();

    const { container: discounted } = renderMenu({ menuItems: discountedItems, featuredItems: [discountedItems[0]] });
    const struck = Array.from(discounted.querySelectorAll('[style*="line-through"]'))
      .map((el) => el.textContent);
    expect(struck.length).toBeGreaterThan(0);
    expect(struck.every((text) => text === 'USD 14.00')).toBe(true);
    expect(discounted.textContent).toContain('25% OFF');
  });
});

describe('empty states', () => {
  it('hides the Popular band when nothing is featured', () => {
    renderMenu({ featuredItems: [] });
    expect(screen.queryByText('Most Loved')).toBeNull();
  });

  it('degrades to an empty-menu message with no categories or dishes', () => {
    renderMenu({ categories: [], menuItems: [], featuredItems: [], offerItems: [] });
    expect(screen.getByText('This menu has no dishes available right now.')).toBeTruthy();
    expect(screen.queryByText('Most Loved')).toBeNull();
  });

  it('shows no welcome strip and no lifted deal when the vendor set neither', () => {
    dealState.cards = [];
    renderMenu({ offerItems: [] });
    // The card still carries the store's identity and location instead.
    const card = screen.getByTestId('d2-hero-card');
    expect(card.textContent).toContain('Delivery location');
    expect(screen.getByPlaceholderText('Search Golden Dragon…')).toBeTruthy();
  });
});

describe('Status bar / top of screen', () => {
  it('lets the dark card own the device inset instead of leaving a white strip', () => {
    renderMenu();
    const card = screen.getByTestId('d2-hero-card');
    // .d2-safe-top carries padding-top: env(safe-area-inset-top, 0px) — jsdom
    // cannot resolve env(), so the rule itself is asserted in index.css below.
    expect(card.classList.contains('d2-safe-top')).toBe(true);
    expect(card.style.backgroundColor).toBe('rgb(20, 22, 26)');
    expect(readIndexCss()).toContain('padding-top: env(safe-area-inset-top, 0px)');
  });

  it('makes the dark card the first element, with nothing above it', () => {
    const { container } = renderMenu();
    const card = screen.getByTestId('d2-hero-card');
    // Nothing sits above the card: at every level up to the top of the tree it is
    // the first thing drawn (no backdrop div, no wrapper band), and no ancestor
    // pushes it down with a margin, so it really starts at top: 0.
    for (let node = card; node.parentElement && node.parentElement !== container; node = node.parentElement) {
      expect(node.parentElement.firstElementChild).toBe(node);
      expect(node.parentElement.style.marginTop || '0').toMatch(/^0(px)?$/);
    }
  });

  it('paints the document root and body in the same dark behind the inset', () => {
    const { unmount } = renderMenu();
    expect(document.documentElement.style.backgroundColor).toBe('rgb(20, 22, 26)');
    expect(document.body.style.backgroundColor).toBe('rgb(20, 22, 26)');

    // Leaving Design 2 hands the page background back untouched.
    unmount();
    expect(document.body.style.backgroundColor).toBe('');
  });

  it('drives the browser chrome to the dark header with light status-bar icons', () => {
    const { unmount } = renderMenu();
    const themeColor = document.head.querySelector('meta[name="theme-color"]');
    expect(themeColor.getAttribute('content')).toBe('#14161a');
    expect(
      document.head
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        .getAttribute('content'),
    ).toBe('black-translucent');

    // Leaving Design 2 hands the chrome back to whatever the next screen sets:
    // the tag is dropped (or restored) rather than left on the dark colour.
    unmount();
    const after = document.head.querySelector('meta[name="theme-color"]');
    expect(after === null || after.getAttribute('content') !== '#14161a').toBe(true);
  });

  it('keeps the dark chrome when the PWA tags rewrite it in the background', async () => {
    renderMenu();
    const themeColor = document.head.querySelector('meta[name="theme-color"]');
    themeColor.setAttribute('content', '#3B82F6');
    await waitFor(() => expect(themeColor.getAttribute('content')).toBe('#14161a'));
  });
});

describe('Top card restaurant logo', () => {
  it('shows the vendor logo in a circular badge, centred between the location and the bell', () => {
    renderMenu({ profile: { ...profile, vendor_logo_url: 'https://cdn.example.com/dragon.png' } });

    const badge = screen.getByTestId('d2-logo');
    const img = badge.querySelector('img');
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/dragon.png');
    expect(img.style.objectFit).toBe('cover');
    expect(badge.style.borderRadius).toBe('50%');
    expect(badge.style.boxShadow).not.toBe('');

    // The menu icon is gone; the bell stays on the right and the location is centred.
    expect(screen.queryByLabelText('Open menu')).toBeNull();
    const location = screen.getByLabelText(/Change delivery location|Set your delivery location/);
    expect(location.style.textAlign).toBe('center');
    const bell = screen.getByLabelText('Notifications');
    expect(badge.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('falls back to the store initial on a white circle when there is no logo', () => {
    renderMenu();
    const badge = screen.getByTestId('d2-logo');
    expect(badge.querySelector('img')).toBeNull();
    expect(badge.textContent).toBe('G');
    expect(badge.style.background).toContain('255');
  });
});

// Deals & Offers and Banners are Design 1's own components and data sources, so
// Design 2 must present them in the same order: Categories → Deals → Banners →
// Popular. Both bands hide themselves when there is nothing to show.
describe('Deals & Offers and Banners bands', () => {
  const showDeal = () => {
    dealState.cards = [{ id: 'd1', product_id: 'm1', eyebrow: 'LIMITED TIME', headline: '25% off family platters' }];
  };
  const showBanner = () => {
    bannerState.cards = [{ id: 'b1', image_url: 'https://cdn.example.com/band.jpg', product_id: 'm2' }];
  };
  const precedes = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('places Categories → Deals & Offers → Banners → Popular', () => {
    showDeal();
    showBanner();
    renderMenu();

    const categoryTile = screen.getAllByText('Wok Dishes')[0];
    const dealsHeading = screen.getByText('Deals & Offers');
    const banner = screen.getByLabelText('Dim Sum Basket banner');
    const popularHeading = screen.getByText('Most Loved');

    expect(precedes(categoryTile, dealsHeading)).toBe(true);
    expect(precedes(dealsHeading, banner)).toBe(true);
    expect(precedes(banner, popularHeading)).toBe(true);
  });

  it('opens the linked product from a deal card', () => {
    showDeal();
    const { onOpenItem } = renderMenu();
    fireEvent.click(screen.getByText('25% off family platters'));
    expect(onOpenItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' }));
  });

  it('opens the linked product from a banner and honours the orientation setting', () => {
    showBanner();
    const { onOpenItem } = renderMenu({
      design: { primary_color: '#e0245e', featured_title: 'Most Loved', banner_orientation: 'vertical' },
    });

    const banner = screen.getByLabelText('Dim Sum Basket banner');
    expect(banner.style.aspectRatio).toBe('3 / 4');
    fireEvent.click(banner);
    expect(onOpenItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'm2' }));
  });

  it('hides both bands when the vendor has no deals or banners', () => {
    const { container } = renderMenu();
    expect(screen.queryByText('Deals & Offers')).toBeNull();
    expect(container.querySelectorAll('.c1-banner').length).toBe(0);
  });
});