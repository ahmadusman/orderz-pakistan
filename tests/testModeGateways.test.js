import { describe, it, expect } from 'vitest';
import { resolveTestModeGateways } from '../base44/shared/testModeGateways.ts';
import { evaluateDashboardAlerts } from '../base44/shared/dashboardAlerts.ts';

describe('resolveTestModeGateways', () => {
  it('never flags the removed gateways (PayPal, Stripe), however configured', () => {
    expect(resolveTestModeGateways({ paymentMethods: { paypal: { enabled: true, mode: 'sandbox' } } })).toEqual([]);
    expect(resolveTestModeGateways({ paymentMethods: { stripe: { enabled: true } }, credentials: { stripe_secret_key: '******' } })).toEqual([]);
  });

  it('flags an enabled Square sandbox connection, not a live one', () => {
    expect(resolveTestModeGateways({ squareIntegration: { is_enabled: true, sandbox_mode: true } })).toEqual(['Square']);
    expect(resolveTestModeGateways({ squareIntegration: { is_enabled: true, sandbox_mode: false } })).toEqual([]);
    expect(resolveTestModeGateways({ squareIntegration: { is_enabled: false, sandbox_mode: true } })).toEqual([]);
  });
});

describe('dashboard test-mode alert rows', () => {
  const baseCtx = {
    now: 0, user: {}, orders: [], menuItems: [], inventory: [], cash: null,
    failedRefunds: [], openIssues: [], categories: [], schedules: [],
    vendorProfile: null, printers: [], failedJobs: [], posOverrides: [],
    printSettings: null, reviews: [],
  };

  it('emits one persistent danger row per test-mode gateway', () => {
    const rows = evaluateDashboardAlerts({ ...baseCtx, testModeGateways: ['Square'] });
    const tm = rows.filter(r => r.id.startsWith('test_mode_'));
    expect(tm.map(r => r.id)).toEqual(['test_mode_square']);
    expect(tm[0].tone).toBe('danger');
    expect(tm[0].text).toBe('Square is in test mode — customers cannot pay');
    expect(tm[0].actionTarget).toBe('StoreSettings');
  });

  it('emits nothing when no gateway is in test mode', () => {
    expect(evaluateDashboardAlerts(baseCtx).some(r => r.id.startsWith('test_mode_'))).toBe(false);
  });
});