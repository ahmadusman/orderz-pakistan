import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatMoney } from '@/lib/businessDay';

// Period-over-period badge. Colour follows Pass C: green up, red down, grey
// flat (±2%). `invert` flips colour for metrics where lower is better (refunds,
// cancellations, cash variance) — a rise in refunds is red, not green. Renders
// nothing when there is no prior data — never a bare 0%. Hover shows the prior
// absolute figure.
export default function MetricComparison({ cmp, invert = false, money = false, currency, showAbsoluteDelta = false }) {
  if (!cmp || cmp.suppressed) return null;

  if (cmp.absolute) {
    // prior was zero → absolute phrasing, not a percentage
    return (
      <span
        className="inline-flex items-center text-xs text-vd-meta"
        title={`${cmp.priorLabel}: 0`}
      >
        none {cmp.priorLabel.toLowerCase()}
      </span>
    );
  }

  const up = cmp.direction === 'up';
  const good = invert ? cmp.direction === 'down' : up;
  const bad = invert ? up : cmp.direction === 'down';
  const cls = cmp.direction === 'flat'
    ? 'text-vd-meta bg-vd-muted'
    : good ? 'text-vd-accentText bg-vd-accentSoft'
    : bad ? 'text-vd-dangerChipText bg-vd-dangerChip'
    : 'text-vd-meta bg-vd-muted';
  const Icon = cmp.direction === 'flat' ? Minus : up ? TrendingUp : TrendingDown;

  const priorStr = money && currency ? formatMoney(currency, cmp.prior) : cmp.prior;
  const deltaStr = money && currency
    ? `${cmp.delta >= 0 ? '+' : '−'}${formatMoney(currency, Math.abs(cmp.delta))}`
    : `${cmp.delta >= 0 ? '+' : '−'}${Math.abs(cmp.delta)}`;

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-vd-pill ${cls}`}
      title={`${cmp.priorLabel}: ${priorStr}`}
    >
      <Icon className="w-3 h-3" />
      {Math.abs(cmp.pct).toFixed(1)}% {cmp.label}
      {showAbsoluteDelta && money && currency ? ` · ${deltaStr}` : null}
    </span>
  );
}