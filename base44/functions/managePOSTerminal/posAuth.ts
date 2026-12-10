// Terminal-token minting and PIN hashing for the POS terminal flow.
//
// Pure helpers with no entity access, kept out of entry.ts so the handler file
// stays within the platform's edit limit. NOTE on naming: this token generator
// is deliberately NOT the shared order-token generator (orderToken.ts) — a
// same-named declaration would shadow the generateToken import and silently
// break POS order numbering (tk.full_token -> undefined).

export function generateTerminalToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += chars[Math.floor(Math.random() * chars.length)];
  }
  return raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8, 12);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(pin + salt);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}