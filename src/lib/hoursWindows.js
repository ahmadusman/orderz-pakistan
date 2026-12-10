// Store hours support more than one block per day (a restaurant that closes
// between lunch and dinner, etc).
//
// Stored per day on PublicVendorProfile.vendor_operating_hours:
//   { monday: { open: '10:00', close: '12:00', is_closed: false,
//               windows: [{ open: '10:00', close: '12:00' },
//                         { open: '14:00', close: '20:00' }] } }
//
// `open`/`close` mirror the FIRST block so older consumers keep working.
// Every hours reader should call dayWindows() instead of reading open/close
// directly, so a day with several blocks is evaluated correctly.
// (Server mirror: base44/shared/hoursWindows.ts — keep the two in step.)

export function dayWindows(entry) {
  if (!entry || entry.is_closed) return [];
  const list = Array.isArray(entry.windows) ? entry.windows : [];
  const blocks = list
    .filter((w) => w && w.open && w.close)
    .map((w) => ({ open: w.open, close: w.close }));
  if (blocks.length) return blocks;
  return entry.open && entry.close ? [{ open: entry.open, close: entry.close }] : [];
}

export function toMinutes(time) {
  const [h, m] = String(time || '').split(':').map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (m || 0);
}

// A block whose end <= start crosses midnight (22:00 – 02:00).
export function windowContains(win, minutes) {
  const start = toMinutes(win?.open);
  const end = toMinutes(win?.close);
  if (start == null || end == null) return false;
  return end <= start ? minutes >= start || minutes < end : minutes >= start && minutes < end;
}

export function isWithinWindows(windows, minutes) {
  return (windows || []).some((win) => windowContains(win, minutes));
}

// The block currently covering `minutes`, if any (for "open until X").
export function activeWindow(windows, minutes) {
  return (windows || []).find((win) => windowContains(win, minutes)) || null;
}

// "10:00 AM – 12:00 PM, 2:00 PM – 8:00 PM"
export function windowsLabel(entry, format) {
  const fmt = typeof format === 'function' ? format : (t) => t;
  return dayWindows(entry)
    .map((w) => `${fmt(w.open)} – ${fmt(w.close)}`)
    .join(', ');
}