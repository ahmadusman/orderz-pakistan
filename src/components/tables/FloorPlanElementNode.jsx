import React from 'react';
import { cn } from '@/lib/utils';
import { fixtureKind, fixtureTone } from '@/components/tables/floorPlanElements';

// One structural fixture (counter, kitchen, door, restroom, hall, area
// boundary) at its floor-plan position. Always drawn BENEATH tables and never
// tappable in the service view, so it can't intercept a table tap; in the
// editor it drags like a table and carries a corner handle to resize.
export default function FloorPlanElementNode({
  element,
  editable = false,
  selected = false,
  onPointerDown,
  onResizeStart,
}) {
  const kind = fixtureKind(element.kind);
  const Icon = kind.icon;

  return (
    <div
      className="absolute touch-none"
      style={{
        left: `${element.x}%`,
        top: `${element.y}%`,
        width: `${element.w || kind.w}%`,
        height: `${element.h || kind.h}%`,
        transform: `translate(-50%, -50%) rotate(${element.rotation || 0}deg)`,
        pointerEvents: editable ? 'auto' : 'none',
      }}
    >
      <div
        onPointerDown={onPointerDown}
        className={cn(
          'relative w-full h-full flex items-center justify-center gap-1 overflow-hidden rounded-md border-2 select-none',
          fixtureTone(kind),
          kind.dashed && 'border-dashed',
          editable && 'cursor-move',
          selected && 'ring-4 ring-blue-500 ring-offset-1'
        )}
      >
        <Icon className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
        <span className="text-[11px] font-semibold leading-none truncate px-1">
          {element.label || kind.label}
        </span>
        {editable && (
          <span
            onPointerDown={onResizeStart}
            title="Drag to resize"
            className="absolute bottom-0 right-0 w-3 h-3 bg-blue-500 rounded-tl-sm cursor-nwse-resize"
          />
        )}
      </div>
    </div>
  );
}