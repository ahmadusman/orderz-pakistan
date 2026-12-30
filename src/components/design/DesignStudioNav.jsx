import React from 'react';
import { cn } from '@/lib/utils';

// The Design Studio setup flow, in order. Each entry is one step; the step
// number shown to the vendor is the item's position at render time, so the
// conditional "Home Page" step below renumbers everything after it automatically.
const SECTIONS = [
  { value: 'templates', label: 'Start', subtitle: 'Layout & starting design' },
  { value: 'layout', label: 'Branches', subtitle: 'Link your other locations' },
  { value: 'brand', label: 'Brand', subtitle: 'Logo, colours and fonts' },
  { value: 'menu', label: 'Menu', subtitle: 'How your dishes are shown' },
  { value: 'header', label: 'Header', subtitle: 'The top of your menu' },
  { value: 'deals', label: 'Deals', subtitle: 'Your offers band' },
  { value: 'banners', label: 'Banners', subtitle: 'Your banner images' },
  { value: 'app', label: 'App', subtitle: 'Splash, bottom bar & search' },
];

// Numbered left rail (a setup stepper). Collapses to a horizontal scrolling bar
// on narrow screens. `dirty` is a Set of section values with unsaved edits.
export default function DesignStudioNav({ active, onSelect, dirty = new Set(), showHomePage = false }) {
  // "Home Page" (Drill-In home blocks) appears only when the resolved variant
  // for the active preview surface is Drill-In. Inserted just before "App" so
  // it sits with the promotions-style steps; everything after it renumbers.
  const sections = showHomePage
    ? [...SECTIONS.slice(0, 7), { value: 'homepage', label: 'Home Page', subtitle: 'Drill-In home blocks' }, ...SECTIONS.slice(7)]
    : SECTIONS;
  return (
    <nav
      aria-label="Design Studio steps"
      className="flex lg:flex-col w-full lg:w-56 shrink-0 gap-1 lg:gap-0.5 overflow-x-auto lg:overflow-y-auto lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] bg-muted/40 lg:bg-transparent rounded-lg p-1.5 lg:p-2"
    >
      {sections.map((s, idx) => {
        const isActive = active === s.value;
        const isDirty = dirty.has(s.value);
        return (
          <button
            key={s.value}
            type="button"
            onClick={() => onSelect(s.value)}
            className={cn(
              'group relative flex items-center gap-2.5 whitespace-nowrap px-3 py-2.5 rounded-md text-left transition shrink-0 lg:w-full',
              isActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-gray-600 hover:bg-muted hover:text-gray-900'
            )}
          >
            <span
              className={cn(
                'grid place-items-center w-6 h-6 rounded-full text-xs font-semibold shrink-0',
                isActive
                  ? 'bg-primary-foreground text-primary'
                  : 'bg-muted text-gray-500 group-hover:bg-gray-200 group-hover:text-gray-700'
              )}
            >
              {idx + 1}
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-medium">{s.label}</span>
              <span className={cn('hidden lg:block text-[11px]', isActive ? 'text-primary-foreground/80' : 'text-gray-400')}>
                {s.subtitle}
              </span>
            </span>
            {isDirty && (
              <span title="Unsaved changes" className="ml-auto w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white/40 shrink-0" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
