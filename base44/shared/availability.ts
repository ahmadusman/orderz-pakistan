// Menu availability scheduling — pure evaluation engine.
//
// This is the SERVER-SIDE source of truth. The customer menu and the checkout
// flow may evaluate client-side for display, but a backend function calls into
// this module to reject any order for an item outside its window.
//
// All evaluation uses the vendor's configured timezone. Never server local.
// Windows whose end <= start cross midnight (22:00-03:00 stays active at 01:30).
//
// Precedence (most restrictive wins, stop at first that hides):
//   1. Manual out-of-stock / 86'd      (item.is_available === false / category.is_active === false)
//   2. Restaurant closed               (operating hours)
//   3. Ordering paused                  (vendor pause)
//   4. Category schedule
//   5. Item schedule

import { dayWindows, isWithinWindows } from "./hoursWindows.ts";

export interface AvailabilityWindow {
  days?: number[];
  start?: string;
  end?: string;
}

export interface AvailabilitySchedule {
  name?: string;
  windows?: AvailabilityWindow[];
  date_range?: { start?: string; end?: string };
  exceptions?: { date: string; available: boolean }[];
  out_of_schedule_behavior?: "hide" | "show_unavailable" | "preorder";
  is_active?: boolean;
}

export interface EvaluateOptions {
  item?: any;
  category?: any;
  scheduleItem?: AvailabilitySchedule | null;
  scheduleCat?: AvailabilitySchedule | null;
  tz?: string;
  operatingHours?: any;
  pausedUntilMs?: number | null;
  nowMs?: number;
  scheduledForMs?: number | null;
}

export interface AvailabilityResult {
  available: boolean;      // item is available by schedule + manual state (ignores store open/pause)
  orderable: boolean;     // available AND store open AND not paused (for "right now")
  reason: string;         // specific, human-facing reason
  behavior: "hide" | "show_unavailable" | "preorder";
  manual?: boolean;
  scheduleName?: string;
  nextStart?: string;      // HH:MM of next window start (display)
  windowEnd?: string;     // HH:MM of current window end (display: "hides at X")
}

function wallParts(tz: string, instant: number) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const map: any = {};
  for (const p of dtf.formatToParts(instant)) map[p.type] = p.value;
  let hour = +map.hour;
  if (hour === 24) hour = 0;
  return { year: +map.year, month: +map.month, day: +map.day, hour, minute: +map.minute };
}

function dowOf(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function parseHM(s?: string): number | null {
  if (!s) return null;
  const parts = s.split(":");
  const h = parseInt(parts[0], 10);
  const mi = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(mi)) return null;
  return h * 60 + mi;
}

