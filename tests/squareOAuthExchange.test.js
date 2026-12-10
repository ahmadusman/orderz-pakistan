import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { makeDb, makeClient, post, stubFetch } from './support/fakeBase44.js';
import { signState } from '../base44/shared/squareClient.ts';
import handler from '../base44/functions/manageSquareIntegration/entry.ts';

// CALL SITE UNDER TEST: manageSquareIntegration → action "oauth_exchange"
// (invoked by src/pages/SquareCallback.jsx). Every case runs the real handler.
//
// RULE: a Square connection is only stored for the SIGNED-IN vendor the
// connect link was issued to. A stolen link used from another account is
// refused before Square is contacted, and the victim's record is untouched.

const VENDOR_A = { id: 'vendor-a', role: 'user', email: 'a@test' };
const VENDOR_B = { id: 'vendor-b', role: 'user', email: 'b@test' };
const ORIGIN = 'https://orderz.online';

let db;
let fetchCalls;

function seed() {
  return makeDb({
    ThirdPartyIntegration: [{
      id: 'int-a', vendor_id: 'vendor-a', integration_type: 'square_pos', status: 'connected',
      credentials: { access_token: 'A-ORIGINAL', location_id: 'LOC-A', merchant_id: 'MERCHANT-A' },
    }],
  });
}

async function exchange(user, state) {
  globalThis.__testClient = makeClient(db, user);
  const res = await handler(post({ action: 'oauth_exchange', state, code: 'sq-auth-code' }));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  globalThis.__testSecrets = { SQUARE_CLIENT_ID: 'sandbox-sq0idb-test', SQUARE_CLIENT_SECRET: 'test-secret' };
  db = seed();
  fetchCalls = stubFetch({
    '/oauth2/token': () => [200, { access_token: 'NEW-TOKEN', refresh_token: 'r', merchant_id: 'MERCHANT-FROM-SQUARE', expires_at: '2099-01-01T00:00:00Z' }],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Square oauth_exchange — account binding', () => {
  it('REFUSES an exchange by a different signed-in vendor (stolen link)', async () => {
    const stateForA = await signState('vendor-a', ORIGIN);
    const r = await exchange(VENDOR_B, stateForA);

    expect(r.status).toBe(403);
    expect(r.body.code).toBe('account_mismatch');
    // Square was never contacted: the attacker's code was not exchanged.
    expect(fetchCalls).toHaveLength(0);
    // Vendor A's connection is untouched; nothing created for B either.
    const rows = db.tables.ThirdPartyIntegration;
    expect(rows).toHaveLength(1);
    expect(rows[0].credentials.access_token).toBe('A-ORIGINAL');
    expect(rows[0].credentials.merchant_id).toBe('MERCHANT-A');
  });

  it('REFUSES an exchange with no signed-in session', async () => {
    const r = await exchange(null, await signState('vendor-a', ORIGIN));
    expect(r.status).toBe(401);
    expect(r.body.code).toBe('login_required');
    expect(fetchCalls).toHaveLength(0);
    expect(db.tables.ThirdPartyIntegration[0].credentials.access_token).toBe('A-ORIGINAL');
  });

  it('REFUSES a state re-labelled to the attacker (signature no longer matches)', async () => {
    const stateForA = await signState('vendor-a', ORIGIN);
    const forged = stateForA.replace(/^vendor-a/, 'vendor-b');
    const r = await exchange(VENDOR_B, forged);
    expect(r.status).toBe(400);
    expect(fetchCalls).toHaveLength(0);
  });

  it('REFUSES an expired state (older than 15 minutes)', async () => {
    const realNow = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(realNow - 16 * 60 * 1000);
    const old = await signState('vendor-a', ORIGIN);
    vi.spyOn(Date, 'now').mockReturnValue(realNow);
    const r = await exchange(VENDOR_A, old);
    expect(r.status).toBe(400);
    expect(fetchCalls).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('ACCEPTS the exchange for the vendor the link was issued to', async () => {
    const r = await exchange(VENDOR_A, await signState('vendor-a', ORIGIN));
    expect(r.status).toBe(200);
    expect(r.body.redirect).toBe(`${ORIGIN}/SquarePOSIntegration`);
    expect(fetchCalls.map(c => c.url)).toEqual(['https://connect.squareupsandbox.com/oauth2/token']);
    const row = db.tables.ThirdPartyIntegration[0];
    expect(row.vendor_id).toBe('vendor-a');
    expect(row.credentials.access_token).toBe('NEW-TOKEN');
    expect(row.credentials.location_id).toBe('LOC-A'); // selection preserved
  });
});