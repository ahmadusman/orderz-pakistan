// Shared configuration for the Table Management floor plan (service view +
// editor). Reuses the Order status board's elapsed-time thresholds and labels
// so service timing reads consistently across surfaces.

import { elapsedLabel, elapsedMinutes, elapsedTone, DANGER_MIN } from '@/components/orders/board/boardConfig';

export { elapsedLabel, elapsedMinutes, elapsedTone, DANGER_MIN };

export const TABLE_SHAPES = [
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'bar', label: 'Bar' },
];

// Plan footprint per shape, as percentages of the plan canvas. The canvas is
// 16:10, so a round table (w 10 / h 16) renders as a true circle.
export const SHAPE_BOX = {
  round: { w: 10, h: 16 },
  square: { w: 8, h: 13 },
  rectangle: { w: 18, h: 13 },
  bar: { w: 26, h: 8 },
};

export const SHAPE_CLASS = {
  round: 'rounded-full',
  square: 'rounded-lg',
  rectangle: 'rounded-xl',
  bar: 'rounded-md',
};

// Colour carries ONE meaning on the plan: table status, in the system's
// urgency language (neutral = free, filled = seated, red = late, grey = out
// of service). A booking is never a fill colour — it reads as a dashed border
// plus a time badge, so a table can be seated AND booked and both show at
// once. "Over time" is derived (occupied past the board's DANGER_MIN), not a
// stored status; "needs bill" does not exist as a state today.
export const STATUS_FILL = {
  available: { fill: 'bg-white', ring: 'border-slate-300', text: 'text-slate-700', badge: 'bg-slate-200 text-slate-700', label: 'Free' },
  occupied: { fill: 'bg-emerald-500', ring: 'border-emerald-600', text: 'text-white', badge: 'bg-emerald-500 text-white', label: 'Seated' },
  needs_bill: { fill: 'bg-amber-100', ring: 'border-amber-500', text: 'text-amber-900', badge: 'bg-amber-500 text-white', label: 'Needs Bill' },
  reserved: { fill: 'bg-white', ring: 'border-sky-500 border-dashed', text: 'text-sky-900', badge: 'bg-sky-500 text-white', label: 'Reserved' },
  cleaning: { fill: 'bg-slate-200', ring: 'border-slate-400', text: 'text-slate-600', badge: 'bg-slate-400 text-white', label: 'Cleaning', stripes: true },
};

// Derived escalation — an occupied table seated past the board's red threshold.
export const OVERTIME_FILL = {
  fill: 'bg-red-100', ring: 'border-red-600 border-[3px]', text: 'text-red-900',
  badge: 'bg-red-600 text-white', label: 'Over time',
};

export function statusFill(status) {
  return STATUS_FILL[status] || STATUS_FILL.available;
}

export function serviceFill(status, mins = 0) {
  if (status === 'occupied' && mins >= DANGER_MIN) return OVERTIME_FILL;
  return STATUS_FILL[status] || STATUS_FILL.available;
}

// The zone concept is the existing `location` field (free text per table).
export const DEFAULT_ZONE = 'Main Hall';

export function zoneOf(table) {
  return (table.location || '').trim() || DEFAULT_ZONE;
}

export function planZones(tables) {
  const zones = [...new Set(tables.map((t) => (t.location || '').trim()).filter(Boolean))];
  return zones.length ? zones : [DEFAULT_ZONE];
}

// "Has a floor plan" — any table with a stored numeric position. Tables never
// touched by the editor have no x/y, so a vendor who never laid out a room
// keeps the grid as the default view.
export function hasFloorPlan(tables) {
  return tables.some((t) => Number.isFinite(t.x) && Number.isFinite(t.y));
}

// Editor grid snapping — 2.5% steps.
export const SNAP_PCT = 2.5;

export function snap(value) {
  return Math.round(Math.min(100, Math.max(0, value)) / SNAP_PCT) * SNAP_PCT;
}

export function shapeBox(shape) {
  return SHAPE_BOX[shape] || SHAPE_BOX.square;
}

// Size the editor will not shrink a table below, as percentages of the canvas.
export const TABLE_MIN_W = 4;
export const TABLE_MIN_H = 6;

// A table's actual footprint: its stored size when the vendor has resized it,
// otherwise the default footprint for its shape.
export function tableBox(table) {
  const base = shapeBox(table?.shape);
  return {
    w: Number.isFinite(table?.w) && table.w > 0 ? table.w : base.w,
    h: Number.isFinite(table?.h) && table.h > 0 ? table.h : base.h,
  };
}

