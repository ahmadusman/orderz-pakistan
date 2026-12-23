// Frontend copy of the phone rule in base44/shared/customerIdentity.ts.
//
// A phone is a credit customer's identity, but it gets typed in every shape
// there is: "0300 1234567" at the till, "+92 300 1234567" in the dashboard,
// "0300-1234567" in a WhatsApp chat. Comparing raw strings opens a SECOND book
// for the same person, so every screen compares through here. Keep this in step
// with the server module — the server stays the authority for matching.

/**
 * The comparable form of a phone number: digits only, with a Pakistani country
 * code folded into the local spelling so `+92 300 1234567`,
 * `0092 300 1234567`, `923001234567` and `03001234567` all become
 * `03001234567`. Numbers that are not Pakistani keep their digits as typed.
 */
export function normalizePhone(phone) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0092')) digits = digits.slice(4);
  else if (digits.startsWith('92') && digits.length >= 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('3')) return `0${digits}`;
  return digits;
}