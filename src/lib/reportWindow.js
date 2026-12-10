// Business-day-aware date ranges for the Reports dashboard. Reports previously
// used calendar days, so an order placed at 01:30 landed on a different day
// than on Day End / the dashboard for the same trade. Both presets and custom
// ranges now map to the vendor's rollover-aware business-day windows — one
// definition everywhere.

import { businessDayWindow, localWallToInstant, parseRollover } from '@/lib/businessDay';

export function reportWindow({ now = new Date(), tz = 'UTC', rolloverTime = '04:00', days, customStart, customEnd }) {
  const rollover = parseRollover(rolloverTime);

  // Custom range: date D spans D's rollover → the next day's rollover in the
  // VENDOR's timezone (parsed from date parts, so the browser's timezone —
  // which may differ from the vendor's — never shifts the boundary).
  if (customStart && customEnd) {
    const [sy, sm, sd] = String(customStart).split('-').map(Number);
    const [ey, em, ed] = String(customEnd).split('-').map(Number);
    return {
      start: new Date(localWallToInstant(tz, sy, sm, sd, rollover.hour, rollover.minute)),
      end: new Date(localWallToInstant(tz, ey, em, ed + 1, rollover.hour, rollover.minute)),
    };
  }

  // Preset: the current business day plus the previous N−1 business days.
  const cur = businessDayWindow(now, tz, rollover);
  const n = Math.max(1, Number(days) || 30);
  return {
    start: new Date(cur.start.getTime() - (n - 1) * 86400000),
    end: cur.end,
  };
}