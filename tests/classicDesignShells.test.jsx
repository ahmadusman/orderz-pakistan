// @vitest-environment jsdom
//
// The eight shell-based Classic designs. Each one renders through its REAL
// shell (ClassicDesignShell), so this suite proves the shared chrome is there
// for every design — app bar + "Delivery from" pill, Delivery/Pickup/Advance,
// the search field, the bottom tab bar — and that the design's own body lays
// out the vendor's categories and dishes.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: {
      DeliveryZone: { filter: vi.fn(async () => ({ items: [] })) },
      TableReservation: { create: vi.fn(async () => ({})) },
    },
    functions: { invoke: vi.fn(async () => ({ data: {} })) },
  },
}));

import ClassicSpotlightMenu from '@/components/classic/ClassicDesignSpotlightMenu';
import ClassicCompactMenu from '@/components/classic/ClassicDesignCompactMenu';
import ClassicGalleryMenu from '@/components/classic/ClassicDesignGalleryMenu';
import ClassicRailMenu from '@/components/classic/ClassicDesignRailMenu';
import ClassicMagazineMenu from '@/components/classic/ClassicDesignMagazineMenu';
import ClassicStoriesMenu from '@/components/classic/ClassicDesignStoriesMenu';
import ClassicMenuCardMenu from '@/components/classic/ClassicDesignMenuCardMenu';
import ClassicCarouselMenu from '@/components/classic/ClassicDesignCarouselMenu';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const Providers = ({ children }) => (
  <MemoryRouter><QueryClientProvider client={queryClient}>{children}</QueryClientProvider></MemoryRouter>
);

const profile = {
  vendor_id: 'v1',
  vendor_store_name: 'Burger Point',
  vendor_logo_url: '',
  vendor_location: { address: '12 Main St, Toronto' },
  vendor_order_types: ['pickup', 'delivery'],
  scheduled_orders_enabled: true,
  subscription_package: 'standard',
};

const categories = [
  { id: 'c1', name: 'Burgers', is_active: true },
  { id: 'c2', name: 'Drinks', is_active: true },
];

const menuItems = [
  { id: 'm1', name: 'Classic Burger', category_id: 'c1', base_price: 9.5, description: 'Beef, cheese' },
  { id: 'm2', name: 'Veggie Burger', category_id: 'c1', base_price: 8, description: 'Chickpea patty' },
  { id: 'm3', name: 'Cola', category_id: 'c2', base_price: 2.5 },
];

const DESIGNS = {
  spotlight: ClassicSpotlightMenu,
  compact: ClassicCompactMenu,
  gallery: ClassicGalleryMenu,
  rail: ClassicRailMenu,
  magazine: ClassicMagazineMenu,
  stories: ClassicStoriesMenu,
  menucard: ClassicMenuCardMenu,
  carousel: ClassicCarouselMenu,
};

function renderDesign(Component, overrides = {}) {
  return render(
    <Providers>
      <Component
        profile={profile}
        categories={categories}
        menuItems={menuItems}
        design={{ primary_color: '#2E6BE6', ...(overrides.design || {}) }}
        currency="CAD"
        isStoreOpen
        featuredItems={[menuItems[0]]}
        offerItems={[]}
        cart={[{ id: 'm1', name: 'Classic Burger', quantity: 2, price: 9.5 }]}
        customerAddress=""
        vendorId="v1"
        orderForm={{ delivery_type: 'delivery', is_scheduled: false }}
        setOrderForm={() => {}}
        onAddItem={() => {}}
        onOpenItem={() => {}}
        onShowCheckout={() => {}}
      />
    </Providers>,
  );
}

describe('shell-based Classic designs', () => {
  Object.entries(DESIGNS).forEach(([id, Component]) => {
    it(`"${id}" renders the shared shell and the vendor's menu`, () => {
      renderDesign(Component);

      // Shared chrome — identical on all eight designs.
      expect(screen.getByText('Delivery from')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Delivery' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Pickup' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Advance' })).toBeTruthy();
      expect(screen.getByLabelText('Search Burger Point menu')).toBeTruthy();

      // Bottom tab bar (existing Classic nav).
      expect(screen.getByText('Menu')).toBeTruthy();

      // The vendor's own content reaches the screen.
      expect(screen.getAllByText('Burgers').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Classic Burger').length).toBeGreaterThan(0);

      cleanup();
    });
  });

  it('places the vendor showcase banners between category sections', () => {
    const { container } = renderDesign(ClassicSpotlightMenu, {
      design: { showcase_banners: [{ image_url: 'https://cdn.example/banner.jpg', link: '' }] },
    });
    expect(container.querySelector('img[src="https://cdn.example/banner.jpg"]')).toBeTruthy();
    cleanup();
  });

  it('shows the cart count from the shared cart', () => {
    renderDesign(ClassicGalleryMenu);
    // The app bar cart and the bottom-nav cart both read the same count.
    expect(screen.getAllByLabelText('Cart, 2 items').length).toBeGreaterThan(0);
    cleanup();
  });

  it('banners come from design.menu_banners, falling back to showcase_banners', () => {
    const { container } = renderDesign(ClassicGalleryMenu, {
      design: {
        menu_banners: [{ image_url: 'https://cdn.example/menu-banner.jpg', link: '' }],
        showcase_banners: [{ image_url: 'https://cdn.example/showcase-banner.jpg', link: '' }],
      },
    });
    expect(container.querySelector('img[src="https://cdn.example/menu-banner.jpg"]')).toBeTruthy();
    expect(container.querySelector('img[src="https://cdn.example/showcase-banner.jpg"]')).toBeNull();
    cleanup();
  });

  it('magazine leads with a Featured ribbon over the first dish', () => {
    renderDesign(ClassicMagazineMenu);
    expect(screen.getByText('Featured')).toBeTruthy();
    cleanup();
  });

  it('stories renders one jump bubble per category', () => {
    renderDesign(ClassicStoriesMenu);
    expect(screen.getByLabelText('Jump to Burgers')).toBeTruthy();
    expect(screen.getByLabelText('Jump to Drinks')).toBeTruthy();
    cleanup();
  });

  it('menucard uses outline Add buttons instead of the round add', () => {
    const { container } = renderDesign(ClassicMenuCardMenu);
    expect(container.textContent).toContain('Cola');
    expect(screen.getAllByLabelText(/^Add .* to cart$/).length).toBeGreaterThan(0);
    cleanup();
  });

  it('carousel shows a dish count on each category header', () => {
    renderDesign(ClassicCarouselMenu);
    expect(screen.getByText('2 items')).toBeTruthy();
    expect(screen.getByText('1 item')).toBeTruthy();
    cleanup();
  });

  it('rail shows just the selected category and switches on tap', () => {
    renderDesign(ClassicRailMenu);
    expect(screen.getByText('Classic Burger')).toBeTruthy();
    expect(screen.queryByText('Cola')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Drinks/ }));

    expect(screen.getByText('Cola')).toBeTruthy();
    expect(screen.queryByText('Classic Burger')).toBeNull();
    cleanup();
  });
});