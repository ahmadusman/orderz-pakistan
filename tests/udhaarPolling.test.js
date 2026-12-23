import { describe, it, expect, vi, afterEach } from 'vitest';
import { makeDb, makeClient } from './support/fakeBase44.js';
import { POLL_MS, isRateLimited, rateLimitWait, startPoll } from '../src/lib/pollLoop.js';
import { sessionByToken } from '../base44/shared/udhaarAuth.ts';
import { handleCustomerDisplayAction } from '../base44/functions/managePOSTerminal/customerDisplay.ts';

// THE UDHAAR APPROVAL WAIT — cheap and slow.
//
// The wait used to be a setInterval over filtered list() calls, which is what
// tripped the platform's per-minute entity_list cap ("Rate limit exceeded:
// entity_list 140/60s"). These pin down the replacement:
//   • ONE poller per wait, never two ticks in flight
//   • it stops the moment the state is final (and stays stopped)
//   • a rate-limit answer backs off by the server's own hint
//   • the display and the cart sync read by ID once they know it, so the
//     steady state of a poll is a get (150/60s) and never a list (70/60s)

const VENDOR = 'vendor-1';
const TERMINAL = 'term-1';

const liveSession = (over = {}) => ({
  id: 'disp-1',
  vendor_id: VENDOR,
  terminal_id: TERMINAL,
  transaction_id: 'cart-1',
  session_token: 'tok-live',
  status: 'live',
  store_name: 'Pizza Ville',
  currency: 'PKR',
  items: [],
  subtotal: 500,
  total: 500,
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  ...over,
});

function dbWith(sessions = [liveSession()]) {
  return makeDb({ CustomerDisplaySession: sessions });
}

/** Counts list vs get calls made through the entity layer. */
function countClient(db) {
  const base = makeClient(db);
  const calls = { filter: 0, list: 0, get: 0 };
  const entities = new Proxy(
    {},
    {
      get: (_, name) => {
        const ent = base.asServiceRole.entities[name];
        return new Proxy(ent, {
          get: (t, prop) => {
            if (prop === 'filter' || prop === 'list' || prop === 'get') {
              return (...args) => {
                calls[prop] += 1;
                return t[prop](...args);
              };
            }
            return t[prop];
          },
        });
      },
    }
  );
  return { client: { ...base, entities, asServiceRole: { entities } }, calls };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('poll loop', () => {
  it('runs one tick at a time and never overlaps', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const stop = startPoll(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 5000));
      return false;
    }, POLL_MS);

    await vi.advanceTimersByTimeAsync(6000);
    expect(calls).toBe(1);
    stop();
  });

  it('stops for good once the wait is final', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const stop = startPoll(async () => {
      calls += 1;
      return calls === 2;
    }, POLL_MS);

    await vi.advanceTimersByTimeAsync(POLL_MS * 6);
    expect(calls).toBe(2);
    stop();
  });

  it('backs off by the server hint on a rate-limit answer', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const stop = startPoll(async () => {
      calls += 1;
      if (calls === 1) throw new Error('Rate limit exceeded: entity_list 140/60s. Retry after 4');
      return false;
    }, POLL_MS);

    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(calls).toBe(1);

    // Still inside the 4s the server asked for — nothing is retried.
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toBe(2);
    stop();
  });

  it('reads the retry hint, and falls back when there is none', () => {
    expect(isRateLimited('Rate limit exceeded: entity_list 140/60s')).toBe(true);
    expect(isRateLimited('Approval not found')).toBe(false);
    expect(rateLimitWait('Rate limit exceeded. Retry after 3')).toBe(3000);
    expect(rateLimitWait('Rate limit exceeded')).toBe(1500);
  });
});

describe('the display reads by id', () => {
  it('resolves a session by id, with no list call at all', async () => {
    const db = dbWith();
    const { client, calls } = countClient(db);

    const session = await sessionByToken(client, 'tok-live', 'disp-1');

    expect(session?.id).toBe('disp-1');
    expect(calls.filter).toBe(0);
    expect(calls.get).toBe(1);
  });

  it('refuses an id the caller does not hold the token for', async () => {
    const db = dbWith();
    const { client } = countClient(db);

    // Right id, wrong token: the token is the proof, so this must not resolve.
    const session = await sessionByToken(client, 'tok-someone-else', 'disp-1');
    expect(session).toBeNull();
  });

  it('serves the live view by id and hands back the id to pin', async () => {
    const db = dbWith();
    const { client, calls } = countClient(db);

    const res = await handleCustomerDisplayAction({
      base44: client,
      action: 'get_customer_display',
      body: { session_token: 'tok-live', session_id: 'disp-1' },
      findTerminal: async () => null,
      assertPOSEntitled: async () => ({ ok: false, response: Response.json({}) }),
    });
    const data = await res.json();

    expect(data.ended).toBe(false);
    expect(data.session_id).toBe('disp-1');
    expect(data.display.total).toBe(500);
    expect(calls.filter).toBe(0);
    expect(calls.get).toBe(1);
  });

  it('syncs the cart by id, with no list call', async () => {
    const db = dbWith();
    const { client, calls } = countClient(db);

    const res = await handleCustomerDisplayAction({
      base44: client,
      action: 'sync_customer_display',
      body: {
        terminal_token: 'T-1',
        session_token: 'tok-live',
        session_id: 'disp-1',
        transaction_id: 'cart-1',
        items: [{ name: 'Zinger', quantity: 1, price: 500, subtotal: 500 }],
        subtotal: 500,
        total: 500,
      },
      findTerminal: async () => ({
        id: TERMINAL,
        vendor_id: VENDOR,
        is_activated: true,
        is_active: true,
      }),
      assertPOSEntitled: async () => ({ ok: true, vendor: { vendor_store_name: 'Pizza Ville' } }),
    });
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(data.ended).toBe(false);
    expect(calls.filter).toBe(0);
    expect(calls.get).toBe(1);
  });

  it('still serves a first load that has no id yet', async () => {
    const db = dbWith();
    const { client, calls } = countClient(db);

    const res = await handleCustomerDisplayAction({
      base44: client,
      action: 'get_customer_display',
      body: { session_token: 'tok-live' },
      findTerminal: async () => null,
      assertPOSEntitled: async () => ({ ok: false, response: Response.json({}) }),
    });
    const data = await res.json();

    expect(data.display.total).toBe(500);
    expect(calls.filter).toBe(1);
  });
});