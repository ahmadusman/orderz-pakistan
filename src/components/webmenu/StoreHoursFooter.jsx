import React from 'react';
import { Clock } from 'lucide-react';
import { windowsLabel } from '@/lib/hoursWindows';

const DAYS = [
  { key: 'monday', label: 'Mon' },
  { key: 'tuesday', label: 'Tue' },
  { key: 'wednesday', label: 'Wed' },
  { key: 'thursday', label: 'Thu' },
  { key: 'friday', label: 'Fri' },
  { key: 'saturday', label: 'Sat' },
  { key: 'sunday', label: 'Sun' },
];

function todayKey() {
  return [
    'sunday', 'monday', 'tuesday', 'wednesday',
    'thursday', 'friday', 'saturday',
  ][new Date().getDay()];
}

export default function StoreHoursFooter({ operatingHours }) {
  if (!operatingHours || typeof operatingHours !== 'object') return null;

  const today = todayKey();

  return (
    <div className="w-full sm:w-auto">
      <div className="flex items-center gap-2 mb-3 justify-center sm:justify-start">
        <Clock className="w-4 h-4 text-gray-700" />
        <p className="font-bold text-gray-900 text-sm">Store Hours</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-6 gap-y-1.5 text-sm">
        {DAYS.map((d) => {
          const entry = operatingHours[d.key];
          const isToday = d.key === today;
          const text = windowsLabel(entry);
          const closed = !text;
          return (
            <div
              key={d.key}
              className={`flex items-center justify-between gap-3 px-2 py-0.5 rounded-md ${
                isToday ? 'bg-gray-900 text-white' : 'text-gray-600'
              }`}
            >
              <span className={`font-medium ${isToday ? '' : 'text-gray-500'}`}>{d.label}</span>
              <span className={`text-right ${isToday ? 'text-white' : closed ? 'text-gray-400 italic' : 'text-gray-800'}`}>
                {closed ? 'Closed' : text}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}