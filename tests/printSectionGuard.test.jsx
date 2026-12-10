// @vitest-environment jsdom
//
// PrintSection guard — a failed-payment order must not print.
// The PrintSection inside OrderActionsDialog is the single call site shared by
// the Order Actions dialog AND the Order Detail panel toolbar, so a test
// through it covers both surfaces.
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PrintSection } from '@/components/orders/OrderActionsDialog';

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal()),
  useQuery: (opts) => (
    opts?.queryKey?.[0] === 'order-print-printers'
      ? { data: [{ id: 'p1', name: 'Counter', roles: ['kitchen', 'receipt', 'rider'] }] }
      : { data: undefined }
  ),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/api/base44Client', () => ({ base44: { entities: {}, functions: { invoke: vi.fn() } } }));

const vendor = { id: 'v1', vendor_store_name: 'Test' };

// No vitest globals: auto-cleanup doesn't fire, so reset the DOM explicitly.
afterEach(() => cleanup());

const renderSection = (order) => {
  const client = new QueryClient();
  return render(React.createElement(QueryClientProvider, { client },
    React.createElement(PrintSection, { order, vendor })));
};

const failedOrder = { id: 'o1', order_number: '101', status: 'pending', payment_status: 'failed', total_amount: 500 };
const okOrder = { id: 'o2', order_number: '102', status: 'pending', payment_status: 'paid', total_amount: 500 };

describe('PrintSection payment gate', () => {
  it('hides every print button on a failed order and explains why', () => {
    renderSection(failedOrder);
    expect(screen.queryByText(/Print all/i)).toBeNull();
    expect(screen.queryByText(/Customer receipt/i)).toBeNull();
    expect(screen.queryByText(/Kitchen ticket/i)).toBeNull();
    expect(screen.queryByText(/Rider slip/i)).toBeNull();
    expect(screen.getByText(/payment failed/i)).toBeTruthy();
  });

  it('keeps printing available once the order is acknowledged (pending)', () => {
    const acked = { ...failedOrder, payment_status: 'pending' };
    renderSection(acked);
    expect(screen.getByText(/Kitchen ticket/i)).toBeTruthy();
  });

  it('keeps printing available on a paid order', () => {
    renderSection(okOrder);
    expect(screen.getByText(/Kitchen ticket/i)).toBeTruthy();
  });
});