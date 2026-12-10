// Tableside (QR) guest auth, shared by managePOSTerminal actions. Four layers:
//   1. Per-table QR secret — minted at QR generation, stored raw (vendor-only
//      via Table RLS, never in public projections) plus a SHA-256 hash. Knowing
//      a vendor id or table id grants nothing; the secret lives in the printed QR.
//   2. Signed guest session token — issued on scan, scoped to one table and
//      the open check it joined, short-lived, refreshed by activity. A token
//      read out of a browser cannot be replayed on another table or check.
//   3. Guest-line ownership — lines a guest session added carry its session id,
//      so amendments can be restricted to a guest's own not-yet-fired lines.
//   4. Session epoch — a counter on the Table, stamped into every token. It is
//      bumped when the table's live check is PAID and when staff free the
//      table, so every outstanding guest session for that party dies at once:
//      a stale browser tab cannot resume ordering or re-occupy anything.
//
// The session token is HMAC-signed with the table's own qr_token_hash as the
// key: verifying needs only the table record, and regenerating a table's QR
// (new hash) invalidates every outstanding guest session for that table at once.

export const GUEST_SESSION_TTL_MS = 4 * 60 * 60 * 1000; // one long meal
// A scanned table with no open check and no activity for this long is free
// again. Tables with a check (current_order_id) never auto-free — staff only.
export const ABANDONED_TABLE_MS = 30 * 60 * 1000;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateQrToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashQrToken(token: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(token)));
}

async function hmacHex(key: string, msg: string): Promise<string> {
  const keyObj = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return toHex(await crypto.subtle.sign("HMAC", keyObj, enc.encode(msg)));
}

// Token payload: `${table_id}.${session_id}.${check_id}.${exp}.${epoch}.${hmac}`
// check_id is empty while the session has not seen/created a check; epoch is
// the table's guest_session_epoch at signing time.
export async function signGuestSession(
  qrTokenHash: string,
  p: { table_id: string; session_id: string; check_id: string | null; epoch: number }
): Promise<{ token: string; exp: number }> {
  const exp = Date.now() + GUEST_SESSION_TTL_MS;
  const epoch = p.epoch || 0;
  const payload = `${p.table_id}.${p.session_id}.${p.check_id || ""}.${exp}.${epoch}`;
  const sig = await hmacHex(qrTokenHash, payload);
  return { token: `${payload}.${sig}`, exp };
}

export function parseGuestSession(token: string) {
  const parts = (token || "").split(".");
  if (parts.length !== 6) return null;
  return {
    table_id: parts[0],
    session_id: parts[1],
    check_id: parts[2] || null,
    exp: Number(parts[3]) || 0,
    epoch: Number(parts[4]) || 0,
    sig: parts[5],
  };
}

// Session classification against the table record.
//   'valid'   — a live session (signature + expiry + epoch all pass).
//   'stale'   — the signature still matches this table, but the token predates
//               the table's current session epoch: the party's check was paid
//               or staff freed the table. The party is over — the session must
//               NOT be silently re-issued to an old browser tab.
//   'expired' — the TTL passed; the guest may simply scan again.
//   'invalid' — garbage, wrong table, or a rotated QR hash.
export async function classifyGuestSession(token: string, table: any) {
  const parsed = parseGuestSession(token);
  if (!parsed || !table || !table.qr_token_hash) return { status: "invalid" as const };
  if (parsed.table_id !== table.id) return { status: "invalid" as const };
  if (parsed.exp < Date.now()) return { status: "expired" as const };
  const payload = `${parsed.table_id}.${parsed.session_id}.${parsed.check_id || ""}.${parsed.exp}.${parsed.epoch}`;
  const expected = await hmacHex(table.qr_token_hash, payload);
  if (expected.length !== parsed.sig.length) return { status: "invalid" as const };
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ parsed.sig.charCodeAt(i);
  }
  if (diff !== 0) return { status: "invalid" as const };
  if ((table.guest_session_epoch || 0) !== parsed.epoch) return { status: "stale" as const };
  return { status: "valid" as const, session: parsed };
}

// Verifies a guest session against its table. Returns the parsed session or
// null (stale, expired, wrong table, bad signature, or rotated QR hash).
export async function verifyGuestSession(token: string, table: any) {
  const r = await classifyGuestSession(token, table);
  return r.status === "valid" ? (r as any).session : null;
}

// Abandoned scan: occupied only because a guest scanned (has a ping), no open
// check pointer, and no guest activity for 30 minutes → free. Manual "occupied"
// set by staff (no ping ever recorded) is never auto-freed, and a table with a
// check is a real party — only staff clear those.
export function isAbandonedGuestTable(table: any, now = Date.now()): boolean {
  if (!table || table.status !== "occupied") return false;
  if (table.current_order_id) return false;
  if (!table.last_guest_ping) return false;
  const ping = Date.parse(table.last_guest_ping);
  if (Number.isNaN(ping)) return false;
  return now - ping > ABANDONED_TABLE_MS;
}