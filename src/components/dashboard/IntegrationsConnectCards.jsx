import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Bike, MapPin } from 'lucide-react';
import { NAV_ITEMS_BY_ID, isItemLocked, planLabel, minPlanFor } from '@/lib/vendorNav';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import SetupCard from './SetupCard';

// ROW 1 — "Set up & integrations". Two cards, each one click from the
// dashboard instead of buried in its own screen. Status is read live from the
// same records those screens use — DeliveryZone for zones, ThirdPartyIntegration
// for Pandago — never from a cached toggle. Plan-locked cards stay visible with
// a 🔒 upgrade cue and open the upgrade screen, exactly like the rail's locked
// tabs. Square POS / Square Payments were removed here: they are not offered in
// the Pakistan market.
export default function IntegrationsConnectCards({ vendorId, navigate, effectiveTier }) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);

  // Pandago status comes from the server, not the record: "connected" means the
  // credentials passed Test connection (the secrets never reach the browser).
  const { data: pandagoConfig } = useQuery({
    queryKey: ['pandago-config', vendorId],
    queryFn: () => base44.functions.invoke('managePandago', { action: 'get_config', vendor_id: vendorId }).then((r) => r.data),
    enabled: !!vendorId,
  });

  // Delivery zones: how many zones the vendor has switched on right now.
  const { data: activeZones = 0 } = useQuery({
    queryKey: ['dashboard-active-zones', vendorId],
    queryFn: () => base44.entities.DeliveryZone.count({ vendor_id: vendorId, is_active: true }),
    enabled: !!vendorId,
  });

  const pandagoConnected = pandagoConfig?.config?.ready === true;

  // Plan gate for one card: locked cards route to the upgrade screen for that
  // module, carrying the plan that includes it as the 🔒 label.
  const gate = (itemId) => {
    const item = NAV_ITEMS_BY_ID[itemId];
    const locked = !!item && isItemLocked(item, effectiveTier);
    const off = !!item && !locked && adminDisabled(item.id);
    return {
      locked: locked || off,
      lockedLabel: locked ? planLabel(minPlanFor(item)) : off ? 'Turned off' : undefined,
      planLocked: locked,
    };
  };
  const open = (itemId, path) => {
    // Only a PLAN lock opens the upgrade screen; an admin-disabled module opens
    // the page, which renders the "turned off" screen.
    if (gate(itemId).planLocked) { navigate(`/FeaturePreview/${itemId}`); return; }
    navigate(path);
  };

  const cards = [
    {
      id: 'delivery_zones',
      itemId: 'delivery_zones',
      icon: MapPin,
      title: 'Delivery Zone',
      statusLabel: activeZones > 0 ? `${activeZones} active` : 'Not set up',
      statusTone: activeZones > 0 ? 'on' : 'off',
      actionLabel: activeZones > 0 ? 'Edit' : 'Set up',
      primary: activeZones === 0,
      path: createPageUrl('DeliveryZoneManagement'),
    },
    {
      id: 'pandago',
      itemId: 'delivery',
      icon: Bike,
      title: 'Pandago',
      statusLabel: pandagoConnected ? 'Connected' : 'Not set up',
      statusTone: pandagoConnected ? 'on' : 'off',
      actionLabel: pandagoConnected ? 'Manage' : 'Connect',
      primary: !pandagoConnected,
      path: `${createPageUrl('OrderManagement')}?view=board`,
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="vd-h2">Set up &amp; integrations</h2>
        <p className="text-[12px] text-vd-meta">Connect the services that power your store</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map(({ id, itemId, path, ...card }) => {
          const g = itemId ? gate(itemId) : { locked: false };
          return (
            <SetupCard
              key={id}
              {...card}
              locked={g.locked}
              lockedLabel={g.lockedLabel}
              onOpen={() => (itemId ? open(itemId, path) : navigate(path))}
            />
          );
        })}
      </div>
    </section>
  );
}