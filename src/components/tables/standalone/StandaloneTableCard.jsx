import React from 'react';
import { cn } from '@/lib/utils';
import {
  serviceFill, zoneOf, elapsedLabel, elapsedMinutes, elapsedTone,
} from '@/components/tables/floorPlanConfig';

// One table in the standalone grid — a big one-thumb tap target that opens
// the table's actions dialog. Colour carries status only (floorPlanConfig),
// including the derived red "over time" state for tables seated too long.
export default function StandaloneTableCard({ table, order, reservation, currency, onOpen }) {
  const mins = order ? elapsedMinutes(order) : 0;
  const fill = serviceFill(table.status, mins);

  return (
    <button
      onClick={() => onOpen(table)}
      className={cn(
        'min-h-[104px] rounded-2xl border-2 p-3 flex flex-col items-start gap-1 text-left',
        'active:opacity-80 transition flex-none',
        fill.fill, fill.ring, fill.text
      )}
    >
      <div className="flex items-start justify-between w-full gap-2">
        <span className="text-xl font-extrabold leading-tight">{table.table_number}</span>
        <span className={cn('text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0', fill.badge)}>
          {fill.label}
        </span>
      </div>
      <p className="text-xs">
        {table.capacity || 4} seats · {zoneOf(table)}
      </p>
      {order && (
        <p className="text-xs font-semibold">
          Check: {(order.total_amount || 0).toFixed(2)} {currency}
        </p>
      )}
      {order && table.status === 'occupied' && (
        <p className={cn('text-xs font-bold', elapsedTone(mins))}>
          Seated {elapsedLabel(mins)}
        </p>
      )}
      {reservation && (
        <p className="text-xs font-semibold text-sky-700">
          Booked {reservation.time} · {reservation.guests || 2} guests
        </p>
      )}
    </button>
  );
}