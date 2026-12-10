// Store-timezone helpers for template scheduling (client side).
// A scheduled time is a wall-clock choice in the STORE's vendor_timezone, not
// in whatever zone the person scheduling happens to be sitting in.

export function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: String(tz) });
    return true;
  } catch (_) {
    return false;
  }
}

function zonedParts(date, timeZone) {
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
  const parts = {};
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

function tzOffsetMs(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

/** An instant → the "YYYY-MM-DDTHH:mm" value a datetime-local input shows. */
export function toInputValue(date, timeZone) {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const p = zonedParts(d, isValidTimeZone(timeZone) ? timeZone : 'UTC');
  const pad = (n) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** A datetime-local value typed as store-local time → a UTC ISO instant. */
export function inputToUtcIso(value, timeZone) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return '';
  const zone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: 0,
  };
  const guess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
  let ts = guess - tzOffsetMs(new Date(guess), zone);
  ts = guess - tzOffsetMs(new Date(ts), zone);
  return new Date(ts).toISOString();
}

/** Readable date/time in the store's zone, e.g. "Mar 1, 2026, 9:00 AM". */
export function formatInZone(value, timeZone) {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: isValidTimeZone(timeZone) ? timeZone : 'UTC',
    }).format(d);
  } catch (_) {
    return d.toLocaleString();
  }
}