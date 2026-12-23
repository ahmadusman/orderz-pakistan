// TERMINAL-TOKEN LOOKUP — cached.
//
// Every terminal-authenticated call re-resolves its terminal from the token,
// and a POS polls several of them every few seconds (cart sync, the udhaar
// approval wait, the display refresh). Each resolution used to be a
// POSTerminal.filter() — an entity_list call, which Base44 caps per minute
// (70/60s) — so one open sale could exhaust the list budget by itself and the
// till then failed with "Rate limit exceeded: entity_list".
//
// A successful resolution is therefore remembered for a few seconds. This is
// per isolate, the same best-effort model as shared/rateLimit.ts; only
// SUCCESSFUL lookups are cached, and the window is short enough that
// deactivating a terminal still takes effect within TTL_MS.

const TTL_MS = 20_000;
const MAX_ENTRIES = 200;

const cache = new Map<string, { terminal: any; at: number }>();

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

export async function findTerminalByToken(base44: any, token: string) {
  const clean = String(token || '').trim();
  if (!clean) return null;

  const hit = cache.get(clean);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.terminal;

  const terminal =
    rowsOf(
      await base44.asServiceRole.entities.POSTerminal.filter({ terminal_token: clean })
    )[0] || null;

  if (!terminal) {
    cache.delete(clean);
    return null;
  }
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(clean, { terminal, at: Date.now() });
  return terminal;
}