import React from 'react';
import { ChevronDown, X } from 'lucide-react';

// The dashboard's single alert-banner shape: flex row, 12px 16px padding,
// 12px radius, 1px border, 14px text, icon left, action button right.
// Exactly two variants — warn and danger. Every alert surface in the
// dashboard main area renders through this component; no other banner
// treatment exists (enforced by the alerts slot in VendorDashboard).
// `expandable`/`expanded`/`onToggle`/`details` add progressive disclosure
// INSIDE the same shape (one chevron on the row, the details rendered
// below it under the same surface) — never a third banner style.
const TONES = {
  warn: {
    surface: 'bg-vd-warnBg border-vd-warnBorder text-vd-warnText',
    button: 'bg-vd-warnChipText',
    divider: 'border-t-vd-warnBorder',
  },
  danger: {
    surface: 'bg-vd-dangerChip border-vd-dangerChipText text-vd-dangerChipText',
    button: 'bg-vd-dangerChipText',
    divider: 'border-t-vd-dangerChipText',
  },
};

export default function DashboardBanner({
  variant = 'warn', icon: Icon, action, onDismiss,
  expandable = false, expanded = false, onToggle, details, children,
}) {
  const tone = TONES[variant] || TONES.warn;
  return (
    <div className={`flex flex-col rounded-vd-banner border text-sm ${tone.surface}`}>
      <div className="flex items-center gap-3 px-4 py-3">
        {Icon && <Icon className="w-4 h-4 shrink-0" />}
        <p className="flex-1 min-w-0">{children}</p>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            disabled={action.disabled}
            className={`shrink-0 whitespace-nowrap rounded-vd-control px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 transition ${tone.button}`}
          >
            {action.label}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="shrink-0 rounded-vd-control p-1 hover:opacity-70 transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        {expandable && (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse details' : 'Show details'}
            className="shrink-0 rounded-vd-control p-1 hover:opacity-70 transition"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {expandable && expanded && details && (
        <div className={`flex flex-col gap-1.5 border-t px-4 pb-3 pt-2.5 ${tone.divider}`}>
          {details}
        </div>
      )}
    </div>
  );
}