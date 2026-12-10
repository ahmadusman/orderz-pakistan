// Frontend mirror of base44/shared/availability.ts — pure evaluation for display,
// the weekly grid preview, and live re-evaluation. Server is the source of truth
// (validateOrderAvailability); this is for UI only.

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

import { dayWindows, isWithinWindows } from "./hoursWindows";

function wallParts(tz, instant) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const map = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  let hour = +map.hour;
  if (hour === 24) hour = 0;
  return { year: +map.year, month: +map.month, day: +map.day, hour, minute: +map.minute };
}
function dowOf(y, m, d) { return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
function parseHM(s) {
  if (!s) return null;
  const [h, mi] = s.split(":").map((x) => parseInt(x, 10));
  if (isNaN(h) || isNaN(mi)) return null;
  return h * 60 + mi;
}
function dateStr(y, m, d) { return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }

export function isOpenNow(operatingHours, tz, instant) {
  if (!operatingHours) return { open: false, reason: "Closed" };
  const w = wallParts(tz, instant);
  const dow = dowOf(w.year, w.month, w.day);
  // A day may hold several blocks (lunch, then dinner).
  const windows = dayWindows(operatingHours[DAY_NAMES[dow]]);
  if (!windows.length) return { open: false, reason: "Closed today" };
  const cur = w.hour * 60 + w.minute;
  const open = isWithinWindows(windows, cur);
  return { open, reason: open ? "Open" : "Closed" };
}

export function scheduleActiveAt(schedule, tz, instant) {
  if (!schedule || schedule.is_active === false || !schedule.windows || schedule.windows.length === 0) {
    return { active: true, windowEnd: undefined, nextStart: undefined };
  }
  const w = wallParts(tz, instant);
  const dow = dowOf(w.year, w.month, w.day);
  const cur = w.hour * 60 + w.minute;
  const ds = dateStr(w.year, w.month, w.day);

  if (schedule.exceptions && schedule.exceptions.length) {
    for (const ex of schedule.exceptions) {
      if (ex.date === ds) return ex.available
        ? { active: true, windowEnd: undefined, nextStart: undefined }
        : { active: false, windowEnd: undefined, nextStart: undefined };
    }
  }
  if (schedule.date_range && (schedule.date_range.start || schedule.date_range.end)) {
    if (schedule.date_range.start && ds < schedule.date_range.start) return { active: false, windowEnd: undefined, nextStart: undefined };
    if (schedule.date_range.end && ds > schedule.date_range.end) return { active: false, windowEnd: undefined, nextStart: undefined };
  }
  for (const win of schedule.windows) {
    if (!win.days || !win.days.includes(dow)) continue;
    const s = parseHM(win.start);
    const e = parseHM(win.end);
    if (s == null || e == null) continue;
    const active = e <= s ? cur >= s || cur < e : cur >= s && cur < e;
    if (active) return { active: true, windowEnd: win.end, nextStart: undefined };
  }
  return { active: false, windowEnd: undefined, nextStart: undefined };
}

export function nextScheduleChange(schedule, tz, fromMs, horizonMs = 48 * 60 * 60 * 1000) {
  if (!schedule || !schedule.windows || schedule.windows.length === 0) return null;
  const startActive = scheduleActiveAt(schedule, tz, fromMs).active;
  const step = 60 * 1000;
  for (let t = fromMs + step; t <= fromMs + horizonMs; t += step) {
    if (scheduleActiveAt(schedule, tz, t).active !== startActive) return t;
  }
  return null;
}

export function evaluateAvailability(opts) {
  const { item, category, scheduleItem, scheduleCat, tz = "UTC", operatingHours, pausedUntilMs = null, nowMs = Date.now(), scheduledForMs = null } = opts;
  const effectiveMs = scheduledForMs || nowMs;

  if (item && item.is_available === false) return { available: false, orderable: false, reason: "Hidden — 86'd", behavior: "hide", manual: true };
  if (category && category.is_active === false) return { available: false, orderable: false, reason: "Hidden — category inactive", behavior: "hide" };

  const open = isOpenNow(operatingHours, tz, effectiveMs);
  const paused = !!(pausedUntilMs && pausedUntilMs > effectiveMs);

  if (scheduleCat && scheduleCat.is_active !== false && scheduleCat.windows && scheduleCat.windows.length) {
    const catRes = scheduleActiveAt(scheduleCat, tz, effectiveMs);
    if (!catRes.active) {
      const beh = scheduleCat.out_of_schedule_behavior || "show_unavailable";
      const label = scheduleCat.name || category?.name || "category";
      if (beh === "preorder" && scheduledForMs && scheduleActiveAt(scheduleCat, tz, scheduledForMs).active)
        return { available: true, orderable: true, reason: "Pre-order", behavior: "preorder", scheduleName: label };
      return { available: false, orderable: false, reason: catRes.nextStart ? `Available from ${formatTime12(catRes.nextStart)}` : `Hidden — ${label} outside hours`, behavior: beh, scheduleName: label, nextStart: catRes.nextStart };
    }
  }

  if (scheduleItem && scheduleItem.is_active !== false && scheduleItem.windows && scheduleItem.windows.length) {
    const itemRes = scheduleActiveAt(scheduleItem, tz, effectiveMs);
    const label = scheduleItem.name || item?.name || "item";
    if (!itemRes.active) {
      const beh = scheduleItem.out_of_schedule_behavior || "show_unavailable";
      if (beh === "preorder" && scheduledForMs && scheduleActiveAt(scheduleItem, tz, scheduledForMs).active)
        return { available: true, orderable: true, reason: "Pre-order", behavior: "preorder", scheduleName: label };
      return { available: false, orderable: false, reason: itemRes.nextStart ? `Available from ${formatTime12(itemRes.nextStart)}` : `Hidden — ${label} outside hours`, behavior: beh, scheduleName: label, nextStart: itemRes.nextStart };
    }
    return { available: true, orderable: open.open && !paused, reason: paused ? "Ordering paused" : open.open ? "Available" : "Restaurant closed", behavior: scheduleItem.out_of_schedule_behavior || "show_unavailable", scheduleName: label, windowEnd: itemRes.windowEnd };
  }

  return { available: true, orderable: open.open && !paused, reason: paused ? "Ordering paused" : open.open ? "Available" : "Restaurant closed", behavior: "show_unavailable" };
}

export function formatTime12(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  if (isNaN(h)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m || 0).padStart(2, "0")} ${period}`;
}

// 7 rows (Sun..Sat) × 48 half-hour columns → active boolean per slot, for the weekly grid.
export function weeklyGrid(schedule, tz) {
  if (!schedule || !schedule.windows || schedule.windows.length) return Array.from({ length: 7 }, () => Array(48).fill(false));
  const grid = [];
  // Use a reference Sunday at 00:00 in tz to anchor day-of-week; scan the next 7 days.
  const now = Date.now();
  const w = wallParts(tz, now);
  const dow = dowOf(w.year, w.month, w.day);
  const todayMidnightUtc = Date.UTC(w.year, w.month - 1, w.day);
  const sundayAnchor = todayMidnightUtc - dow * 24 * 3600 * 1000;
  for (let d = 0; d < 7; d++) {
    const row = [];
    for (let s = 0; s < 48; s++) {
      const instant = sundayAnchor + d * 24 * 3600 * 1000 + s * 30 * 60 * 1000;
      row.push(scheduleActiveAt(schedule, tz, instant).active);
    }
    grid.push(row);
  }
  return grid;
}

export function formatNextChange(schedule, tz) {
  if (!schedule || !schedule.windows || !schedule.windows.length) return null;
  const now = Date.now();
  const active = scheduleActiveAt(schedule, tz, now).active;
  const change = nextScheduleChange(schedule, tz, now);
  if (!change) return active ? "Always (within schedule)" : "Not currently scheduled";
  const wp = wallParts(tz, change);
  const t = `${formatTime12(`${String(wp.hour).padStart(2, "0")}:${String(wp.minute).padStart(2, "0")}`)}`;
  return active ? `Available · hides at ${t}` : `Hidden · available at ${t}`;
}