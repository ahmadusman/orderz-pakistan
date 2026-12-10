// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PrintSection } from '@/components/orders/OrderActionsDialog';
import { workState } from '@/lib/paymentBadge';

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal()),
  useQuery: () => ({ data: [] }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/api/base44Client', () => ({ base44: { entities: {}, functions: { invoke: vi.fn() } } }));

describe('debug', () => {
  it('dumps', () => {
    const order = { id: 'o2', order_number: '102', status: 'pending', payment_status: 'paid', total_amount: 500 };
    console.log('workState:', JSON.stringify(workState(order)));
    const client = new QueryClient();
    const { container } = render(React.createElement(QueryClientProvider, { client }, React.createElement(PrintSection, { order, vendor: { id: 'v1' } })));
    console.log('DOM:', container.innerHTML.slice(0, 500));
    expect(true).toBe(true);
  });
});