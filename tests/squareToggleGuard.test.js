// @vitest-environment jsdom
//
// Square payment-method toggle guard, tested through its real call sites:
//   1. Store Settings → PaymentMethodsSection renders (the toggle the vendor
//      actually presses) — it must refuse to switch ON without an active
//      Square connection, and show the live connection status.
//   2. Dashboard alerts → evaluateDashboardAlerts (the server-side source of
//      truth used by getDashboardSummary) — an enabled Square with a dead
//      connection must surface on the dashboard, not be discovered by a
//      customer who cannot pay.

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PaymentMethodsSection from '@/components/settings/PaymentMethodsSection';
import { squareConnectionStatus } from '@/lib/squareConnectionStatus';
import { evaluateDashboardAlerts, squareConnectionState } from '../base44/shared/dashboardAlerts.ts';

afterEach(cleanup);

const methods = (over = {}) => ({
  cash_on_delivery: { enabled: false, instructions: '' },
  card_on_delivery: { enabled: false, instructions: '' },
  bank_transfer: { enabled: false, bank_name: '', account_title: '', account_number: '', iban: '', email_or_phone: '', instructions: '' },
  paypal: { enabled: false, mode: null, client_id: '', client_secret: '', instructions: '' },
  stripe: { enabled: false, publishable_key: '', secret_key: '', instructions: '' },
  square: { enabled: false, instructions: '' },
  ...over,
});

const renderSection = (square, squareStatus) =>
  render(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(PaymentMethodsSection, {
        formData: { vendor_payment_methods: methods({ square }) },
        updatePaymentMethod: vi.fn(),
        gatewayAvailable: () => true,
        gatewayImplemented: () => false,
        credMask: {},
        squareConn: { loading: false, status: squareStatus },
      })
    )
  );

const squareSwitch = () => {
  const heading = screen.getByText('Square');
  const block = heading.closest('div.border');
  return within(block).getByRole('switch');
};

describe('square toggle guard (Store Settings call site)', () => {
  it('shows the live status "Not connected" and locks the toggle OFF when there is no connection', () => {
    const status = squareConnectionStatus(null, null);
    renderSection(methods().square, status);
    expect(screen.getByText('Not connected')).toBeTruthy();
    expect(screen.getByText(/Connect your Square account first/)).toBeTruthy();
    expect(squareSwitch().hasAttribute('disabled')).toBe(true);
  });

  it('enables the toggle and shows "Connected — Sandbox" for an active sandbox connection', () => {
    const status = squareConnectionStatus(
      { status: 'connected', location_id: 'LOC_1', sandbox_mode: true },
      'sandbox'
    );
    renderSection(methods().square, status);
    expect(screen.getByText('Connected — Sandbox')).toBeTruthy();
    expect(squareSwitch().hasAttribute('disabled')).toBe(false);
  });

  it('shows "Connected — Live" for a production connection', () => {
    const status = squareConnectionStatus(
      { status: 'connected', location_id: 'LOC_1', sandbox_mode: false },
      'production'
    );
    renderSection(methods().square, status);
    expect(screen.getByText('Connected — Live')).toBeTruthy();
  });

  it('locks the toggle when connected but no Square location is selected', () => {
    const status = squareConnectionStatus({ status: 'connected', location_id: null, sandbox_mode: false }, 'production');
    renderSection(methods().square, status);
    expect(screen.getByText(/Choose a Square location/)).toBeTruthy();
    expect(squareSwitch().hasAttribute('disabled')).toBe(true);
  });

  it('still allows turning Square OFF when it was enabled without a connection', () => {
    const status = squareConnectionStatus(null, null);
    renderSection({ enabled: true, instructions: '' }, status);
    expect(squareSwitch().hasAttribute('disabled')).toBe(false);
  });
});

describe('dashboard alert for a dead Square connection (server call site)', () => {
  const NOW = new Date('2026-10-05T12:00:00Z').getTime();

  function base(over = {}) {
    return {
      now: NOW,
      user: { subscription_package: 'starter', vendor_timezone: 'UTC', day_end_settings: {}, vendor_currency: 'CAD' },
      orders: [], menuItems: [], inventory: [], cash: null, failedRefunds: [], openIssues: [],
      categories: [], schedules: [], vendorProfile: null, printers: [], failedJobs: [],
      posOverrides: [], printSettings: null, reviews: [],
      ...over,
    };
  }

  const alertFor = (state) => evaluateDashboardAlerts(base({ square: { enabled: true, state } })).find((a) => a.id === 'square_connection');

  it('fires a danger alert when Square is enabled but disconnected', () => {
    const a = alertFor('disconnected');
    expect(a).toBeTruthy();
    expect(a.tone).toBe('danger');
    expect(a.actionTarget).toBe('SquarePOSIntegration');
  });

  it('fires when the token expired and cannot refresh', () => {
    const row = {
      status: 'connected',
      credentials: { access_token: 'tok', refresh_token: null, token_expires_at: new Date(NOW - 1000).toISOString(), location_id: 'LOC_1' },
    };
    expect(squareConnectionState(row, NOW)).toBe('expired');
    expect(alertFor('expired')).toBeTruthy();
  });

  it('fires when no Square location is selected', () => {
    expect(alertFor('no_location')).toBeTruthy();
  });

  it('stays quiet when the connection is healthy', () => {
    expect(alertFor('ok')).toBeUndefined();
  });

  it('stays quiet when Square is not enabled as a payment method', () => {
    const alerts = evaluateDashboardAlerts(base({ square: { enabled: false, state: 'disconnected' } }));
    expect(alerts.find((a) => a.id === 'square_connection')).toBeUndefined();
  });
});