import React from 'react';
import { Lock } from 'lucide-react';

// One card in the dashboard's bottom rows: icon tile, title, optional one-line
// description, a live connection chip and one action button. Presentational
// only — the row components own the status reads, the plan gate and the route.
const TONE_CHIP = {
  on: 'bg-vd-successChip text-vd-successChipText',
  warn: 'bg-vd-warnChip text-vd-warnChipText',
  off: 'bg-vd-muted text-vd-meta',
};

const TONE_DOT = {
  on: 'bg-vd-success',
  warn: 'bg-vd-warnText',
  off: 'bg-vd-meta',
};

export default function SetupCard({
  icon: Icon,
  title,
  description,
  statusLabel,
  statusTone = 'off',
  actionLabel,
  primary = false,
  locked = false,
  lockedLabel,
  onOpen,
}) {
  const buttonClass =
    primary && !locked
      ? 'bg-vd-accent text-white hover:opacity-90'
      : 'border border-vd-border bg-vd-card text-vd-text hover:bg-vd-muted';

  return (
    <div className="vd-card flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-vd-control bg-vd-muted">
          <Icon className="h-[18px] w-[18px] text-vd-body" />
        </span>
        {locked ? (
          <span className="inline-flex items-center gap-1 rounded-vd-pill bg-vd-muted px-2 py-1 text-[10px] font-semibold text-vd-meta">
            <Lock className="h-3 w-3" />
            {lockedLabel || 'Upgrade'}
          </span>
        ) : statusLabel ? (
          <span className={`inline-flex items-center gap-1 rounded-vd-pill px-2 py-1 text-[10px] font-semibold ${TONE_CHIP[statusTone]}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[statusTone]}`} />
            {statusLabel}
          </span>
        ) : null}
      </div>

      <p className="mt-3 text-[13.5px] font-semibold leading-tight text-vd-text">{title}</p>
      {description && <p className="mt-1 text-[12px] leading-snug text-vd-meta">{description}</p>}

      <button
        type="button"
        onClick={onOpen}
        className={`mt-3 w-full rounded-vd-control px-3 py-2 text-[12.5px] font-semibold transition ${buttonClass}`}
      >
        {locked ? 'Unlock' : actionLabel}
      </button>
    </div>
  );
}