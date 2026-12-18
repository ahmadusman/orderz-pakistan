import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  STATUS_MESSAGES, WHATSAPP_STATUSES, defaultWhatsAppTemplate, fillTemplate,
  dropUnfilledLines, normalizePhone, countryForCurrency, whatsappStatusPrompt,
  resolveStatusMessage, isDefaultTemplate, defaultMasterEnabled,
} from '../base44/shared/statusMessages';
// The frontend mirror (src/lib) must expose the SAME copy — one source of
// customer message text, enforced, not two that drift.
import * as mirror from '../src/lib/statusMessages';

const read = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

const VARS = {
  customer_name: 'Ayesha',
  order_number: '1042',
  restaurant_name: 'Karahi House',
  total: 'PKR 1,250.00',
  tracking_url: 'https://track.example/abcd',
};

// ── 1. Templates ───────────────────────────────────────────────────────────
describe('whatsapp status templates', () => {
  it('covers exactly the six prompt statuses with the shared push copy', () => {
    expect(WHATSAPP_STATUSES).toEqual([
      'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled',
    ]);
    for (const s of WHATSAPP_STATUSES) expect(STATUS_MESSAGES[s]).toBeTruthy();
  });

  it.each(WHATSAPP_STATUSES)('default template for %s substitutes every placeholder', (status) => {
    const filled = fillTemplate(defaultWhatsAppTemplate(status), VARS);
    expect(filled).not.toMatch(/\{\{\w+\}\}/);
    expect(filled).toContain('Ayesha');
    expect(filled).toContain('1042');
    expect(filled).toContain('Karahi House');
    expect(filled).toContain('PKR 1,250.00');
  });

  it('only out_for_delivery carries a tracking link placeholder', () => {
    expect(defaultWhatsAppTemplate('out_for_delivery')).toContain('{{tracking_url}}');
    for (const s of WHATSAPP_STATUSES.filter((x) => x !== 'out_for_delivery')) {
      expect(defaultWhatsAppTemplate(s)).not.toContain('{{tracking_url}}');
    }
  });

  it('derives the WhatsApp copy from the push copy — one source, no drift', () => {
    for (const s of WHATSAPP_STATUSES) {
      expect(defaultWhatsAppTemplate(s)).toContain(STATUS_MESSAGES[s].body);
    }
    // BOTH notification functions import the shared copy instead of
    // redefining it — the copy lives in one place only.
    for (const fn of ['sendOrderStatusUpdate', 'sendCustomerStatusNotification']) {
      const src = read(`base44/functions/${fn}/entry.ts`);
      expect(src).toMatch(/shared\/statusMessages\.ts/);
      expect(src).not.toContain('will be prepared soon.');
      expect(src).toMatch(/resolveStatusMessage/);
    }
  });

  it('frontend mirror stays in sync with the shared module', () => {
    expect(mirror.WHATSAPP_STATUSES).toEqual(WHATSAPP_STATUSES);
    for (const s of WHATSAPP_STATUSES) {
      expect(mirror.STATUS_MESSAGES[s]).toEqual(STATUS_MESSAGES[s]);
      expect(mirror.defaultWhatsAppTemplate(s)).toBe(defaultWhatsAppTemplate(s));
    }
    expect(mirror.normalizePhone('0300 1234567', mirror.countryForCurrency('PKR')))
      .toBe(normalizePhone('0300 1234567', 'PK'));
    expect(mirror.whatsappStatusPrompt({ status: 'confirmed', customer_phone: '0300 1234567' }, {}).offer)
      .toBe(true);
  });

  // ── The one resolver every channel reads ─────────────────────────────────
  describe('resolveStatusMessage', () => {
    const order = { customer_name: 'Ayesha', order_number: '1042', total_amount: 1250 };
    const vendor = { vendor_store_name: 'Karahi House', vendor_currency: 'PKR' };

    it('returns the shared default as text/title/body when the vendor has no override', () => {
      const r = resolveStatusMessage({ order, vendor, config: {}, status: 'confirmed' });
      expect(r.title).toBe(STATUS_MESSAGES.confirmed.title);
      expect(r.text).toContain('Ayesha');
      expect(r.text).toContain('Karahi House');
      expect(r.text).toContain(STATUS_MESSAGES.confirmed.title);
      // body = text minus the headline line
      expect(r.body).not.toContain(STATUS_MESSAGES.confirmed.title);
      expect(r.body).toContain(STATUS_MESSAGES.confirmed.body);
    });

    it("uses the vendor's own wording (Urdu) when one is set, and drops unfilled lines", () => {
      const r = resolveStatusMessage({
        order, vendor, config: { templates: { confirmed: 'Salam {{customer_name}}!' } }, status: 'confirmed',
      });
      expect(r.text).toBe('Salam Ayesha!');
      expect(r.title).toBe(STATUS_MESSAGES.confirmed.title);
      expect(r.body).toBe('Salam Ayesha!');

      const tracking = resolveStatusMessage({ order, vendor, config: {}, status: 'out_for_delivery' });
      expect(tracking.text).not.toContain('{{tracking_url}}');
      expect(tracking.text).not.toContain('Track your delivery');
      const withLink = resolveStatusMessage({
        order, vendor, config: {}, status: 'out_for_delivery', trackingUrl: 'https://track.example/x',
      });
      expect(withLink.text).toContain('https://track.example/x');
    });

    it('returns null for a status without copy', () => {
      expect(resolveStatusMessage({ order, vendor, config: {}, status: 'pending' })).toBeNull();
    });

    it('is exposed identically by the frontend mirror', () => {
      const args = { order, vendor, config: { templates: { ready: 'Ready {{customer_name}}' } }, status: 'ready' };
      expect(mirror.resolveStatusMessage(args)).toEqual(resolveStatusMessage(args));
      expect(mirror.isDefaultTemplate('ready', defaultWhatsAppTemplate('ready'))).toBe(true);
      expect(mirror.defaultMasterEnabled('2026-12-01T00:00:00Z')).toBe(true);
      expect(mirror.defaultMasterEnabled('2025-01-01T00:00:00Z')).toBe(false);
    });

    it('recognises defaults so they are never persisted as overrides', () => {
      for (const s of WHATSAPP_STATUSES) {
        expect(isDefaultTemplate(s, defaultWhatsAppTemplate(s))).toBe(true);
        expect(isDefaultTemplate(s, '')).toBe(true);
        expect(isDefaultTemplate(s, '  ')).toBe(true);
      }
      expect(isDefaultTemplate('ready', 'My own ready message')).toBe(false);
    });
  });

  it('fills a vendor override and leaves unknown placeholders literal', () => {
    expect(fillTemplate('Salam {{customer_name}}, order {{order_number}}!', { customer_name: 'Ali', order_number: '77' }))
      .toBe('Salam Ali, order 77!');
    expect(fillTemplate('Hi {{customer_name}}, {{typo}}!', { customer_name: 'Ali' }))
      .toBe('Hi Ali, {{typo}}!');
    expect(dropUnfilledLines('Line one\nTrack: {{tracking_url}}\nBye'))
      .toBe('Line one\nBye');
  });
});

