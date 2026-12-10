// @vitest-environment jsdom
//
// Admin Design Templates — the template editor renders its live preview on
// every width (mobile / tablet / desktop) through the REAL customer-menu
// components. The preview used to blank the whole editor with
// "Cannot read properties of undefined (reading 'toFixed')" because the sample
// menu items carried `price` while every menu card reads `base_price`. This
// runs through the actual call site (TemplatePreview → LiveMenuPreview →
// CustomerMenu / WebMenu) so that mismatch can never come back unnoticed.
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: vi.fn(async () => null) },
    entities: {},
    functions: { invoke: vi.fn(async () => ({ data: {} })) },
  },
}));

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

import TemplatePreview from '@/components/admin/templates/TemplatePreview';
import LiveMenuPreview from '@/components/design/LiveMenuPreview';
import { SAMPLE_CATEGORIES, SAMPLE_ITEMS, SAMPLE_VENDOR } from '@/components/admin/templates/sampleMenu';

const wrap = (node) => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>{node}</MemoryRouter>
  </QueryClientProvider>
);

describe('admin template preview', () => {
  it('renders the editor preview for a brand-new template', () => {
    render(wrap(<TemplatePreview config={{}} />));
    expect(true).toBe(true);
  });

  it.each(['mobile', 'tablet', 'desktop'])('renders the %s preview against the sample menu', (device) => {
    render(wrap(
      <LiveMenuPreview
        device={device}
        config={{}}
        user={SAMPLE_VENDOR}
        categories={SAMPLE_CATEGORIES}
        menuItems={SAMPLE_ITEMS}
        banners={[]}
        currency="CAD"
      />
    ));
    expect(true).toBe(true);
  });

  it('sample items carry the priced field the menu cards read', () => {
    for (const item of SAMPLE_ITEMS) {
      expect(typeof item.base_price).toBe('number');
    }
  });
});