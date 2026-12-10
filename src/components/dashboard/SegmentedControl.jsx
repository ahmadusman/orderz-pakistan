import React from 'react';

// Shared segmented control (page header). Track: muted surface, control
// radius (9px), 1px divider border, 3px padding. Segments: 32px tall,
// segment radius (8px), 13px/600, muted text — the active segment gets the
// card surface, primary text and the theme's single 1px lift (.vd-seg-on).
// Every value comes from dashboardTheme.js tokens; nothing is hand-written.
export default function SegmentedControl({ value, onChange, options, ariaLabel }) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-vd-control border border-vd-divider bg-vd-muted p-[3px] no-scrollbar"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`h-8 shrink-0 whitespace-nowrap rounded-vd-segment px-3 text-[13px] font-semibold transition ${
            value === o.value ? 'vd-seg-on' : 'text-vd-meta hover:text-vd-body'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}