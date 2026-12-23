import { describe, it, expect } from 'vitest';
import { makeDb, makeClient } from './support/fakeBase44';
import {
  enqueueStatusUpdate,
  fetchOutbox,
  ackOutbox,
  rememberWhatsAppContact,
  resolveWaSender,
  notifyStatuses,
  statusTemplates,
  fillPlaceholders,
  canonicalStatus,
} from '../base44/shared/whatsappOutbox';

const VENDOR = 'vendor-1';
const CHAT = '923001234567@c.us';

function seed(config = {}) {
  const db = makeDb({
    WhatsAppReplyConfig: [{ id: 'cfg', vendor_id: VENDOR, api_key: 'k', enabled: true, ...config }],
    Order: [],
    WhatsAppOutbox: [],
    WhatsAppContact: [],
  });
  const base44 = makeClient(db);
  return { db, base44, service: base44.asServiceRole };
}

const orderRow = (over = {}) => ({
  vendor_id: VENDOR,
  order_number: '1042',
  customer_name: 'Ayesha',
  customer_phone: '0300 1234567',
  wa_sender: CHAT,
  status: 'confirmed',
  ...over,
});

describe('whatsapp status outbox', () => {
  it('queues one pending row per status with the template filled in', async () => {
    const { base44, service } = seed();
    const order = await base44.entities.Order.create(orderRow());

    const row = await enqueueStatusUpdate({ base44, order, status: 'confirmed' });

    expect(row.status).toBe('pending');
    expect(row.to).toBe(CHAT);
    expect(row.order_status).toBe('confirmed');
    expect(row.order_number).toBe('1042');
    expect(row.text).toBe('Hi Ayesha, your order 1042 is confirmed ✅');
    expect(row.attempts).toBe(0);

    // The order's own trail records it, so the manual prompt is retired too.
    const saved = await base44.entities.Order.get(order.id);
    expect(saved.whatsapp_updates.map((u) => u.status)).toEqual(['confirmed']);
  });

  it('never queues the same order + status twice', async () => {
    const { base44, service } = seed();
    const order = await base44.entities.Order.create(orderRow());

    expect(await enqueueStatusUpdate({ base44, order, status: 'confirmed' })).toBeTruthy();
    expect(await enqueueStatusUpdate({ base44, order, status: 'confirmed' })).toBeNull();

    const rows = await service.entities.WhatsAppOutbox.filter({ vendor_id: VENDOR });
    expect(rows).toHaveLength(1);
  });

  it('skips a status the customer was already messaged about by hand', async () => {
    const { base44 } = seed();
    const order = await base44.entities.Order.create(
      orderRow({ whatsapp_updates: [{ status: 'confirmed', opened_at: '2026-01-01T00:00:00Z' }] }),
    );
    expect(await enqueueStatusUpdate({ base44, order, status: 'confirmed' })).toBeNull();
  });

  it('resolves the chat from the phone map when the order carries no wa_sender', async () => {
    const { base44 } = seed();
    await rememberWhatsAppContact(base44, VENDOR, '+92 300 1234567', CHAT);
    const order = await base44.entities.Order.create(orderRow({ wa_sender: '' }));

    expect(await resolveWaSender(base44, VENDOR, order)).toBe(CHAT);
    const row = await enqueueStatusUpdate({ base44, order, status: 'preparing' });
    expect(row.to).toBe(CHAT);
    expect(row.text).toBe('Order 1042 is being prepared 👨‍🍳');
  });

  it('skips when no WhatsApp contact is known', async () => {
    const { base44 } = seed();
    const order = await base44.entities.Order.create(orderRow({ wa_sender: '', customer_phone: '' }));
    expect(await enqueueStatusUpdate({ base44, order, status: 'confirmed' })).toBeNull();
  });

  it('skips a status the vendor did not switch on, and a disabled bot', async () => {
    const off = seed({ status_notify: ['confirmed', 'delivered'] });
    const orderA = await off.base44.entities.Order.create(orderRow());
    expect(await enqueueStatusUpdate({ base44: off.base44, order: orderA, status: 'ready' })).toBeNull();

    const disabled = seed({ enabled: false });
    const orderB = await disabled.base44.entities.Order.create(orderRow());
    expect(await enqueueStatusUpdate({ base44: disabled.base44, order: orderB, status: 'confirmed' })).toBeNull();
  });

  it('uses the vendor template when one is set', async () => {
    const { base44 } = seed({ status_templates: { ready: 'Order {order_number} is ready for {customer_name}' } });
    const order = await base44.entities.Order.create(orderRow());
    const row = await enqueueStatusUpdate({ base44, order, status: 'ready' });
    expect(row.text).toBe('Order 1042 is ready for Ayesha');
  });

  it('hands a row to the bridge once, then not again', async () => {
    const { base44, service } = seed();
    const order = await base44.entities.Order.create(orderRow());
    await enqueueStatusUpdate({ base44, order, status: 'confirmed' });

    const first = await fetchOutbox(service, VENDOR);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ to: CHAT });
    expect(first[0].id).toBeTruthy();

    expect(await fetchOutbox(service, VENDOR)).toEqual([]);

    const row = await service.entities.WhatsAppOutbox.get(first[0].id);
    expect(row.status).toBe('sending');
    expect(row.attempts).toBe(1);
  });

  it('retries a row left sending for more than two minutes', async () => {
    const { base44, service } = seed();
    const order = await base44.entities.Order.create(orderRow());
    const queued = await enqueueStatusUpdate({ base44, order, status: 'confirmed' });
    // Handed out once, then the send dies without an ack.
    await fetchOutbox(service, VENDOR);
    await service.entities.WhatsAppOutbox.update(queued.id, {
      status: 'sending',
      sending_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    });

    const again = await fetchOutbox(service, VENDOR);
    expect(again.map((m) => m.id)).toEqual([queued.id]);
    const row = await service.entities.WhatsAppOutbox.get(queued.id);
    expect(row.status).toBe('sending');
    expect(row.attempts).toBe(2);
  });

  it('closes a row as sent or failed', async () => {
    const { base44, service } = seed();
    const order = await base44.entities.Order.create(orderRow());
    const sentRow = await enqueueStatusUpdate({ base44, order, status: 'confirmed' });
    const failedRow = await enqueueStatusUpdate({ base44, order, status: 'preparing' });

    expect(await ackOutbox(service, VENDOR, { id: sentRow.id, status: 'sent' }))
      .toEqual({ id: sentRow.id, status: 'sent' });
    expect((await service.entities.WhatsAppOutbox.get(sentRow.id)).sent_at).toBeTruthy();

    await ackOutbox(service, VENDOR, { id: failedRow.id, status: 'failed', failed_reason: 'number blocked' });
    const failed = await service.entities.WhatsAppOutbox.get(failedRow.id);
    expect(failed.status).toBe('failed');
    expect(failed.failed_reason).toBe('number blocked');

    // Another vendor's row is never touched.
    expect(await ackOutbox(service, 'vendor-2', { id: sentRow.id, status: 'sent' })).toBeNull();
  });
});

describe('whatsapp status config helpers', () => {
  it('folds the older accepted wording onto confirmed', () => {
    expect(canonicalStatus('accepted')).toBe('confirmed');
    expect(notifyStatuses({ status_notify: ['accepted', 'ready'] })).toEqual(['confirmed', 'ready']);
  });

  it('falls back to the built-in defaults', () => {
    expect(notifyStatuses({})).toEqual(['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered']);
    expect(statusTemplates({}).delivered).toContain('Thank you');
  });

  it('fills single and double brace placeholders', () => {
    const vars = { order_number: '1042', customer_name: 'Ayesha' };
    expect(fillPlaceholders('{order_number} / {{customer_name}}', vars)).toBe('1042 / Ayesha');
    expect(fillPlaceholders('{unknown}', vars)).toBe('{unknown}');
  });
});