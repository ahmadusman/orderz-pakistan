import React from 'react';
import { useLocation } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { isItemLocked } from '@/lib/vendorNav';
import { moduleItems } from '@/lib/vendorNavModules';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import { Lock } from 'lucide-react';
import VendorModuleSearch from './VendorModuleSearch';

// TOP SUB-TAB BAR — the tabs of the ACTIVE rail module. A tab is exactly a
// NAV_GROUPS item, so a locked tab still goes to FeaturePreview and a badge
// count still comes from the dashboard's counts. Hidden (no tabs) when the
// module holds a single item, which is Home; the search stays.
export default function VendorSubTabs({ module, effectiveTier, counts = {}, navigate, vendorSlug, vendorId }) {
  const location = useLocation();
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);
  const items = moduleItems(module, vendorSlug);
  const showTabs = items.length > 1;

  const go = (item) => {
    const locked = isItemLocked(item, effectiveTier);
    if (item.external) { window.open(item.href, '_blank'); return; }
    if (locked) { navigate(`/FeaturePreview/${item.id}`); return; }
    navigate(createPageUrl(item.path));
  };

  return (
    <div className="flex items-center gap-3 border-b border-vd-border bg-vd-card pl-3 pr-3 sm:pl-4 sm:pr-4 shrink-0">
      {showTabs ? (
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {items.map((item) => {
              const locked = isItemLocked(item, effectiveTier);
              const unavailable = locked || adminDisabled(item.id);
              const active = !item.external && location.pathname === createPageUrl(item.path);
              const badge = counts[item.badge] || 0;
              return (
                <button
                  key={item.id}
                  onClick={() => go(item)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-3 text-[13px] whitespace-nowrap border-b-2 -mb-px transition-colors ${
                    active
                      ? 'border-vd-accent text-vd-text font-semibold'
                      : unavailable
                        ? 'border-transparent text-vd-meta hover:text-vd-body'
                        : 'border-transparent text-vd-body hover:text-vd-text'
                  }`}
                >
                  <span>{item.label}</span>
                  {badge > 0 && !unavailable && (
                    <span className="text-[10px] font-semibold bg-vd-dangerChip text-vd-dangerChipText rounded-vd-pill px-1.5 leading-tight">
                      {badge}
                    </span>
                  )}
                  {unavailable && <Lock className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <div className="hidden min-[821px]:block">
        <VendorModuleSearch effectiveTier={effectiveTier} navigate={navigate} vendorId={vendorId} />
      </div>
    </div>
  );
}