// Test double for `npm:@base44/sdk`. A real function handler calls
// createClientFromRequest(req); tests decide which client it gets via
// globalThis.__testClient (built with makeClient from fakeBase44.js).
export function createClientFromRequest() {
  if (!globalThis.__testClient) throw new Error('test client not set');
  return globalThis.__testClient;
}