function dateStr(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function isOpenNow(operatingHours: any, tz: string, instant: number): { open: boolean; reason: string } {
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

export function scheduleActiveAt(schedule: AvailabilitySchedule | null | undefined, tz: string, instant: number) {
  if (!schedule || schedule.is_active === false || !schedule.windows || schedule.windows.length === 0) {
    return { active: true, windowEnd: undefined as string | undefined, nextStart: undefined as string | undefined };
  }
  const w = wallParts(tz, instant);
  const dow = dowOf(w.year, w.month, w.day);
  const cur = w.hour * 60 + w.minute;
  const ds = dateStr(w.year, w.month, w.day);

  // Exceptions override the recurring pattern.
  if (schedule.exceptions && schedule.exceptions.length) {
    for (const ex of schedule.exceptions) {
      if (ex.date === ds) {
        return ex.available
          ? { active: true, windowEnd: undefined, nextStart: undefined }
          : { active: false, windowEnd: undefined, nextStart: undefined };
      }
    }
  }

  // Seasonal date range.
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

// Next time the schedule's active state changes from `fromActive`, within horizonMs.
// Used for "Available · hides at 11:00" style display. Client-side only.
export function nextScheduleChange(schedule: AvailabilitySchedule | null | undefined, tz: string, fromMs: number, horizonMs = 48 * 60 * 60 * 1000) {
  if (!schedule || !schedule.windows || schedule.windows.length === 0) return null;
  const startActive = scheduleActiveAt(schedule, tz, fromMs).active;
  const step = 60 * 1000;
  for (let t = fromMs + step; t <= fromMs + horizonMs; t += step) {
    if (scheduleActiveAt(schedule, tz, t).active !== startActive) return t;
  }
  return null;
}

export function evaluateAvailability(opts: EvaluateOptions): AvailabilityResult {
  const { item, category, scheduleItem, scheduleCat, tz = "UTC", operatingHours, pausedUntilMs = null, nowMs = Date.now(), scheduledForMs = null } = opts;
  const effectiveMs = scheduledForMs || nowMs;

  // 1. Manual out-of-stock / 86'd — always wins.
  if (item && item.is_available === false) {
    return { available: false, orderable: false, reason: "Hidden — 86'd", behavior: "hide", manual: true };
  }
  if (category && category.is_active === false) {
    return { available: false, orderable: false, reason: "Hidden — category inactive", behavior: "hide" };
  }

  // 2/3. Store open + pause (affects orderability "right now", not schedule availability).
  const open = isOpenNow(operatingHours, tz, effectiveMs);
  const paused = !!(pausedUntilMs && pausedUntilMs > effectiveMs);

  // 4. Category schedule.
  if (scheduleCat && scheduleCat.is_active !== false && scheduleCat.windows && scheduleCat.windows.length) {
    const catRes = scheduleActiveAt(scheduleCat, tz, effectiveMs);
    if (!catRes.active) {
      const beh = scheduleCat.out_of_schedule_behavior || "show_unavailable";
      const label = scheduleCat.name || category?.name || "category";
      if (beh === "preorder" && scheduledForMs) {
        const atScheduled = scheduleActiveAt(scheduleCat, tz, scheduledForMs);
        if (atScheduled.active) return { available: true, orderable: true, reason: "Pre-order", behavior: "preorder", scheduleName: label };
      }
      return {
        available: false,
        orderable: false,
        reason: catRes.nextStart ? `Available from ${catRes.nextStart}` : `Hidden — ${label} outside hours`,
        behavior: beh,
        scheduleName: label,
        nextStart: catRes.nextStart,
      };
    }
  }

  // 5. Item schedule.
  if (scheduleItem && scheduleItem.is_active !== false && scheduleItem.windows && scheduleItem.windows.length) {
    const itemRes = scheduleActiveAt(scheduleItem, tz, effectiveMs);
    const label = scheduleItem.name || item?.name || "item";
    if (!itemRes.active) {
      const beh = scheduleItem.out_of_schedule_behavior || "show_unavailable";
      if (beh === "preorder" && scheduledForMs) {
        const atScheduled = scheduleActiveAt(scheduleItem, tz, scheduledForMs);
        if (atScheduled.active) return { available: true, orderable: true, reason: "Pre-order", behavior: "preorder", scheduleName: label };
      }
      return {
        available: false,
        orderable: false,
        reason: itemRes.nextStart ? `Available from ${itemRes.nextStart}` : `Hidden — ${label} outside hours`,
        behavior: beh,
        scheduleName: label,
        nextStart: itemRes.nextStart,
      };
    }
    return {
      available: true,
      orderable: open.open && !paused,
      reason: paused ? "Ordering paused" : open.open ? "Available" : "Restaurant closed",
      behavior: scheduleItem.out_of_schedule_behavior || "show_unavailable",
      scheduleName: label,
      windowEnd: itemRes.windowEnd,
    };
  }

  // No item schedule — available by default; orderable depends on open/pause.
  return {
    available: true,
    orderable: open.open && !paused,
    reason: paused ? "Ordering paused" : open.open ? "Available" : "Restaurant closed",
    behavior: "show_unavailable",
  };
}