// Seasonal template visibility. Pure, no imports — safe in Deno and Vite.
// Uses vendor-timezone wall-clock date (month/day) so a Ramadan or Canada Day
// template auto-appears and auto-hides in each market's local time, not UTC.

export type SeasonalWindow = { enabled?: boolean; start?: string; end?: string }; // "MM-DD"

function wallMonthDay(tz: string, instant: number): { m: number; d: number } {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    month: "2-digit", day: "2-digit",
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  return { m: parseInt(map.month, 10), d: parseInt(map.day, 10) };
}

function parseMD(s: string): number | null {
  if (!s || !/^\d{2}-\d{2}$/.test(s)) return null;
  const [m, d] = s.split("-").map((x) => parseInt(x, 10));
  return m * 100 + d;
}

// True when the template is in its seasonal window at `now` in `tz`.
// A window with end <= start wraps across the year boundary (e.g. 12-20 → 01-05).
// A window with enabled=false or missing dates is always active (evergreen).
export function isSeasonalWindowActive(window: SeasonalWindow | undefined, tz: string, now: number = Date.now()): boolean {
  if (!window || !window.enabled) return true;
  const start = parseMD(window.start || "");
  const end = parseMD(window.end || "");
  if (start == null || end == null) return true;
  const { m, d } = wallMonthDay(tz, now);
  const cur = m * 100 + d;
  if (start === end) return cur === start;
  if (start < end) return cur >= start && cur <= end;
  // wraps year boundary
  return cur >= start || cur <= end;
}

// The next UTC instant the window flips state, for scheduling/UI hints.
// Returns null for evergreen windows.
export function nextSeasonalTransition(window: SeasonalWindow | undefined, tz: string, now: number = Date.now()): number | null {
  if (!window || !window.enabled) return null;
  const start = parseMD(window.start || "");
  const end = parseMD(window.end || "");
  if (start == null || end == null) return null;
  const candidates = [start, end].map((md) => nextOccurrence(md, tz, now));
  return Math.min(...candidates);
}

function nextOccurrence(md: number, tz: string, now: number): number {
  const targetM = Math.floor(md / 100), targetD = md % 100;
  const dtf = new Intl.DateTimeFormat("en-US", { timeZone: tz || "UTC", year: "numeric" });
  const year = parseInt(dtf.format(now), 10);
  for (const y of [year, year + 1]) {
    const cand = Date.UTC(y, targetM - 1, targetD, 0, 0, 0);
    // crude tz offset approx (good enough for a UI hint; authoritative check
    // happens at display time via isSeasonalWindowActive)
    const off = tzOffsetApprox(tz, cand);
    const instant = cand - off * 60000;
    if (instant > now) return instant;
  }
  return Number.MAX_SAFE_INTEGER;
}

function tzOffsetApprox(tz: string, instant: number): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC", year: "2-digit", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  const asUTC = Date.UTC(+`20${map.year}`, +map.month - 1, +map.day, +map.hour, +map.minute);
  return Math.round((asUTC - instant) / 60000);
}