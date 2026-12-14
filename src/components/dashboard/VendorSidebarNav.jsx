import React from 'react';
import { createPageUrl } from '@/utils';
import { isItemLocked } from '@/lib/vendorNav';
import { VENDOR_MODULES, moduleItems } from '@/lib/vendorNavModules';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import { ExternalLink, Lock, LogOut } from 'lucide-react';

// LEFT ICON RAIL — 72px, dark navy, sticky full height. One button per rail
// module (Home, Orders, Menu, Customers, Delivery, Market, Money, Store),
// derived from NAV_GROUPS; the active module is the one holding the current
// route. A module whose every tab is plan-locked shows a lock, and any badge
// count on its tabs bubbles up as a dot on the icon.
const RAIL_BTN =
  'relative w-full flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';

export default function VendorSidebarNav({
  activeModuleId,
  effectiveTier,
  counts = {},
  menuUrl,
  vendorSlug,
  vendorId,
  onNavigate,
  onLogout,
}) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);

  return (
    <aside className="hidden min-[501px]:flex w-[72px] shrink-0 flex-col items-center bg-vd-rail bg-gradient-to-b from-vd-rail to-vd-railDeep sticky top-0 h-screen z-30">
      {/* Logo tile */}
      <div className="w-full flex items-center justify-center pt-3 pb-2">
        <span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white font-bold text-[13px] tracking-tight">
          OF
        </span>
      </div>

      <nav className="flex-1 w-full px-2 py-2 space-y-1 overflow-y-auto no-scrollbar">
        {VENDOR_MODULES.map((m) => {
          const Icon = m.icon;
          const items = moduleItems(m, vendorSlug);
          // A module is unavailable when the plan excludes it OR an admin switched it off.
          const allUnavailable = items.length > 0 &&
            items.every((it) => isItemLocked(it, effectiveTier) || adminDisabled(it.id));
          const badge = items.reduce((sum, it) => sum + (counts[it.badge] || 0), 0);
          const active = m.id === activeModuleId;
          return (
            <button
              key={m.id}
              onClick={() => onNavigate(m.id)}
              title={m.label}
              aria-label={m.label}
              aria-current={active ? 'page' : undefined}
              className={`${RAIL_BTN} ${
                active
                  ? 'bg-white/10 text-vd-railAccent'
                  : 'text-vd-railMuted hover:bg-white/5 hover:text-white'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-[3px] rounded-r bg-vd-railAccent" />
              )}
              <Icon className="w-[19px] h-[19px]" />
              <span className="leading-none">{m.label}</span>
              {allUnavailable && (
                <Lock className="w-2.5 h-2.5 absolute top-1.5 right-2 text-vd-railMuted" />
              )}
              {badge > 0 && !allUnavailable && (
                <span className="absolute top-1 right-1.5 text-[9px] leading-tight font-semibold bg-vd-danger text-white rounded-full px-1 min-w-[14px]">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="w-full px-2 py-3 border-t border-white/10 space-y-1">
        <a
          href={menuUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Preview your public menu"
          className={`${RAIL_BTN} text-vd-railMuted hover:bg-white/5 hover:text-white`}
        >
          <ExternalLink className="w-[17px] h-[17px]" />
          <span className="leading-none">Preview</span>
        </a>
        <button
          onClick={onLogout}
          title="Log out"
          className={`${RAIL_BTN} text-vd-railMuted hover:bg-white/5 hover:text-white`}
        >
          <LogOut className="w-[17px] h-[17px]" />
          <span className="leading-none">Exit</span>
        </button>
      </div>
    </aside>
  );
}