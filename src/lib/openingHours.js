// Vendor opening hours, shared by every surface that shows "today's hours" and
// an Open now / Closed state. Hours are evaluated in the VENDOR's timezone so a
// customer in another country never sees the wrong day highlighted.
//
// Stored shape (PublicVendorProfile.vendor_operating_hours) — a day may hold
// several blocks (lunch service, then dinner service):
//   { monday: { open: '10:00', close: '12:00', is_closed: false,
//               windows: [{ open: '10:00', close: '12:00' },
//                         { open: '14:00', close: '20:00' }] }, ... }
// `open`/`close` mirror the first block; dayWindows() is the read path.

import { dayWindows, isWithinWindows, toMinutes, windowsLabel } from './hoursWindows';

const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "14:30" -> "2:30 PM"
export function formatHour(time) {
  if (!time || typeof time !== 'string') return '';
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h)) return time;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, '0')} ${ampm}`;
}

// Today's index + minutes-since-midnight, resolved in the vendor's timezone.
function nowInZone(timezone) {
  const now = new Date();
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC', weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
    let hour = parseInt(parts.hour, 10);
    if (hour === 24) hour = 0;
    const index = DAY_KEYS.indexOf((parts.weekday || '').toLowerCase());
    return {
      index: index < 0 ? now.getDay() : index,
      minutes: hour * 60 + (parseInt(parts.minute, 10) || 0),
    };
  } catch {
    return { index: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
  }
}

/**
 * @returns {{
 *   hasHours: boolean, openNow: boolean, todayKey: string,
 *   todayLabel: string, todayText: string,
 *   days: Array<{ key, label, isToday, isClosed, text, open, close, windows }>
 * }}
 */
export function getOpeningHours(operatingHours, timezone) {
  const hours = operatingHours && typeof operatingHours === 'object' ? operatingHours : null;
  const { index, minutes } = nowInZone(timezone);
  const todayKey = DAY_KEYS[index];

  const days = DAY_KEYS.map((key, i) => {
    const windows = dayWindows(hours?.[key]);
    return {
      key,
      label: DAY_LABELS[i],
      isToday: i === index,
      isClosed: windows.length === 0,
      open: windows[0]?.open || '',
      close: windows[0]?.close || '',
      windows,
      text: windows.length === 0 ? 'Closed' : windowsLabel(hours[key], formatHour),
    };
  });

  let openNow = hours ? isWithinWindows(dayWindows(hours[todayKey]), minutes) : false;

  // After midnight a block from yesterday that crosses midnight still counts.
  if (hours && !openNow) {
    const yesterday = dayWindows(hours[DAY_KEYS[(index + 6) % 7]]);
    openNow = yesterday.some((win) => {
      const openMin = toMinutes(win.open);
      const closeMin = toMinutes(win.close);
      return openMin != null && closeMin != null && closeMin < openMin && minutes < closeMin;
    });
  }

  const todayRow = days[index];
  return {
    hasHours: !!hours && days.some((d) => !d.isClosed),
    openNow,
    todayKey,
    todayLabel: todayRow.label,
    todayText: todayRow.text,
    days,
  };
}