// ── 2. Phone normalisation ────────────────────────────────────────────────
describe('phone normalisation', () => {
  it('normalises local, trunk-prefix and already-international numbers', () => {
    expect(normalizePhone('+92 300 1234567', 'PK')).toBe('923001234567');
    expect(normalizePhone('0300 1234567', 'PK')).toBe('923001234567');
    expect(normalizePhone('923001234567', 'PK')).toBe('923001234567');
    expect(normalizePhone('0092 300 1234567', 'PK')).toBe('923001234567');
    expect(normalizePhone('(416) 555-1234', 'CA')).toBe('14165551234');
    expect(normalizePhone('14165551234', 'CA')).toBe('14165551234');
    expect(normalizePhone('4165551234', 'US')).toBe('14165551234');
  });

  it('returns null for numbers it cannot trust — never a broken link', () => {
    expect(normalizePhone('12345', 'PK')).toBeNull();          // digits but no valid local/intl shape
    expect(normalizePhone('92300', 'PK')).toBeNull();         // country code + too-few local digits
    expect(normalizePhone('5551234', 'CA')).toBeNull();       // 7 local digits — too short for NANP
    expect(normalizePhone('no digits here', 'PK')).toBeNull();
    expect(normalizePhone('', 'PK')).toBeNull();
    expect(normalizePhone(null, 'PK')).toBeNull();
  });

  it('maps the vendor currency to a country and passes plausible unknowns through', () => {
    expect(countryForCurrency('PKR')).toBe('PK');
    expect(countryForCurrency('cad')).toBe('CA');
    expect(countryForCurrency('EUR')).toBeNull();
    // Unknown country: already-international digits pass, garbage doesn't.
    expect(normalizePhone('+44 20 7946 0958', null)).toBe('442079460958');
    expect(normalizePhone('123', null)).toBeNull();
  });
});

// ── 3. Prompt eligibility ──────────────────────────────────────────────────
describe('prompt eligibility', () => {
  const baseOrder = {
    id: 'o1',
    status: 'confirmed',
    source: 'web_menu',
    customer_name: 'Ayesha',
    customer_phone: '+92 300 1234567',
  };

  it('offers the update for an eligible online order', () => {
    expect(whatsappStatusPrompt(baseOrder, {}).offer).toBe(true);
  });

  it('offers nothing for an aggregator order — the platform owns customer comms', () => {
    const r = whatsappStatusPrompt({ ...baseOrder, source: 'aggregator' }, {});
    expect(r.offer).toBe(false);
    expect(r.reason).toBe('aggregator');
  });

  it('offers nothing when the order has no phone', () => {
    const r = whatsappStatusPrompt({ ...baseOrder, customer_phone: '' }, {});
    expect(r.offer).toBe(false);
    expect(r.reason).toBe('no_phone');
    expect(whatsappStatusPrompt({ ...baseOrder, customer_phone: 'N/A' }, {}).reason).toBe('no_phone');
  });

  it('allows dine-in with a phone on record; no phone means no update offered', () => {
    expect(whatsappStatusPrompt({ ...baseOrder, order_type: 'dine_in' }, {}).offer).toBe(true);
    expect(whatsappStatusPrompt({ ...baseOrder, order_type: 'dine_in', customer_phone: '' }, {}).reason)
      .toBe('no_phone');
  });

  it('respects per-status toggles — default all on', () => {
    expect(whatsappStatusPrompt(baseOrder, { statuses: {} }).offer).toBe(true);
    expect(whatsappStatusPrompt(baseOrder, { statuses: { confirmed: false } }).reason).toBe('disabled');
  });

  it('does not re-offer a status whose update was already opened', () => {
    const r = whatsappStatusPrompt({
      ...baseOrder,
      whatsapp_updates: [{ status: 'confirmed', opened_at: '2026-09-27T10:00:00Z', opened_by_name: 'Sam' }],
    }, {});
    expect(r.offer).toBe(false);
    expect(r.reason).toBe('already_opened');
    expect(r.opened.opened_at).toBeTruthy();
  });

  it('offers nothing for statuses outside the six', () => {
    expect(whatsappStatusPrompt({ ...baseOrder, status: 'pending' }, {}).offer).toBe(false);
    expect(whatsappStatusPrompt({ ...baseOrder, status: 'scheduled' }, {}).offer).toBe(false);
  });
});