import { describe, it, expect, vi } from 'vitest';
import {
  buildWhatsAppMessage, whatsappLinkFor, claimAutoOpen, aimAutoOpen, abandonAutoOpen,
} from '../src/lib/whatsappAutoOpen';

// The four behaviours the master WhatsApp toggle must guarantee. The window
// lifecycle is injected (fake window / claim spy) — no real browser needed.
const vendor = { vendor_store_name: 'Karahi House', vendor_currency: 'PKR' };
const order = {
  id: 'o1',
  status: 'pending',
  source: 'web_menu',
  customer_name: 'Ayesha',
  customer_phone: '+92 300 1234567',
  order_number: '1042',
  total_amount: 1250,
};
const config = { statuses: {}, templates: {} };

const makeWindow = () => {
  const w = { closed: false, location: { href: 'about:blank' } };
  w.close = () => { w.closed = true; };
  return w;
};

describe('master WhatsApp toggle — auto-open', () => {
  it('the toggle gates auto-open: master OFF never claims a popup, ON claims one synchronously', () => {
    const claim = vi.fn(() => makeWindow());

    const off = claimAutoOpen({ master: false, order, nextStatus: 'confirmed', config, vendor }, claim);
    expect(claim).not.toHaveBeenCalled();
    expect(off.waUrl).toBeNull();
    expect(off.waWindow).toBeNull();

    const on = claimAutoOpen({ master: true, order, nextStatus: 'confirmed', config, vendor }, claim);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(on.waUrl).toContain('wa.me/923001234567');
    expect(on.waWindow).toBe(claim.mock.results[0].value);
  });

  it('an ineligible order opens no window', () => {
    const claim = vi.fn(() => makeWindow());
    // aggregator order: the platform owns customer comms
    expect(claimAutoOpen({ master: true, order: { ...order, source: 'aggregator' }, nextStatus: 'confirmed', config, vendor }, claim).waWindow).toBeNull();
    // no phone on the order
    expect(claimAutoOpen({ master: true, order: { ...order, customer_phone: '' }, nextStatus: 'confirmed', config, vendor }, claim).waWindow).toBeNull();
    // phone that can't be normalised to an international number
    expect(claimAutoOpen({ master: true, order: { ...order, customer_phone: '12' }, nextStatus: 'confirmed', config, vendor }, claim).waWindow).toBeNull();
    // a status with no message copy
    expect(claimAutoOpen({ master: true, order, nextStatus: 'pending', config, vendor }, claim).waWindow).toBeNull();
    // a status whose update was already opened
    const opened = { ...order, whatsapp_updates: [{ status: 'confirmed', opened_at: '2026-09-27T00:00:00Z' }] };
    expect(claimAutoOpen({ master: true, order: opened, nextStatus: 'confirmed', config, vendor }, claim).waWindow).toBeNull();
    expect(claim).not.toHaveBeenCalled();
  });

  it('a failed status mutation results in no WhatsApp open — the claimed tab is closed, never aimed', () => {
    const claim = vi.fn(() => makeWindow());
    const { waUrl, waWindow } = claimAutoOpen({ master: true, order, nextStatus: 'confirmed', config, vendor }, claim);
    expect(waWindow).not.toBeNull();

    // The mutation FAILS → the page's onError path: abandon, never aim.
    abandonAutoOpen(waWindow);
    expect(waWindow.closed).toBe(true);
    expect(waWindow.location.href).toBe('about:blank'); // wa.me never loaded

    // Contrast with the success path (onSuccess): the tab is aimed at wa.me.
    const w2 = makeWindow();
    aimAutoOpen(w2, waUrl);
    expect(w2.location.href).toBe(waUrl);
    expect(w2.closed).toBe(false);
  });

  it('per-status settings still apply when the master toggle is ON', () => {
    const claim = vi.fn(() => makeWindow());
    const offStatus = { statuses: { confirmed: false }, templates: {} };

    const blocked = claimAutoOpen({ master: true, order, nextStatus: 'confirmed', config: offStatus, vendor }, claim);
    expect(blocked.waWindow).toBeNull();
    expect(blocked.reason).toBe('disabled');
    expect(claim).not.toHaveBeenCalled();

    // A status left on still auto-opens with the master ON.
    const allowed = claimAutoOpen({ master: true, order, nextStatus: 'preparing', config: offStatus, vendor }, claim);
    expect(allowed.waWindow).not.toBeNull();
    expect(allowed.waUrl).toContain('wa.me/923001234567');
  });

  it('the claimed link carries the NEW status message, not the old one', () => {
    const url = whatsappLinkFor({ ...order, status: 'out_for_delivery' }, vendor, config, 'https://track.example/abcd');
    expect(url).toContain('wa.me/923001234567');
    const message = decodeURIComponent(url.split('?text=')[1]);
    expect(message).toContain('on its way');          // out_for_delivery copy
    expect(message).toContain('https://track.example/abcd');
    expect(message).not.toMatch(/\{\{\w+\}\}/);       // no literal placeholders sent
  });
});