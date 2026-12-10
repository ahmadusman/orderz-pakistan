// Multi-block store hours — server mirror of src/lib/hoursWindows.js.
//
// A day may hold several blocks (lunch service, then dinner service):
//   { monday: { open: '10:00', close: '12:00', is_closed: false,
//               windows: [{ open: '10:00', close: '12:00' },
//                         { open: '14:00', close: '20:00' }] } }
// `open`/`close` mirror the first block. Read through dayWindows() so a
// multi-block day evaluates correctly. Keep in step with the client file.

export interface HoursBlock {
  open: string;
  close: string;
}

export function dayWindows(entry: any): HoursBlock[] {
  if (!entry || entry.is_closed) return [];
  const list = Array.isArray(entry.windows) ? entry.windows : [];
  const blocks = list
    .filter((w: any) => w && w.open && w.close)
    .map((w: any) => ({ open: String(w.open), close: String(w.close) }));
  if (blocks.length) return blocks;
  return entry.open && entry.close ? [{ open: String(entry.open), close: String(entry.close) }] : [];
}

export function toMinutes(time?: string): number | null {
  if (!time) return null;
  const [h, m] = String(time).split(":").map((x) => parseInt(x, 10));
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

export function windowContains(win: HoursBlock | null | undefined, minutes: number): boolean {
  const start = toMinutes(win?.open);
  const end = toMinutes(win?.close);
  if (start == null || end == null) return false;
  return end <= start ? minutes >= start || minutes < end : minutes >= start && minutes < end;
}

export function isWithinWindows(windows: HoursBlock[] | null | undefined, minutes: number): boolean {
  return (windows || []).some((win) => windowContains(win, minutes));
}