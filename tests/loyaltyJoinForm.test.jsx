// @vitest-environment jsdom
// The card page must ASK for a phone when a signed-in customer has none on file
// — otherwise they land on a blank page with no way to join.
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: {
      me: async () => ({ id: 'u_new', role: 'user', full_name: 'Sam', email: 'sam@example.com' }),
      redirectToLogin: () => {},
    },
    entities: {},
    functions: {
      invoke: async () => ({
        data: {
          authenticated: true,
          requires_login: false,
          wallet_claimed_by_other: false,
          vendor: { vendor_store_name: 'Test Kitchen', vendor_currency: 'CAD' },
          program: {
            id: 'lp1', program_name: 'Rewards', points_per_currency: 1,
            welcome_bonus_points: 100, referral_bonus_points: 0,
            birthday_bonus_points: 0, tier_system_enabled: false,
          },
          rewards: [],
          customer: null,
          transactions: [],
          available_points: 0,
        },
      }),
    },
  },
}));

import CustomerLoyalty from '@/pages/CustomerLoyalty';

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/CustomerLoyalty?vendor=v_test']}>
        <CustomerLoyalty />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

afterEach(cleanup);

describe('CustomerLoyalty — a signed-in customer with no phone', () => {
  it('asks for a phone number to join instead of showing a blank card', async () => {
    renderPage();

    expect(await screen.findByText(/add your phone to join the rewards program/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/phone number/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /join/i })).toBeTruthy();
  });
});