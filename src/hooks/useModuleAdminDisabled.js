import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { resolvePlatformSettings } from '@/lib/platformSettings';
import { isModuleAdminDisabled } from '@/lib/moduleGate';

// One settings read for the whole app: the SAME queryKey the route guard
// (useModuleGate) and Feature Control (FeatureControlPanel) use, so this adds
// no fetch and a save in the panel invalidates the one cache every surface
// reads. Returns a predicate `(moduleId) => boolean` bound to one vendor, so a
// list can call it inside .map without breaking the rules of hooks.
export function useModuleAdminDisabled(vendorId) {
  const { data: platformSettings } = useQuery({
    queryKey: ['platform-settings-features'],
    queryFn: async () => {
      const all = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return resolvePlatformSettings(all);
    },
    staleTime: 5 * 60 * 1000,
    enabled: !!vendorId,
  });

  return (moduleId) => isModuleAdminDisabled(moduleId, { vendorId, platformSettings });
}