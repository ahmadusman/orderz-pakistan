import React from 'react';
import { cn } from '@/lib/utils';
import { FIXTURE_KINDS, fixtureTone } from '@/components/tables/floorPlanElements';

// One-tap add row for the room's structural objects. Kept beside Add Table so
// a vendor builds the whole room in one place; each tap drops the element in
// the middle of the canvas, ready to drag into place.
export default function FloorPlanFixturesPalette({ onAdd }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
      <span className="text-xs font-semibold text-slate-500 shrink-0 pr-1">Add fixture</span>
      {FIXTURE_KINDS.map((kind) => {
        const Icon = kind.icon;
        return (
          <button
            key={kind.id}
            type="button"
            onClick={() => onAdd(kind.id)}
            className={cn(
              'shrink-0 flex items-center gap-1 px-2 py-1 rounded-full border text-xs font-medium transition hover:brightness-95',
              fixtureTone(kind)
            )}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            {kind.label}
          </button>
        );
      })}
    </div>
  );
}