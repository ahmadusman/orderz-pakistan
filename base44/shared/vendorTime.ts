// STORE TIMEZONE MATH — every template-schedule datetime is resolved in the
// store's own vendor_timezone, never the server's UTC clock.
//
// apply_at / revert_at are stored as absolute instants, but two things are
// wall-clock decisions and must survive DST:
//   - a value saved without an offset is interpreted as local store time;
//   - a yearly recurrence repeats on the same LOCAL date and time next year
//     (a 9:00 AM Ramadan look stays 9:00 AM).

export function isValidTimeZone(tz: any): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: String(tz) });
    return true;
  } catch (_) {
    return false;
  }
}

/** The wall-clock parts of an instant, as seen in `timeZone`. */
export function zonedParts(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: any = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** The zone's offset from UTC at that instant, in milliseconds. */
export function tzOffsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

/** A wall-clock time in `timeZone` → the matching UTC instant. */
export function zonedToUtc(parts: any, timeZone: string): Date {
  const guess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour || 0,
    parts.minute || 0,
    parts.second || 0
  );
  let ts = guess - tzOffsetMs(new Date(guess), timeZone);
  // Second pass settles the DST boundary cases.
  ts = guess - tzOffsetMs(new Date(ts), timeZone);
  return new Date(ts);
}

/**
 * A stored schedule datetime → instant. Values carrying Z / ±hh:mm are absolute;
 * a naive "2026-03-01T09:00" is the store's local time and is read in `timeZone`.
 */
export function parseScheduleInstant(raw: any, timeZone: string): Date | null {
  const text = String(raw || '').trim();
  if (!text) return null;

  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const exact = new Date(text);
    return isNaN(exact.getTime()) ? null : exact;
  }

  const naive = text.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (naive) {
    return zonedToUtc({
      year: Number(naive[1]),
      month: Number(naive[2]),
      day: Number(naive[3]),
      hour: Number(naive[4]),
      minute: Number(naive[5]),
      second: 0,
    }, timeZone);
  }

  const fallback = new Date(text);
  return isNaN(fallback.getTime()) ? null : fallback;
}

/** Same local date and time, `years` later (Feb 29 falls back to Feb 28). */
export function addYearsInZone(date: Date, years: number, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  const year = p.year + years;
  const lastDay = new Date(Date.UTC(year, p.month, 0)).getUTCDate();
  return zonedToUtc({
    year,
    month: p.month,
    day: Math.min(p.day, lastDay),
    hour: p.hour,
    minute: p.minute,
    second: 0,
  }, timeZone);
}