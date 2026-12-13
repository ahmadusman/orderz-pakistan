import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { resolvePlatformSettings } from '@/lib/platformSettings';
import { getPlanCatalog, getPlans } from '@/lib/plans';

// One read of PlatformSettings 'main' for every plan/price surface. Returns the
// full catalog (hidden packages included, so a legacy subscriber's name and
// price still resolve) plus the sellable plans. Reading through
// getPlanCatalog/getPlans also refreshes the module cache the synchronous
// helpers (vendorNav.getPlanByTier, planOptions, formatPackageName) read, and
// subscribing here makes the component re-render when the admin changes a
// package — which is what keeps billing, gates and admin lists in sync.
export default function usePlans() {
  const { data: settings } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => {
      const records = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return resolvePlatformSettings(records);
    },
    staleTime: 60 * 1000,
  });

  const catalog = getPlanCatalog(settings);
  return { settings, catalog, plans: getPlans(settings) };
}