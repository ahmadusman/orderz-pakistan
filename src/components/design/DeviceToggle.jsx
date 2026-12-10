import React from 'react';
import { Smartphone, Tablet, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';

// Three-way device switcher rendered above the live preview.
// Mobile uses the phone-frame preview; Tablet and Desktop use the token-driven
// web menu preview. Selection is remembered per vendor by the parent.
export default function DeviceToggle({ device, onChange }) {
  const items = [
    { v: 'mobile', l: 'Mobile', icon: Smartphone },
    { v: 'tablet', l: 'Tablet', icon: Tablet },
    { v: 'desktop', l: 'Desktop', icon: Monitor },
  ];
  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg border bg-background p-1 shadow-sm">
      {items.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          title={o.l}
          aria-pressed={device === o.v}
          className={cn(
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition',
            device === o.v
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
          )}
        >
          <o.icon className="w-4 h-4" />
          <span className="hidden sm:inline">{o.l}</span>
        </button>
      ))}
    </div>
  );
}