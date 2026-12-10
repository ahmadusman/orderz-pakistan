import React, { useMemo } from 'react';
import { evaluateAvailability, formatNextChange } from '@/lib/availability';
import { Clock, EyeOff, X, CalendarClock } from 'lucide-react';

// Shows an item/category's current availability state + the specific reason +
// the next state change, for the Menu Management list. Display only.
export default function AvailabilityBadge({ item, category, schedules = [], tz = 'UTC', operatingHours, pausedUntilMs, nowMs = Date.now() }) {
  const schedulesById = useMemo(() => {
    const m = new Map();
    for (const s of schedules) m.set(s.id, s);
    return m;
  }, [schedules]);

  const res = useMemo(() => {
    const scheduleItem = item?.schedule_id ? schedulesById.get(item.schedule_id) : null;
    const scheduleCat = category?.schedule_id ? schedulesById.get(category.schedule_id) : null;
    return evaluateAvailability({ item, category, scheduleItem, scheduleCat, tz, operatingHours, pausedUntilMs, nowMs });
  }, [item, category, schedulesById, tz, operatingHours, pausedUntilMs, nowMs]);

  // No schedule at all and available → show nothing (avoid noise).
  const hasSchedule = !!(item?.schedule_id || category?.schedule_id);
  if (res.manual) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
        <X className="w-3 h-3" /> 86'd
      </span>
    );
  }
  if (!res.available) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded" title={res.reason}>
        <Clock className="w-3 h-3" /> {res.reason}
      </span>
    );
  }
  if (hasSchedule) {
    const schedule = (item?.schedule_id ? schedulesById.get(item.schedule_id) : null) || (category?.schedule_id ? schedulesById.get(category.schedule_id) : null);
    const next = schedule ? formatNextChange(schedule, tz) : null;
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700 bg-green-50 px-1.5 py-0.5 rounded" title={next || res.reason}>
        <CalendarClock className="w-3 h-3" /> {next || res.reason}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700 bg-green-50 px-1.5 py-0.5 rounded">
      <EyeOff className="w-3 h-3 opacity-0" /> Available
    </span>
  );
}