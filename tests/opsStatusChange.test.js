import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { makeStatusChangeHandler } from '../src/lib/opsStatusChange';
import { normalizePhone } from '../base44/shared/statusMessages';

const read = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

// Fixtures mirror the LIVE data that made the toggle look dead: a CAD vendor
// (Golden Dragon) and web-menu orders whose customer phone is a Pakistani
// +92… number — while a config record exists with master_enabled on.
const VENDOR = { id: 'v1', vendor_store_name: 'Golden Dragon', vendor_currency: 'CAD' };
const ORDER = {
  id: 'o1', order_number: 'O002', customer_name: 'Ahmad Usman',
  customer_phone: '+923006722673', source: 'web_menu', status: 'preparing',
  total_amount: 19.73, whatsapp_updates: [],
};
// The record the page's query returns; the page derives whatsappConfig from it.
const CONFIG_RECORD = { master_enabled: true, statuses: null, templates: null };
const whatsappConfig = CONFIG_RECORD
  ? { statuses: CONFIG_RECORD.statuses, templates: CONFIG_RECORD.templates }
  : {};

const pageHandler = ({ master, config = whatsappConfig, claim } = {}) => {
  const mutations = [];
  const handler = makeStatusChangeHandler({
    orders: [ORDER], master, config, vendor: VENDOR, dispatches: [],
    mutate: (vars) => mutations.push(vars), claim,
  });
  return { handler, mutations };
};

// ── The PAGE path: changing a status with the toggle on claims the popup ──
describe('Orders page status-change path (WhatsApp auto-open)', () => {
  it('toggle ON: changing a status claims the WhatsApp popup and threads it to the mutation', () => {
    const claims = [];
    const fakeWindow = { location: { href: '' }, close: () => {} };
    const claim = (url) => { claims.push(url); return fakeWindow; };
    const { handler, mutations } = pageHandler({ master: true, claim });

    handler(ORDER.id, 'confirmed');

    expect(claims).toHaveLength(1);
    expect(mutations).toHaveLength(1);
    expect(mutations[0].waUrl).toMatch(/^https:\/\/wa\.me\/923006722673\?text=/);
    expect(mutations[0].waWindow).toBe(fakeWindow);
    expect(mutations[0].data).toEqual({ status: 'confirmed' });
    expect(mutations[0].waStatus).toBe('confirmed');
  });

  it('toggle OFF: no popup is claimed and the mutation carries no WhatsApp URL', () => {
    const claims = [];
    const claim = (url) => { claims.push(url); return null; };
    const { handler, mutations } = pageHandler({ master: false, claim });

    handler(ORDER.id, 'confirmed');

    expect(claims).toHaveLength(0);
    expect(mutations[0].waUrl).toBeNull();
    expect(mutations[0].waWindow).toBeNull();
  });

  it('a per-status toggle off never claims a popup', () => {
    const claims = [];
    const claim = (url) => { claims.push(url); return null; };
    const { handler } = pageHandler({
      master: true,
      config: { statuses: { confirmed: false }, templates: null },
      claim,
    });

    handler(ORDER.id, 'confirmed');
    expect(claims).toHaveLength(0);
  });

  it('regression: the phone gate accepts a foreign international number at a home-market vendor', () => {
    // The exact live case that made the toggle appear dead: CAD vendor,
    // +92… customer — normalizePhone returned null under CA rules.
    expect(normalizePhone('+923006722673', 'CA')).toBe('923006722673');
    // Home-market formats keep their behaviour.
    expect(normalizePhone('(613) 555-0142', 'CA')).toBe('16135550142');
    expect(normalizePhone('0300 1234567', 'PK')).toBe('923001234567');
    // Implausible digits still refuse to open a link.
    expect(normalizePhone('123', 'CA')).toBeNull();
  });

  it('every status-changing control on the page routes through the one handler', () => {
    const src = read('src/pages/OrderManagement.jsx');
    // Row advance (list view) and the standalone orders board:
    expect(src).toMatch(/onAdvance=\{\(orderId, status\) => handleStatusChange\(orderId, status\)\}/);
    expect(src).toMatch(/onStatusChange=\{\(id, next\) => handleStatusChange\(id, next\)\}/);
    // Delivery board 'Mark delivered' — the path that used to bypass the claim:
    expect(src).toMatch(/onMarkDelivered=\{\(orderId\) => handleStatusChange\(orderId, 'delivered'\)\}/);
    // Exactly ONE backend status write: the shared updateOrderStatus path.
    expect((src.match(/action: 'set_status'/g) || []).length).toBe(1);
    expect(src).not.toMatch(/markDeliveredMutation/);
  });

  it('the master toggle writes and reads the same key', () => {
    const src = read('src/pages/OrderManagement.jsx');
    expect(src).toMatch(/update\(waConfigRecord\.id, \{ master_enabled: next \}\)/);
    expect(src).toMatch(/waConfigRecord\?\.master_enabled === true/);
    // The settings section persists the per-status keys the prompt reads, and
    // ALWAYS writes master_enabled so a template-only save can't switch the
    // vendor off; templates are persisted as genuine overrides only.
    const settings = read('src/components/settings/WhatsAppStatusSettings.jsx');
    expect(settings).toMatch(/^\s*statuses,$/m);
    expect(settings).toMatch(/^\s*templates: Object\.fromEntries\(/m);
    expect(settings).toMatch(/master_enabled: \(record\?\.master_enabled \?\? defaultMasterEnabled/);
    expect(settings).toMatch(/isDefaultTemplate\(s, templates\[s\]\) \? '' : templates\[s\]/);
    // Rendered by the extracted Features tab since the Store Settings split.
    expect(read('src/components/settings/FeaturesSection.jsx')).toMatch(/<WhatsAppStatusSettings vendor=\{user\} \/>/);
  });
});