export function shapeClass(shape) {
  return SHAPE_CLASS[shape] || SHAPE_CLASS.square;
}

// Seat range supported by every surface that sets a seat count (Table
// Management form, floor plan editor). The entity schema stores any number so
// existing out-of-range tables keep working; these bounds are enforced where
// the value is entered, and the renderer clamps to MAX_SEATS.
export const MIN_SEATS = 2;
export const MAX_SEATS = 20;

// Chairs are DERIVED from the stored seat count — never stored separately.
// Positions live in the table wrapper's own 0-100% space, centred on the
// table edge so they read as seats, not decoration. Awkward counts: a round
// table spreads seats evenly whatever the number (3 → 120° apart); a square
// round-robins the four sides (5 → 2/1/1/1, 6 → 2/2/1/1); a rectangle puts
// an odd seat at the short end (5 → 2+2+1, 3 → 1+1+1); a bar uses one side.
export function chairLayout(table) {
  const n = Math.max(1, Math.min(Math.round(table.capacity || 4), MAX_SEATS));
  const positions = [];
  const spread = (count, index) => ((index + 1) / (count + 1)) * 100;

  if (table.shape === 'round') {
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n - Math.PI / 2;
      positions.push({ x: 50 + 50 * Math.cos(a), y: 50 + 50 * Math.sin(a) });
    }
  } else if (table.shape === 'square') {
    const per = Math.floor(n / 4);
    const extra = n % 4;
    const sideCount = (s) => per + (s < extra ? 1 : 0);
    const taken = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const s = i % 4;
      const t = spread(sideCount(s), taken[s]);
      taken[s] += 1;
      positions.push(
        s === 0 ? { x: t, y: 0 }
          : s === 1 ? { x: 100, y: t }
          : s === 2 ? { x: t, y: 100 }
          : { x: 0, y: t }
      );
    }
  } else if (table.shape === 'rectangle') {
    const ends = n % 2;
    const per = (n - ends) / 2;
    for (let i = 0; i < per; i++) {
      const t = spread(per, i);
      positions.push({ x: t, y: 0 }, { x: t, y: 100 });
    }
    if (ends) positions.push({ x: 100, y: 50 });
  } else {
    // bar — chairs along one side only
    for (let i = 0; i < n; i++) positions.push({ x: spread(n, i), y: 100 });
  }
  return positions;
}

// Chair size as a percentage of the table wrapper's height, shrinking as seat
// counts rise so a 10-seater's chairs never overlap. At a 1024px tablet the
// canvas is ~640px tall, which puts a round-table chair around 28px — legible
// at arm's length without competing with the table number.
export function chairSizePct(table) {
  const n = Math.max(1, Math.min(Math.round(table.capacity || 4), MAX_SEATS));
  const base = table.shape === 'bar' ? 42 : table.shape === 'rectangle' ? 32 : 30;
  return n >= 13 ? base * 0.55 : n >= 9 ? base * 0.7 : n >= 7 ? base * 0.85 : base;
}

// Readable text colour on an arbitrary brand fill (occupied tables).
export function readableOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return '#ffffff';
  const v = parseInt(m[1], 16);
  const lum = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return lum > 150 ? '#0f172a' : '#ffffff';
}

// Today's upcoming (or just-started) booking for one table, from the stored
// TableReservation records — pending or confirmed, on today's local date,
// still relevant (not more than 90 minutes past its time).
export function reservationForTable(table, reservations, now = Date.now()) {
  if (!reservations?.length) return null;
  const d = new Date(now);
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let best = null;
  for (const r of reservations) {
    if (!r || (r.status !== 'pending' && r.status !== 'confirmed')) continue;
    if (r.table_id !== table.id && r.table_number !== table.table_number) continue;
    if (r.date !== today || !/^\d{2}:\d{2}$/.test(r.time || '')) continue;
    const startsAt = Date.parse(`${r.date}T${r.time}`);
    if (Number.isNaN(startsAt) || startsAt - now < -90 * 60000) continue;
    if (!best || r.time < best.time) best = r;
  }
  return best;
}

// Active (running-check) order per table — the newest non-terminal dine-in
// order linked to that table.
const TERMINAL_STATUSES = ['delivered', 'cancelled'];

export function activeOrderByTable(orders) {
  const map = {};
  for (const order of orders || []) {
    if (!order?.table_id || TERMINAL_STATUSES.includes(order.status)) continue;
    const current = map[order.table_id];
    if (!current || new Date(order.created_date) > new Date(current.created_date)) {
      map[order.table_id] = order;
    }
  }
  return map;
}