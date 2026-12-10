// Frontend mirror of base44/shared/businessDay.ts — pure business-day math so the
// Dashboard "Today" period and the Day End report use ONE definition.

export const DEFAULT_SETTINGS = {
  day_rollover_time: "04:00",
  cash_tolerance_pct: 1,
  cash_tolerance_flat: 200,
  aggregator_rate_pct: 15,
  rider_reconciliation_enabled: false,
};

export function resolveSettings(s) {
  return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

export function parseRollover(time) {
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
export function parseInstant(value) {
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

export function tzOffsetMinutes(tz, instant) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "numeric", hour12: false,
  });
  const map = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  // Intl's hour12:false renders midnight as hour "24" (V8/WebKit). Without this
  // guard Date.UTC(..., 24, ...) rolls to the next day, making the offset 24h
  // wrong — which shifted the whole business-day window a day early whenever
  // the rollover wall time lands on local midnight (e.g. 04:00 in UTC-4).
  const hour = +map.hour === 24 ? 0 : +map.hour;
  const asUTC = Date.UTC(+map.year, +map.month - 1, +map.day, hour, +map.minute, +map.second);
  return Math.round((asUTC - instant) / 60000);
}

export function wallParts(tz, instant) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const map = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  return {
    year: +map.year, month: +map.month, day: +map.day,
    hour: +map.hour === 24 ? 0 : +map.hour, minute: +map.minute,
  };
}

export function localWallToInstant(tz, y, m, d, h, mi) {
  const cand = Date.UTC(y, m - 1, d, h, mi);
  const off = tzOffsetMinutes(tz, cand);
  return cand - off * 60000;
}

export function businessDayWindow(now, tz, rollover) {
  const t = now.getTime();
  const w = wallParts(tz, t);
  const rolloverToday = localWallToInstant(tz, w.year, w.month, w.day, rollover.hour, rollover.minute);
  let start, end;
  if (t >= rolloverToday) {
    start = rolloverToday;
    end = localWallToInstant(tz, w.year, w.month, w.day + 1, rollover.hour, rollover.minute);
  } else {
    start = localWallToInstant(tz, w.year, w.month, w.day - 1, rollover.hour, rollover.minute);
    end = rolloverToday;
  }
  return { start: new Date(start), end: new Date(end) };
}

export function windowFromStart(start, tz, rollover) {
  const w = wallParts(tz, start.getTime());
  const end = localWallToInstant(tz, w.year, w.month, w.day + 1, w.hour, w.minute);
  return { start: new Date(start.getTime()), end: new Date(end) };
}

export function localHour(tz, instant) {
  return wallParts(tz, instant).hour;
}

export function formatMoney(currency, amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency", currency,
      maximumFractionDigits: ["PKR", "JPY", "KRW", "VND", "CLP", "IDR", "PHP"].includes(currency) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDayLabel(start, tz) {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: tz || "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(start));
  } catch {
    return new Date(start).toDateString();
  }
}

export function formatWindow(start, end, tz) {
  const f = (d, opts) => {
    try { return new Intl.DateTimeFormat(undefined, { timeZone: tz || "UTC", ...opts }).format(new Date(d)); }
    catch { return new Date(d).toLocaleString(); }
  };
  return `${f(start, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} → ${f(end, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`;
}