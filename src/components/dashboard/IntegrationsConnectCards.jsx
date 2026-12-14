import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Truck, Receipt, MapPin, CreditCard } from 'lucide-react';
import { NAV_ITEMS_BY_ID, isItemLocked, planLabel, minPlanFor } from '@/lib/vendorNav';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import SetupCard from './SetupCard';

// ROW 1 — "Set up & integrations". Four cards, each one click from the
// dashboard instead of buried in its own screen. Status is read live from the
// same records those screens use — ThirdPartyIntegration for Square,
// DeliveryPartnerConfig for Uber Direct, DeliveryZone for zones — never from a
// cached toggle. Plan-locked cards stay visible with a 🔒 upgrade cue and open
// the upgrade screen, exactly like the rail's locked tabs.
export default function IntegrationsConnectCards({ vendorId, navigate, effectiveTier }) {
  // Admin switches — same rule as the route guard (src/lib/moduleGate.js).
  const adminDisabled = useModuleAdminDisabled(vendorId);

  const { data: uberConfigs = [] } = useQuery({
    queryKey: ['dashboard-uber-config', vendorId],
    queryFn: () => base44.entities.DeliveryPartnerConfig.filter({ vendor_id: vendorId, partner: 'uber_direct' }),
    enabled: !!vendorId,
  });

  const { data: squareIntegrations = [] } = useQuery({
    queryKey: ['dashboard-square-integration', vendorId],
    queryFn: () => base44.entities.ThirdPartyIntegration.filter({ vendor_id: vendorId, integration_type: 'square_pos' }),
    enabled: !!vendorId,
  });

  // Delivery zones: how many zones the vendor has switched on right now.
  const { data: activeZones = 0 } = useQuery({
    queryKey: ['dashboard-active-zones', vendorId],
    queryFn: () => base44.entities.DeliveryZone.count({ vendor_id: vendorId, is_active: true }),
    enabled: !!vendorId,
  });

  // Square card payments: the customer-facing gateway toggle, which only
  // works once the Square account is connected (read above).
  const { data: profile } = useQuery({
    queryKey: ['dashboard-payment-methods', vendorId],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId }),
    enabled: !!vendorId,
  });

  const uberConnected = !!uberConfigs[0]?.is_active;
  const squareIntegration = squareIntegrations[0];
  const squareConnected = squareIntegration?.status === 'connected';
  const squareSandbox = squareConnected && squareIntegration?.credentials?.sandbox_mode === true;
  const squarePaymentsEnabled =
    squareConnected && profile?.[0]?.vendor_payment_methods?.square?.enabled === true;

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
      id: 'square_pos',
      itemId: 'website_channels',
      icon: Receipt,
      title: 'Square POS',
      statusLabel: squareConnected ? (squareSandbox ? 'Sandbox' : 'Connected') : 'Not connected',
      statusTone: squareConnected ? (squareSandbox ? 'warn' : 'on') : 'off',
      actionLabel: squareConnected ? 'Manage' : 'Connect',
      primary: !squareConnected,
      path: createPageUrl('WebsiteChannels'),
    },
    {
      id: 'square_payments',
      // The Square gateway is connected in Store Settings → Payments (the
      // Square connection card + the customer-facing gateway toggle). Never
      // plan-gated: taking cards is available on every plan.
      itemId: null,
      icon: CreditCard,
      title: 'Square Payments',
      statusLabel: squarePaymentsEnabled ? 'Enabled' : 'Not enabled',
      statusTone: squarePaymentsEnabled ? 'on' : 'off',
      actionLabel: squarePaymentsEnabled ? 'Manage' : 'Connect',
      primary: !squarePaymentsEnabled,
      path: `${createPageUrl('StoreSettings')}?tab=payments`,
    },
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
      id: 'uber_direct',
      itemId: 'delivery',
      icon: Truck,
      title: 'Uber Direct',
      statusLabel: uberConnected ? 'Connected' : 'Not set up',
      statusTone: uberConnected ? 'on' : 'off',
      actionLabel: uberConnected ? 'Manage' : 'Connect',
      primary: !uberConnected,
      path: `${createPageUrl('OrderManagement')}?view=board`,
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="vd-h2">Set up &amp; integrations</h2>
        <p className="text-[12px] text-vd-meta">Connect the services that power your store</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-[1100px]:grid-cols-4">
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