import React from 'react';
import { createPageUrl } from '@/utils';
import { isItemLocked } from '@/lib/vendorNav';
import { VENDOR_MODULES, moduleItems } from '@/lib/vendorNavModules';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import NavContent from './NavContent';
import { MoreHorizontal } from 'lucide-react';

// Mobile (≤500px): the rail collapses into a bottom bar of its modules plus a
// "More" tab that opens the full drawer (NavContent). Same modules, same
// gating — just a different shape.
export default function VendorMobileNav({
  open, onClose, onOpenDrawer, activeModuleId, user, effectiveTier, navigate, counts, onLogout,
}) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(user?.id);

  const goModule = (module) => {
    const items = moduleItems(module, user?.vendor_slug);
    const target = items.find((it) => !isItemLocked(it, effectiveTier) && !adminDisabled(it.id)) || items[0];
    if (!target) return;
    if (target.external) { window.open(target.href, '_blank'); return; }
    if (isItemLocked(target, effectiveTier)) { navigate(`/FeaturePreview/${target.id}`); return; }
    navigate(createPageUrl(target.path));
  };

  return (
    <>
      <div className="hidden max-[500px]:flex fixed bottom-0 left-0 right-0 bg-vd-card border-t border-vd-border z-40 items-center justify-around px-1 py-1.5">
        {VENDOR_MODULES.map((m) => {
          const Icon = m.icon;
          const active = m.id === activeModuleId;
          return (
            <button
              key={m.id}
              onClick={() => goModule(m)}
              className={`flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-lg ${
                active ? 'text-vd-text' : 'text-vd-body'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? 'text-vd-accent' : ''}`} />
              <span className="text-[9px] font-medium leading-none">{m.label}</span>
            </button>
          );
        })}
        <button onClick={onOpenDrawer} className="flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-lg text-vd-body">
          <MoreHorizontal className="w-[18px] h-[18px]" />
          <span className="text-[9px] font-medium leading-none">More</span>
        </button>
      </div>

      {open && (
        <div className="max-[500px]:flex hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <aside className="relative w-72 max-w-[85vw] bg-vd-sidebar border-r border-vd-border flex flex-col h-full">
            <NavContent
              user={user}
              effectiveTier={effectiveTier}
              navigate={navigate}
              counts={counts}
              onAfterNavigate={onClose}
              onLogout={onLogout}
            />
          </aside>
        </div>
      )}
    </>
  );
}