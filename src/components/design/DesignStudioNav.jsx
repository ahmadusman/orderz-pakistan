import React from 'react';
import { Sparkles, Palette, Image as ImageIcon, Layout as LayoutIcon, Smartphone, Home as HomeIcon, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { value: 'templates', icon: Sparkles, label: 'Templates', subtitle: 'Start from a ready-made design' },
  { value: 'brand', icon: Palette, label: 'Brand', subtitle: 'Your logo, colours and fonts' },
  { value: 'header', icon: ImageIcon, label: 'Header', subtitle: 'The top of your menu' },
  { value: 'menu', icon: LayoutIcon, label: 'Menu', subtitle: 'How your food is displayed' },
  { value: 'app', icon: Smartphone, label: 'App', subtitle: 'Splash screen and navigation' },
  { value: 'layout', icon: LayoutIcon, label: 'Layout', subtitle: 'Menu layout variants' },
  { value: 'deals', icon: Tag, label: 'Deals', subtitle: 'Offers band on the phone menu' },
  { value: 'banners', icon: ImageIcon, label: 'Banners', subtitle: 'Banner band on the phone menu' },
];

// 5-item left rail. Collapses to a horizontal scrolling tab bar on narrow screens.
// `dirty` is a Set of section values with unsaved edits.
export default function DesignStudioNav({ active, onSelect, dirty = new Set(), showHomePage = false }) {
  // "Home Page" appears only when the resolved variant for the active preview
  // surface is Drill-In (see DesignStudio — usesLayoutVariant gating).
  const sections = showHomePage
    ? [...SECTIONS.slice(0, 5), { value: 'homepage', icon: HomeIcon, label: 'Home Page', subtitle: 'Drill-In home blocks' }, ...SECTIONS.slice(5)]
    : SECTIONS;
  return (
    <nav
      aria-label="Design Studio sections"
      className="flex lg:flex-col w-full lg:w-56 shrink-0 gap-1 lg:gap-0.5 overflow-x-auto lg:overflow-y-auto lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] bg-muted/40 lg:bg-transparent rounded-lg p-1.5 lg:p-2"
    >
      {sections.map((s) => {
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
            <s.icon className="w-4 h-4 shrink-0" />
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