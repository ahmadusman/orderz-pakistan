// Pure business-day utilities. No imports — safe in both the Deno backend and
// (mirrored) the Vite frontend. A restaurant's "business day" is defined by a
// rollover time-of-day in the vendor's own timezone, NOT the calendar day, so
// an order placed at 01:30 for a 14:00–02:00 venue belongs to the previous
// business day.

export type Rollover = { hour: number; minute: number };
export type DaySettings = {
  day_rollover_time?: string; // "HH:MM"
  cash_tolerance_pct?: number;
  cash_tolerance_flat?: number;
  aggregator_rate_pct?: number;
  rider_reconciliation_enabled?: boolean;
};

export const DEFAULT_SETTINGS: Required<DaySettings> = {
  day_rollover_time: "04:00",
  cash_tolerance_pct: 1,
  cash_tolerance_flat: 200,
  aggregator_rate_pct: 15,
  rider_reconciliation_enabled: false,
};

export function resolveSettings(s?: DaySettings): Required<DaySettings> {
  return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

export function parseRollover(time: string): Rollover {
  const [h, m] = (time || "04:00").split(":").map((x) => parseInt(x, 10));
  return { hour: isNaN(h) ? 4 : h, minute: isNaN(m) ? 0 : m };
}

// Parse a platform timestamp into a UTC-anchored Date. The API serializes
// stored datetimes WITHOUT a UTC designator ("2026-09-24T13:32:36.496000"),
// which the browser then parses as LOCAL wall time — in a Toronto browser an
// order placed minutes ago lands 4 hours "in the future" and drops out of
// every [start, now) window (Today metrics read 0 while money existed). All
// window math goes through this parser so an offset-less value always means
// UTC, exactly like the server that wrote it.
export function parseInstant(value: Date | string | null | undefined): Date {
  if (value instanceof Date) return value;
  if (value === null || value === undefined) return new Date(NaN);
  const s = String(value);
  // Carries its own offset (…Z or ±hh:mm) — parse as-is.
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s);
  // Offset-less datetime: the platform stores UTC — restore the designator.
  if (s.includes("T")) return new Date(`${s}Z`);
  // Date-only strings are UTC by spec already.
  return new Date(s);
}

// Offset (minutes) of `tz` at `instant`. Negative when the zone is behind UTC.
export function tzOffsetMinutes(tz: string, instant: number): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "numeric", hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  // Intl's hour12:false renders midnight as hour "24" (V8/WebKit). Without this
  // guard Date.UTC(..., 24, ...) rolls to the next day, making the offset 24h
  // wrong — which shifted the whole business-day window a day early whenever
  // the rollover wall time lands on local midnight (e.g. 04:00 in UTC-4).
  const hour = +map.hour === 24 ? 0 : +map.hour;
  const asUTC = Date.UTC(+map.year, +map.month - 1, +map.day, hour, +map.minute, +map.second);
  return Math.round((asUTC - instant) / 60000);
}

export function wallParts(tz: string, instant: number) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  return {
    year: +map.year, month: +map.month, day: +map.day,
    hour: +map.hour === 24 ? 0 : +map.hour, minute: +map.minute,
  };
}

// Convert a vendor-local wall time to a UTC instant (DST-aware, one pass).
export function localWallToInstant(tz: string, y: number, m: number, d: number, h: number, mi: number): number {
  const cand = Date.UTC(y, m - 1, d, h, mi);
  const off = tzOffsetMinutes(tz, cand);
  return cand - off * 60000;
}

export type DayWindow = { start: Date; end: Date };

// The business day containing `now`, per the vendor rollover time + timezone.
export function businessDayWindow(now: Date, tz: string, rollover: Rollover): DayWindow {
  const t = now.getTime();
  const w = wallParts(tz, t);
  const rolloverToday = localWallToInstant(tz, w.year, w.month, w.day, rollover.hour, rollover.minute);
  let start: number;
  let end: number;
  if (t >= rolloverToday) {
    start = rolloverToday;
    end = localWallToInstant(tz, w.year, w.month, w.day + 1, rollover.hour, rollover.minute);
  } else {
    start = localWallToInstant(tz, w.year, w.month, w.day - 1, rollover.hour, rollover.minute);
    end = rolloverToday;
  }
  return { start: new Date(start), end: new Date(end) };
}

// A business-day window anchored at a specific UTC start instant (used for
// history lookups and the "same weekday last week" comparison).
export function windowFromStart(start: Date, tz: string, rollover: Rollover): DayWindow {
  const w = wallParts(tz, start.getTime());
  const end = localWallToInstant(tz, w.year, w.month, w.day + 1, w.hour, w.minute);
  return { start: new Date(start.getTime()), end: new Date(end) };
}

export function localHour(tz: string, instant: number): number {
  return wallParts(tz, instant).hour;
}

export function formatMoney(currency: string, amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency", currency, maximumFractionDigits: currency === "PKR" || currency === "JPY" || currency === "KRW" || currency === "VND" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}