import React from 'react';
import { createPageUrl } from '@/utils';
import { isItemLocked } from '@/lib/vendorNav';
import { VENDOR_MODULES, moduleItems } from '@/lib/vendorNavModules';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import { Lock, ExternalLink, LogOut, X } from 'lucide-react';

// Mobile navigation drawer (≤500px). Shows the SAME rail modules and the same
// NAV_GROUPS items as the desktop rail + sub-tabs, just stacked: one section per
// module, every tab under it. Gating, badges and the Public Page link behave
// exactly as on desktop.
export default function NavContent({
  user, effectiveTier, navigate, counts = {}, onAfterNavigate, onLogout,
}) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(user?.id);

  const go = (item) => {
    const locked = isItemLocked(item, effectiveTier);
    if (item.external) { window.open(item.href, '_blank'); onAfterNavigate?.(); return; }
    // Plan-locked opens the upgrade screen; an admin-disabled module opens the
    // module itself, which renders the "turned off" screen (never an upsell).
    if (locked) { navigate(`/FeaturePreview/${item.id}`); onAfterNavigate?.(); return; }
    navigate(createPageUrl(item.path));
    onAfterNavigate?.();
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 px-4 pt-4 pb-3 border-b border-vd-divider flex items-center justify-between">
        <p className="text-[17px] font-bold tracking-[-0.02em] text-vd-text">OrderFlow</p>
        <button
          onClick={onAfterNavigate}
          aria-label="Close navigation"
          className="w-8 h-8 rounded-vd-control flex items-center justify-center hover:bg-vd-muted"
        >
          <X className="w-4 h-4 text-vd-meta" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {VENDOR_MODULES.map((m) => {
          const Icon = m.icon;
          const items = moduleItems(m, user?.vendor_slug);
          if (items.length === 0) return null;
          return (
            <section key={m.id}>
              <p className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-vd-meta">
                <Icon className="w-3.5 h-3.5" /> {m.label}
              </p>
              {items.map((item) => {
                const locked = isItemLocked(item, effectiveTier);
                const unavailable = locked || adminDisabled(item.id);
                const badge = counts[item.badge] || 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => go(item)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-lg text-sm text-left transition-colors ${
                      unavailable ? 'text-vd-meta hover:bg-vd-muted' : 'text-vd-body hover:bg-vd-muted hover:text-vd-text'
                    }`}
                  >
                    <span className="truncate flex-1">{item.label}</span>
                    {item.external && <ExternalLink className="w-[13px] h-[13px] text-vd-meta shrink-0" />}
                    {badge > 0 && !unavailable && (
                      <span className="text-[10px] font-semibold bg-vd-dangerChip text-vd-dangerChipText rounded-vd-pill px-1.5 leading-tight shrink-0">
                        {badge}
                      </span>
                    )}
                    {unavailable && <Lock className="w-3 h-3 text-vd-meta shrink-0" />}
                  </button>
                );
              })}
            </section>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-vd-divider px-3 py-2">
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-lg text-sm text-vd-meta hover:bg-vd-muted hover:text-vd-text transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" /> Logout
        </button>
      </div>
    </div>
  );
}