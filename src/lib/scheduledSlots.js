// Scheduled-order slot math, shared by the cart's ScheduledOrderPicker and the
// menu's order-type selector. Both MUST offer the same slots: a "Schedule"
// choice made on the menu is only applied when it can carry a real date/time
// inside the restaurant's own opening hours, in the restaurant's timezone,
// respecting its minimum lead time, slot interval and booking horizon.

export const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n) => String(n).padStart(2, '0');

/** Wall-clock now in the restaurant's timezone. */
export function getNowInTz(timezone) {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value;
    const year = parseInt(get('year'));
    const month = parseInt(get('month')) - 1;
    const day = parseInt(get('day'));
    let hour = parseInt(get('hour'));
    if (hour === 24) hour = 0;
    const minute = parseInt(get('minute'));
    return { year, month, day, hour, minute, dayOfWeek: new Date(year, month, day).getDay() };
  } catch {
    const now = new Date();
    return {
      year: now.getFullYear(), month: now.getMonth(), day: now.getDate(),
      hour: now.getHours(), minute: now.getMinutes(), dayOfWeek: now.getDay(),
    };
  }
}

/** Today's date (YYYY-MM-DD) in the restaurant's timezone. */
export function todayInTz(timezone) {
  const now = getNowInTz(timezone);
  return `${now.year}-${pad(now.month + 1)}-${pad(now.day)}`;
}

/** The bookable dates: today through `maxDaysAhead` days out. */
export function dateOptionsInTz(timezone, maxDaysAhead = 7) {
  const now = getNowInTz(timezone);
  const options = [];
  for (let i = 0; i <= maxDaysAhead; i++) {
    const date = new Date(now.year, now.month, now.day + i);
    const isoDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DAY_LABELS[date.getDay()]}, ${date.getMonth() + 1}/${date.getDate()}`;
    options.push({ value: isoDate, label, dayOfWeek: date.getDay() });
  }
  return options;
}

/**
 * Every slot the restaurant offers on one date: from opening (or, for today,
 * from now + lead time, rounded up to the next interval) until closing. Empty
 * when the restaurant is closed that day.
 */
export function slotsForDate({
  dateValue,
  dayOfWeek,
  operatingHours,
  timezone,
  minLeadTime = 30,
  slotInterval = 30,
  slotCounts = {},
  maxPerSlot = 0,
}) {
  if (!dateValue) return [];
  const day = dayOfWeek ?? new Date(`${dateValue}T00:00:00`).getDay();
  const dayHours = operatingHours?.[DAY_NAMES[day]];
  if (!dayHours || dayHours.is_closed || !dayHours.open || !dayHours.close) return [];

  const [openH, openM] = dayHours.open.split(':').map(Number);
  const [closeH, closeM] = dayHours.close.split(':').map(Number);
  const openingMin = openH * 60 + openM;
  const closingMin = closeH * 60 + closeM;
  if (closingMin <= openingMin) return [];

  const now = getNowInTz(timezone);
  const isToday = dateValue === todayInTz(timezone);

  let earliest = openingMin;
  if (isToday) {
    earliest = Math.max(openingMin, now.hour * 60 + now.minute + minLeadTime);
  }
  if (earliest % slotInterval !== 0) {
    earliest += slotInterval - (earliest % slotInterval);
  }

  const slots = [];
  for (let t = earliest; t < closingMin; t += slotInterval) {
    const timeVal = `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
    const count = slotCounts[timeVal] || 0;
    slots.push({ value: timeVal, isFull: maxPerSlot > 0 && count >= maxPerSlot, count });
  }
  return slots;
}

/** A slot as the ISO instant the order stores (same construction as the picker). */
export function slotToIso(dateValue, timeValue) {
  const [h, min] = timeValue.split(':').map(Number);
  const [y, mo, d] = dateValue.split('-').map(Number);
  return new Date(y, mo - 1, d, h, min, 0, 0).toISOString();
}

/**
 * The first slot the restaurant can actually take: today's remaining slots
 * first, then the following days. Null when nothing is bookable inside the
 * opening hours and booking horizon — the caller must then NOT apply a
 * scheduled selection.
 */
export function findNextScheduledSlot({
  operatingHours,
  timezone = 'UTC',
  minLeadTime = 30,
  maxDaysAhead = 7,
  slotInterval = 30,
} = {}) {
  const horizon = Math.min(Number(maxDaysAhead) || 7, 90);
  const options = dateOptionsInTz(timezone, horizon);
  for (const option of options) {
    const slots = slotsForDate({
      dateValue: option.value,
      dayOfWeek: option.dayOfWeek,
      operatingHours,
      timezone,
      minLeadTime,
      slotInterval,
    });
    if (slots.length > 0) return slotToIso(option.value, slots[0].value);
  }
  return null;
}