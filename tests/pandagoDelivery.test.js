import { describe, it, expect } from 'vitest';

// pandago delivery-as-a-service pins:
//  • every ODR status maps onto the app's dispatch vocabulary
//  • the client-safe config NEVER carries the private key or callback secret
//  • dispatching requires a config that passed Test connection

import {
  mapPandagoStatus, maskPandagoConfig, isPandagoConfigReady, pandagoConfigProblem,
  defaultPandagoApiBase, defaultPandagoAuthUrl,
} from '../base44/shared/pandago.ts';

describe('pandago status mapping', () => {
  it('maps the documented ODR statuses onto dispatch statuses', () => {
    expect(mapPandagoStatus('RECEIVED')).toBe('dispatched');
    expect(mapPandagoStatus('WAITING_FOR_TRANSPORT')).toBe('dispatched');
    expect(mapPandagoStatus('COURIER_ACCEPTED_DELIVERY')).toBe('driver_assigned');
    expect(mapPandagoStatus('NEAR_VENDOR')).toBe('driver_assigned');
    expect(mapPandagoStatus('PICKED_UP')).toBe('picked_up');
    expect(mapPandagoStatus('NEAR_CUSTOMER')).toBe('in_transit');
    expect(mapPandagoStatus('DELIVERED')).toBe('delivered');
    expect(mapPandagoStatus('CANCELLED')).toBe('cancelled');
    expect(mapPandagoStatus('RETURNED_TO_VENDOR')).toBe('failed');
  });

  it('is case-insensitive and never throws on junk', () => {
    expect(mapPandagoStatus('delivered')).toBe('delivered');
    expect(mapPandagoStatus('')).toBe('dispatched');
    expect(mapPandagoStatus(undefined)).toBe('dispatched');
  });
});

describe('pandago config is server-side only', () => {
  const full = {
    vendor_id: 'v1', partner: 'pandago', is_active: true, last_test_ok: true,
    client_id: 'pandago:pk:abc', key_id: 'key-1', scope: 'pandago.api.pk.*',
    private_key: '-----BEGIN PRIVATE KEY-----\nsecret\n-----END PRIVATE KEY-----',
    callback_secret: 'callback-secret', region: 'pk', environment: 'production',
  };

  it('never returns the private key or the callback secret', () => {
    const masked = maskPandagoConfig(full);
    const serialised = JSON.stringify(masked);
    expect(serialised).not.toContain('BEGIN PRIVATE KEY');
    expect(serialised).not.toContain('callback-secret');
    expect(masked.has_private_key).toBe(true);
    expect(masked.has_callback_secret).toBe(true);
  });

  it('is ready only when active AND verified', () => {
    expect(isPandagoConfigReady(full)).toBe(true);
    expect(isPandagoConfigReady({ ...full, last_test_ok: false })).toBe(false);
    expect(isPandagoConfigReady({ ...full, is_active: false })).toBe(false);
    expect(isPandagoConfigReady({ ...full, private_key: '' })).toBe(false);
    expect(pandagoConfigProblem({ ...full, last_test_ok: false })).toMatch(/Test connection/);
  });

  it('defaults the hosts per environment', () => {
    expect(defaultPandagoAuthUrl('production')).not.toBe(defaultPandagoAuthUrl('sandbox'));
    expect(defaultPandagoApiBase('production', 'pk')).toContain('/pk');
    expect(defaultPandagoApiBase('sandbox', 'pk')).toContain('sandbox');
  });
});