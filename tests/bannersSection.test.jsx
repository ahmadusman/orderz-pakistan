// @vitest-environment jsdom
//
// Design Studio → Banners. The vendor's banner band is driven by these records,
// so the editor is tested through its real render path: the image is required,
// the linked product is optional and saved, and an image-less row is skipped
// rather than blocking the rest.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  db.rows = [];
});

const db = vi.hoisted(() => ({ rows: [] }));
vi.mock('@/api/base44Client', () => ({
  base44: {
    entities: {
      Banner: {
        filter: vi.fn(async () => db.rows.map((r) => ({ ...r }))),
        create: vi.fn(async (d) => ({ id: 'new-1', ...d })),
        update: vi.fn(async (id, d) => ({ id, ...d })),
        delete: vi.fn(async () => ({ success: true })),
      },
    },
    integrations: { Core: { UploadFile: vi.fn(async () => ({ file_url: 'https://img/banner.jpg' })) } },
  },
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock('@/lib/dialogs', () => ({ toast }));

import BannersSection from '@/components/design/sections/BannersSection';
import { base44 } from '@/api/base44Client';

const products = [
  { id: 'p1', name: 'Pepperoni Pizza', image_url: 'https://img/pepperoni.jpg' },
  { id: 'p2', name: 'Garlic Bread', image_url: 'https://img/bread.jpg' },
];

const renderSection = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BannersSection vendorId="v1" menuItems={products} orientation="horizontal" />
  </QueryClientProvider>,
);

describe('BannersSection', () => {
  it('saves a banner with its image, order and active flag', async () => {
    db.rows = [{ id: 'b1', vendor_id: 'v1', image_url: 'https://img/b1.jpg', product_id: '', is_active: true, sort_order: 0 }];
    const { container } = renderSection();
    await screen.findByText('Banners');
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('https://img/b1.jpg'));

    fireEvent.click(screen.getByRole('button', { name: /save banners/i }));

    await waitFor(() => expect(base44.entities.Banner.update).toHaveBeenCalledTimes(1));
    expect(base44.entities.Banner.update.mock.calls[0][1]).toMatchObject({
      image_url: 'https://img/b1.jpg',
      is_active: true,
      sort_order: 0,
    });
    expect(base44.entities.Banner.create).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Banners saved');
  });

  it('says a new row still needs its image instead of saving a blank banner', async () => {
    renderSection();
    await screen.findByText(/no banners yet/i);
    fireEvent.click(screen.getByRole('button', { name: /add banner/i }));
    fireEvent.click(screen.getByRole('button', { name: /save banners/i }));

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/upload a banner image/i));
    expect(base44.entities.Banner.create).not.toHaveBeenCalled();
  });

  it('saves the finished banners and flags the row that has no image yet', async () => {
    db.rows = [{ id: 'b1', vendor_id: 'v1', image_url: 'https://img/b1.jpg', product_id: 'p1', is_active: true, sort_order: 0 }];
    const { container } = renderSection();
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('https://img/b1.jpg'));

    fireEvent.click(screen.getByRole('button', { name: /add banner/i }));
    fireEvent.click(screen.getByRole('button', { name: /save banners/i }));

    await waitFor(() => expect(base44.entities.Banner.update).toHaveBeenCalledTimes(1));
    expect(base44.entities.Banner.update.mock.calls[0][1]).toMatchObject({ product_id: 'p1' });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/without an image/i)));
  });

  it('offers the vendor menu as the banner link targets', async () => {
    db.rows = [{ id: 'b1', vendor_id: 'v1', image_url: 'https://img/b1.jpg', product_id: 'p2', is_active: true, sort_order: 0 }];
    renderSection();
    // The row names the product the banner opens, so the vendor can see the link.
    await waitFor(() => expect(screen.getByText(/tapping this banner opens garlic bread/i)).toBeTruthy());
    const row = screen.getByText(/tapping this banner opens garlic bread/i).closest('div.rounded-lg');
    expect(within(row).getByText(/opens \(optional\)/i)).toBeTruthy();
  });
});