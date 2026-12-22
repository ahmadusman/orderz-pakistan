// Shared vocabulary for floor-plan FIXTURES — the structural, non-seatable
// objects of a room (counter, kitchen, doors, restrooms, halls, area
// boundaries). Tables live in the Table entity and are the only things with
// seats and status; an element is drawn beneath them and never takes a tap.

import {
  Store, ChefHat, DoorOpen, LogOut, Siren, Bath, Square, Frame, Minus, Shapes,
} from 'lucide-react';

// Default footprint per kind, as percentages of the 16:10 plan canvas.
export const FIXTURE_KINDS = [
  { id: 'counter', label: 'Counter', icon: Store, w: 24, h: 10, tone: 'amber' },
  { id: 'kitchen', label: 'Kitchen', icon: ChefHat, w: 30, h: 22, tone: 'orange' },
  { id: 'entrance', label: 'Entrance', icon: DoorOpen, w: 14, h: 10, tone: 'emerald' },
  { id: 'exit', label: 'Exit', icon: LogOut, w: 14, h: 10, tone: 'emerald' },
  { id: 'emergency_exit', label: 'Emergency Exit', icon: Siren, w: 16, h: 10, tone: 'red' },
  { id: 'restroom', label: 'Restroom', icon: Bath, w: 16, h: 12, tone: 'sky' },
  { id: 'hall', label: 'Hall', icon: Square, w: 34, h: 24, tone: 'slate' },
  { id: 'area', label: 'Area', icon: Frame, w: 30, h: 26, tone: 'violet', dashed: true },
  { id: 'partition', label: 'Partition', icon: Minus, w: 26, h: 6, tone: 'slate' },
  { id: 'other', label: 'Element', icon: Shapes, w: 18, h: 10, tone: 'slate' },
];

// Muted fills so fixtures read as the room, never competing with a table's
// status colour. Literal class strings — Tailwind purges anything built at
// runtime.
const TONE_CLASS = {
  amber: 'bg-amber-50/80 border-amber-300 text-amber-900',
  orange: 'bg-orange-50/80 border-orange-300 text-orange-900',
  emerald: 'bg-emerald-50/80 border-emerald-300 text-emerald-900',
  red: 'bg-red-50/80 border-red-300 text-red-900',
  sky: 'bg-sky-50/80 border-sky-300 text-sky-900',
  slate: 'bg-slate-100/80 border-slate-300 text-slate-600',
  violet: 'bg-violet-50/70 border-violet-300 text-violet-900',
};

const BY_ID = Object.fromEntries(FIXTURE_KINDS.map((k) => [k.id, k]));

export function fixtureKind(id) {
  return BY_ID[id] || BY_ID.other;
}

export function fixtureTone(kind) {
  return TONE_CLASS[kind.tone] || TONE_CLASS.slate;
}

// Smallest footprint an element may be resized to, in plan percentages.
export const ELEMENT_MIN_W = 6;
export const ELEMENT_MIN_H = 4;