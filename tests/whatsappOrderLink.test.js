import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { makeDb, makeClient } from './support/fakeBase44';
import {
  orderNumberFromNotification,
  linkOrderChat,
  resolveWaSender,
} from '../base44/shared/whatsappOutbox';

// The app creates the order, then hands the customer a prefilled WhatsApp
// message for the store. That message coming back is the ONLY moment the app
// learns which chat belongs to the order — without it a status change has
// nowhere to go. These tests pin both halves of that join.

const VENDOR = 'vendor-1';
const CHAT = '923001234567@c.us';

const webMenuMessage = (number) => [
  '*New Order!*',
  `📋 Order #${number}`,
  '👤 Ayesha',
  '📞 0300 1234567',
  '🏠 House 1, Street 2',
  '📍 Location: https://www.google.com/maps/search/?api=1&query=1,2',
  '',
  '*Items:*',
  '• 1x Burger - Rs 100.00',
  '',
  '*Total: Rs 100.00*',
  '💳 cash',
  '✅ Please confirm!',
].join('\n');

const appMenuMessage = (number) => [
  '*New Order Received!*',
  '',
  `📋 *Order #${number}*`,
  '👤 *Customer*: Ayesha',
  '📞 *Phone*: 0300 1234567',
].join('\n');

function seed() {
  const db = makeDb({
    Order: [
      {
        id: 'o1',
        vendor_id: VENDOR,
        order_number: 'O005',
        customer_name: 'Ayesha',
        customer_phone: '0300 1234567',
        status: 'pending',
        source: 'web_menu',
      },
    ],
    WhatsAppContact: [],
  });
  const base44 = makeClient(db);
  return { db, service: base44.asServiceRole };
}

describe('the order message the app sends to the store', () => {
  it('both customer surfaces print the number as "Order #<number>"', () => {
    const webMenu = readFileSync('src/pages/WebMenu.jsx', 'utf8');
    const appMenu = readFileSync('src/pages/CustomerMenu.jsx', 'utf8');
    expect(webMenu).toContain('📋 Order #${order.order_number}');
    expect(appMenu).toContain('📋 *Order #${order.order_number}*');
  });

  it('reads the order number out of either notification', () => {
    expect(orderNumberFromNotification(webMenuMessage('O005'))).toBe('O005');
    expect(orderNumberFromNotification(appMenuMessage('O005'))).toBe('O005');
  });

  it('never treats an ordinary message as an order notification', () => {
    expect(orderNumberFromNotification('where are you located?')).toBe('');
    expect(orderNumberFromNotification('I want to order 2 zingers')).toBe('');
    expect(orderNumberFromNotification('')).toBe('');
  });
});

describe('linking the chat to the order', () => {
  it('stamps wa_sender on the order and maps the phone to the chat', async () => {
    const { service } = seed();

    const linked = await linkOrderChat(service, VENDOR, 'O005', CHAT);
    expect(linked).toBeTruthy();

    const order = (await service.entities.Order.filter({ id: 'o1' }))[0];
    expect(order.wa_sender).toBe(CHAT);

    // The same chat now resolves for any later order from that phone.
    const resolved = await resolveWaSender(service, VENDOR, {
      customer_phone: '0300 1234567',
    });
    expect(resolved).toBe(CHAT);
  });

  it('matches the number whatever the casing the customer kept', async () => {
    const { service } = seed();
    expect(await linkOrderChat(service, VENDOR, 'o005', CHAT)).toBeTruthy();
  });

  it('never overwrites a chat the order already carries', async () => {
    const { service } = seed();
    await service.entities.Order.update('o1', { wa_sender: 'first@c.us' });

    await linkOrderChat(service, VENDOR, 'O005', CHAT);

    const order = (await service.entities.Order.filter({ id: 'o1' }))[0];
    expect(order.wa_sender).toBe('first@c.us');
  });

  it('stays silent when no order carries that number', async () => {
    const { service } = seed();
    expect(await linkOrderChat(service, VENDOR, 'NOPE123', CHAT)).toBeNull();
  });
});