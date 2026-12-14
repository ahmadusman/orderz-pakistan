import React from 'react';
import { createPageUrl } from '@/utils';
import { Gift, Grid2x2, Star } from 'lucide-react';
import { NAV_ITEMS_BY_ID, isItemLocked, planLabel, minPlanFor } from '@/lib/vendorNav';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import SetupCard from './SetupCard';

// ROW 2 — "Shortcuts": the three tools vendors reach for most often after the
// KPIs. Each card opens its screen; a plan-locked card stays visible with a 🔒
// cue and opens the upgrade screen instead of being hidden.
const SHORTCUTS = [
  {
    id: 'gift_cards',
    icon: Gift,
    title: 'Gift Cards',
    description: 'Sell and redeem digital gift cards your customers spend in the menu.',
    actionLabel: 'Open',
  },
  {
    id: 'tables',
    icon: Grid2x2,
    title: 'Tableside Ordering Control',
    description: 'Floor plan, live table status, QR scan-to-order and open tabs.',
    actionLabel: 'Open',
  },
  {
    id: 'loyalty',
    icon: Star,
    title: 'Loyalty',
    description: 'Points, rewards and repeat visits from one program.',
    actionLabel: 'Open',
  },
];

export default function ShortcutsRow({ navigate, effectiveTier, vendorId }) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="vd-h2">Shortcuts</h2>
        <p className="text-[12px] text-vd-meta">Jump straight to your everyday tools</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-[1100px]:grid-cols-3">
        {SHORTCUTS.map(({ id, icon, title, description, actionLabel }) => {
          const item = NAV_ITEMS_BY_ID[id];
          const locked = !!item && isItemLocked(item, effectiveTier);
          const off = !!item && !locked && adminDisabled(id);
          return (
            <SetupCard
              key={id}
              icon={icon}
              title={title}
              description={description}
              actionLabel={actionLabel}
              locked={locked || off}
              lockedLabel={locked ? planLabel(minPlanFor(item)) : off ? 'Turned off' : undefined}
              onOpen={() =>
                locked ? navigate(`/FeaturePreview/${id}`) : navigate(createPageUrl(item.path))
              }
            />
          );
        })}
      </div>
    </section>
  );
}