import React from 'react';

// Section 4 — the KPI strip: ONE card, five cells in a display grid whose
// internal 1px divider right-borders follow the ACTUAL wrap, so no row-end
// cell ever carries one. Responsive arrangement (viewport widths):
//   ≥1400px    5 columns — one row
//   1100–1399  3 columns, then the remaining 2 span half the row each
//   700–1099   2 columns, then the fifth spans the full row
//   <700px     1 column
// A 6-column grid at 1100–1399 (cells span 2/2/2 then 3/3) and a 4-column
// grid at 700–1099 (cells span 2/2/2/2 then 4) implement the no-stranded-
// cell rule without JavaScript.
const CELL_SPANS = [
  'min-[700px]:col-span-2 min-[1100px]:col-span-2 min-[1400px]:col-span-1',
  'min-[700px]:col-span-2 min-[1100px]:col-span-2 min-[1400px]:col-span-1',
  'min-[700px]:col-span-2 min-[1100px]:col-span-2 min-[1400px]:col-span-1',
  'min-[700px]:col-span-2 min-[1100px]:col-span-3 min-[1400px]:col-span-1',
  'min-[700px]:col-span-4 min-[1100px]:col-span-3 min-[1400px]:col-span-1',
];
// Right border on every cell except the last of its row, per tier:
//   ≥1400: c1-c4 (c5 row-end) · 1100–1399: c1,c2 | c4 (c3,c5 row-ends)
//   700–1099: c1,c3 (c2,c4 row-ends; c5 full-width) · <700: none
const CELL_BORDERS = [
  'min-[700px]:border-r',
  'min-[1100px]:border-r',
  'min-[700px]:max-[1099px]:border-r min-[1400px]:border-r',
  'min-[1100px]:border-r',
  '',
];

// Sub-line: danger-chip pill when the delta is negative; plain muted text
// when flat, positive or absent (suppressed comparisons render nothing —
// never a misleading 0%).
function CellSub({ cell }) {
  if (cell.sub) return <p className="text-xs text-vd-meta">{cell.sub}</p>;
  const cmp = cell.cmp;
  if (!cmp || cmp.suppressed) return null;
  if (cmp.absolute) {
    return <p className="text-xs text-vd-meta">none {cmp.priorLabel.toLowerCase()}</p>;
  }
  if (cmp.direction === 'down') {
    return (
      <span className="inline-flex self-start rounded-vd-pill bg-vd-dangerChip px-2 py-0.5 text-xs font-semibold text-vd-dangerChipText">
        −{Math.abs(cmp.pct).toFixed(1)}% {cmp.label}
      </span>
    );
  }
  const text = cmp.direction === 'flat' ? `Flat ${cmp.label}` : `+${cmp.pct.toFixed(1)}% ${cmp.label}`;
  return <p className="text-xs text-vd-meta">{text}</p>;
}

function KpiCell({ cell, index }) {
  const cls = `flex flex-col gap-1.5 border-vd-divider px-5 py-[18px] ${CELL_SPANS[index]} ${CELL_BORDERS[index]} ${cell.muted ? 'bg-vd-muted' : ''}`;
  const content = (
    <>
      <p className="text-xs font-medium text-vd-meta">{cell.label}</p>
      <p className="text-[26px] font-bold leading-tight text-vd-text tabular-nums">{cell.value}</p>
      <CellSub cell={cell} />
    </>
  );
  if (cell.onClick) {
    return (
      <button type="button" onClick={cell.onClick} className={`${cls} cursor-pointer text-left`}>
        {content}
      </button>
    );
  }
  return <div className={cls}>{content}</div>;
}

export default function KpiStrip({ cells }) {
  return (
    <div className="vd-card grid grid-cols-1 overflow-hidden min-[700px]:grid-cols-4 min-[1100px]:grid-cols-6 min-[1400px]:grid-cols-5">
      {cells.map((cell, i) => (
        <KpiCell key={cell.label} cell={cell} index={i} />
      ))}
    </div>
  );
}