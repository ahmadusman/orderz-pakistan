// CUSTOMER UDHAAR PIN — hashing only.
//
// The PIN is never stored, logged, echoed or returned: it is turned into a
// PBKDF2-SHA256 hash with a per-customer random salt and only the hash + salt
// reach the database. Verification recomputes the hash and compares it in
// constant time, so a wrong PIN takes the same work as a right one.
//
// WHAT ACTUALLY PROTECTS THE PIN: a 4-6 digit PIN has tiny entropy, so no KDF
// makes an offline guess of a stolen hash expensive enough. The real controls
// are the server-side attempt limits in udhaarAuth.ts (three tries per
// authorization, five consecutive misses locking the customer out for 15
// minutes) and the fact that the PIN is only ever accepted from the customer's
// own display session. The KDF exists so a database leak does not hand over the
// PIN in usable form for the customer's other accounts.

// 100,000 is the MAXIMUM this runtime's WebCrypto accepts — asking for more
// throws "iteration counts above 100000 are not supported", which silently
// broke every PIN save. Do not raise it without checking the runtime cap.
const ITERATIONS = 100_000;
const KEY_BITS = 256;
const SALT_BYTES = 16;

/** A PIN is 4-6 digits. Nothing else is ever accepted. */
export function isValidPin(pin: unknown): boolean {
  return /^\d{4,6}$/.test(String(pin ?? '').trim());
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex: string): Uint8Array {
  const clean = String(hex || '').replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** A fresh per-customer salt (hex). */
export function newPinSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(pin ?? '')),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(salt), iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    KEY_BITS
  );
  return toHex(new Uint8Array(bits));
}

/** Constant-time comparison of two hex digests. */
function digestsEqual(a: string, b: string): boolean {
  const left = String(a || '').toLowerCase();
  const right = String(b || '').toLowerCase();
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

/** True only when the PIN hashes to the stored digest. */
export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!isValidPin(pin) || !salt || !expectedHash) return false;
  const computed = await hashPin(pin, salt);
  return digestsEqual(computed, expectedHash);
}