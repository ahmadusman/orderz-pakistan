import React from 'react';
import { Receipt } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  tableBox, shapeClass, serviceFill, readableOn, chairLayout, chairSizePct,
  elapsedLabel, elapsedMinutes, elapsedTone, DANGER_MIN,
} from '@/components/tables/floorPlanConfig';

// Texture cue for out-of-service (cleaning) tables — readable without colour.
const CLEANING_STRIPES =
  'repeating-linear-gradient(45deg, rgba(100,116,139,.35) 0 5px, rgba(100,116,139,0) 5px 10px)';

// Chairs are derived from the stored seat count — never stored separately.
// They sit centred on the table edge, scale with the table, and stay muted:
// they make the shape recognisable, the table carries the information.
function Chairs({ table }) {
  const sizePct = chairSizePct(table);
  return (
    <div className="absolute inset-0 pointer-events-none">
      {chairLayout(table).map((p, i) => (
        <span
          key={i}
          className="absolute rounded-[4px] bg-slate-200 border border-slate-400 shadow-sm"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            height: `${sizePct}%`,
            aspectRatio: '1',
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}
    </div>
  );
}

// One table at its floor-plan position. Colour carries table status only; a
// booking is a dashed border plus a time badge so it can co-exist with any
// status. Non-colour cues everywhere: dashes for booked, stripes for cleaning,
// a thick pulsing border for over time — read at speed in bad light.
export default function FloorPlanTableNode({
  table,
  order,
  reservation,
  brandColor,
  now = Date.now(),
  onTap,
  onPointerDown,
  onResizeStart,
  selected = false,
  editable = false,
}) {
  const box = tableBox(table);
  const occupied = table.status === 'occupied';
  const needsBill = table.status === 'needs_bill';
  const mins = (occupied || needsBill) && order ? elapsedMinutes(order, now) : 0;
  const overtime = occupied && mins >= DANGER_MIN;
  const fill = serviceFill(table.status, mins);
  const booked = !!reservation || table.status === 'reserved';

  // Seated tables fill with the vendor's brand colour (contrast-checked
  // text); the derived red "over time" state always wins the eye over brand.
  const brandStyle =
    occupied && !overtime && brandColor
      ? { backgroundColor: brandColor, borderColor: brandColor, color: readableOn(brandColor) }
      : fill.stripes
        ? { backgroundImage: CLEANING_STRIPES }
        : undefined;

  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-1/2 touch-none"
      style={{
        left: `${table.x}%`,
        top: `${table.y}%`,
        width: `${box.w}%`,
        height: `${box.h}%`,
        transform: `translate(-50%, -50%) rotate(${table.rotation || 0}deg)`,
      }}
    >
      <Chairs table={table} />

      {/* Booking time badge — counter-rotated so it stays upright on angled
          tables. Text cue, never a fill colour. */}
      {reservation?.time && (
        <span
          className="absolute left-1/2 bg-sky-600 text-white text-[10px] font-bold px-1.5 rounded-full shadow z-10"
          style={{
            top: '-6%',
            transform: `translate(-50%, -50%) rotate(${-(table.rotation || 0)}deg)`,
          }}
        >
          {reservation.time}
        </span>
      )}

      <button
        type="button"
        onPointerDown={onPointerDown}
        onClick={editable ? undefined : onTap}
        className={cn(
          'w-full h-full flex flex-col items-center justify-center border-2 shadow-sm select-none',
          shapeClass(table.shape),
          fill.fill,
          fill.ring,
          fill.text,
          booked && 'border-dashed',
          overtime && 'animate-pulse',
          editable ? 'cursor-move' : 'active:scale-95 transition-transform',
          selected && 'ring-4 ring-blue-500 ring-offset-1'
        )}
        style={brandStyle}
      >
        {needsBill && <Receipt className="w-4 h-4" aria-label="Needs bill" />}
        <span className="font-bold text-lg sm:text-xl leading-none">
          {table.table_number}
        </span>
        {(occupied || needsBill) && order ? (
          <span
            className={cn(
              'text-xs font-semibold mt-0.5',
              overtime ? 'font-bold' : elapsedTone(mins)
            )}
          >
            {elapsedLabel(mins)}
          </span>
        ) : null}
      </button>

      {/* Editor only: drag this corner to resize the table. */}
      {editable && onResizeStart && (
        <span
          onPointerDown={onResizeStart}
          title="Drag to resize"
          className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-blue-500 rounded-sm cursor-nwse-resize z-20"
        />
      )}
    </div>
  );
}