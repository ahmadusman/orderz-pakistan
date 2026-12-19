// @vitest-environment jsdom
//
// Design Studio → Deals. A deal now FEATURES a product, so the editor is tested
// through its real render path (what reaches the server): the featured product
// must be saved with the copy, a row still missing a product is skipped instead
// of blocking, and the card's photo defaults to the product's own photo.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  db.rows = [];
  db.menuItems = [];
  db.categories = [];
});

const db = vi.hoisted(() => ({ rows: [], menuItems: [], categories: [] }));
vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: {
      VendorDeal: {
        filter: vi.fn(async () => db.rows.map((r) => ({ ...r }))),
        create: vi.fn(async (d) => ({ id: `new-${d.product_id}`, ...d })),
        update: vi.fn(async (id, d) => ({ id, ...d })),
        delete: vi.fn(async () => ({ success: true })),
      },
      MenuItem: {
        filter: vi.fn(async (_q, _sort, limit = 500, skip = 0) => db.menuItems.slice(skip, skip + limit)),
      },
      Category: {
        filter: vi.fn(async (_q, _sort, limit = 500, skip = 0) => db.categories.slice(skip, skip + limit)),
      },
    },
    integrations: { Core: { UploadFile: vi.fn(async () => ({ file_url: 'https://img/x.jpg' })) } },
  },
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/dialogs', () => ({ toast }));

import DealsSection from '@/components/design/sections/DealsSection';
import { base44 } from '@/api/base44Client';

const products = [
  { id: 'p1', name: 'Pepperoni Pizza', image_url: 'https://img/pepperoni.jpg' },
  { id: 'p2', name: 'Garlic Bread', image_url: 'https://img/bread.jpg' },
];

const renderSection = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <DealsSection vendorId="v1" menuItems={products} />
  </QueryClientProvider>,
);

describe('DealsSection', () => {
  it('saves the featured product with the copy the vendor typed', async () => {
    db.rows = [{ id: 'd1', vendor_id: 'v1', product_id: 'p1', eyebrow: '2 FOR 1', headline: 'Any 2 pizzas', is_active: true, sort_order: 0 }];
    renderSection();
    await screen.findByDisplayValue('Any 2 pizzas');
    fireEvent.click(screen.getByRole('button', { name: /save deals/i }));

    await waitFor(() => expect(base44.entities.VendorDeal.update).toHaveBeenCalledTimes(1));
    expect(base44.entities.VendorDeal.update.mock.calls[0][0]).toBe('d1');
    expect(base44.entities.VendorDeal.update.mock.calls[0][1]).toMatchObject({
      product_id: 'p1',
      eyebrow: '2 FOR 1',
      headline: 'Any 2 pizzas',
      sort_order: 0,
    });
    expect(base44.entities.VendorDeal.create).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('uses the product’s own photo when the deal has no override', async () => {
    db.rows = [{ id: 'd1', vendor_id: 'v1', product_id: 'p1', headline: 'Any 2 pizzas', image_url: '', is_active: true }];
    const { container } = renderSection();
    await screen.findByDisplayValue('Any 2 pizzas');
    expect(container.querySelector('img').getAttribute('src')).toBe('https://img/pepperoni.jpg');
  });

  it('saves the finished deals and says which row is still missing a product', async () => {
    db.rows = [{ id: 'd1', vendor_id: 'v1', product_id: 'p1', headline: 'Any 2 pizzas', is_active: true, sort_order: 0 }];
    renderSection();
    await screen.findByDisplayValue('Any 2 pizzas');
    // A row with no product alongside a complete deal: the complete one saves.
    fireEvent.click(screen.getByRole('button', { name: /add deal/i }));
    fireEvent.click(screen.getByRole('button', { name: /save deals/i }));

    await waitFor(() => expect(base44.entities.VendorDeal.update).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/without a product/i)));
  });

  it('offers every product the vendor has, grouped under its category', async () => {
    // 30 dishes across 2 categories: a 20-row page would hide the last ten.
    db.categories = [
      { id: 'c1', name: 'Starters', sort_order: 0 },
      { id: 'c2', name: 'Pizzas', sort_order: 1 },
    ];
    db.menuItems = [
      ...Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, name: `Starter ${i}`, category_id: 'c1' })),
      ...Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, name: `Pizza ${i}`, category_id: 'c2' })),
      { id: 'loose', name: 'Mystery Special', category_id: '' },
    ];
    renderSection();
    await screen.findByText(/no deals yet/i);
    fireEvent.click(screen.getByRole('button', { name: /add deal/i }));
    fireEvent.click(await screen.findByRole('button', { name: /pick a product/i }));

    expect(await screen.findByText('Pizza 14')).toBeTruthy();
    expect(screen.getByText('Starter 14')).toBeTruthy();
    expect(screen.getByText('Mystery Special')).toBeTruthy();
    expect(screen.getByText('Starters')).toBeTruthy();
    expect(screen.getByText('Pizzas')).toBeTruthy();
    expect(screen.getByText('Uncategorised')).toBeTruthy();
  });

  it('narrows the list with the search box', async () => {
    db.categories = [{ id: 'c1', name: 'Starters', sort_order: 0 }];
    db.menuItems = [
      { id: 's1', name: 'Spring Rolls', category_id: 'c1' },
      { id: 's2', name: 'Chicken Wings', category_id: 'c1' },
    ];
    renderSection();
    await screen.findByText(/no deals yet/i);
    fireEvent.click(screen.getByRole('button', { name: /add deal/i }));
    fireEvent.click(await screen.findByRole('button', { name: /pick a product/i }));
    fireEvent.change(await screen.findByPlaceholderText(/search all products/i), { target: { value: 'wing' } });

    expect(screen.getByText('Chicken Wings')).toBeTruthy();
    expect(screen.queryByText('Spring Rolls')).toBeNull();
  });

  it('refuses to save when no deal features a product at all', async () => {
    renderSection();
    await screen.findByText(/no deals yet/i);
    fireEvent.click(screen.getByRole('button', { name: /add deal/i }));
    fireEvent.click(screen.getByRole('button', { name: /save deals/i }));

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/pick a product/i));
    expect(base44.entities.VendorDeal.create).not.toHaveBeenCalled();
  });
});