import React, { useMemo } from "react";
import { Clock } from "lucide-react";
import { formatTime12 } from "@/lib/availability";
import { dayWindows, windowContains, toMinutes } from "@/lib/hoursWindows";

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function wallNow(tz) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz || "UTC", weekday: "long", hour: "2-digit", minute: "2-digit", hour12: false });
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
    let hour = parseInt(p.hour, 10);
    if (hour === 24) hour = 0;
    return { dayName: (p.weekday || "").toLowerCase(), cur: hour * 60 + (parseInt(p.minute, 10) || 0) };
  } catch {
    const now = new Date();
    return { dayName: DAY_NAMES[now.getDay()], cur: now.getHours() * 60 + now.getMinutes() };
  }
}

// Live store operating-window text derived from the STORE's own weekly
// operating hours (never an aggregate of section schedules): "Open until X"
// when open, "Opens today / Reopens today / Opens <Day> at X" when closed.
// A day may hold several blocks (lunch, then dinner) — see lib/hoursWindows.
function computeWindow(profile) {
  const now = new Date();
  const pausedUntil = profile?.orders_paused_until ? new Date(profile.orders_paused_until) : null;
  if (pausedUntil && pausedUntil > now) return { open: false, text: "Ordering paused" };

  const hours = profile?.vendor_operating_hours;
  if (!hours) return null;
  const { dayName, cur } = wallNow(profile?.vendor_timezone);
  const today = dayWindows(hours[dayName]);

  const current = today.find((w) => windowContains(w, cur));
  if (current) return { open: true, text: `Open until ${formatTime12(current.close)}` };

  const laterToday = today.find((w) => {
    const start = toMinutes(w.open);
    return start != null && start > cur;
  });
  if (laterToday) {
    const alreadyServed = today.some((w) => {
      const end = toMinutes(w.close);
      return end != null && end > toMinutes(w.open) && end <= cur;
    });
    return {
      open: false,
      text: `${alreadyServed ? "Reopens" : "Opens"} today at ${formatTime12(laterToday.open)}`,
    };
  }

  // Closed for the rest of today — find the next open day within the week.
  const dow = DAY_NAMES.indexOf(dayName);
  for (let i = 1; i <= 7; i++) {
    const next = dayWindows(hours[DAY_NAMES[(dow + i) % 7]]);
    if (next.length && toMinutes(next[0].open) != null) {
      return { open: false, text: `Opens ${i === 1 ? "tomorrow" : DAY_FULL[(dow + i) % 7]} at ${formatTime12(next[0].open)}` };
    }
  }
  return { open: false, text: "Closed" };
}

export default function OperatingWindowBadge({ profile, className = "" }) {
  const status = useMemo(
    () => computeWindow(profile),
    [profile?.vendor_operating_hours, profile?.vendor_timezone, profile?.orders_paused_until]
  );
  if (!status) return null;
  return (
    <div className={`flex items-center gap-1 text-sm text-gray-500 ${className}`}>
      <Clock className="h-4 w-4 shrink-0 text-gray-500" />
      <span className={status.open ? "font-medium text-green-600" : "font-medium text-red-600"}>{status.text}</span>
    </div>
  );
}