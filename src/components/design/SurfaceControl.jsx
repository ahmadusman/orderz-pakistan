import React from 'react';
import { cn } from '@/lib/utils';

// Segmented [Web | Mobile] control for panels that contain surface-specific
// settings. Shared settings sit above it, unsegmented.
export function SurfaceControl({ value, onChange }) {
  const opts = [
    { v: 'web', l: 'Web' },
    { v: 'mobile', l: 'Mobile' },
  ];
  return (
    <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={cn(
            'px-3 py-1 rounded-md font-medium transition',
            value === o.v
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

// Note shown above shared (unsegmented) settings.
export function SurfaceNote({ children }) {
  return (
    <p className="text-xs text-muted-foreground italic">
      {children || 'Applies to both web and mobile'}
    </p>
  );
}

// Small inline label for a single surface-specific control.
export function SurfaceTag({ surface }) {
  const map = { web: 'Desktop only', mobile: 'Mobile only' };
  return (
    <span className="ml-2 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-600">
      {map[surface] || ''}
    </span>
  );
}