import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { resolveModuleGate } from '@/lib/moduleGate';
import { resolvePlatformSettings } from '@/lib/platformSettings';
import { MODULE_ADMIN_FLAG } from '@/lib/vendorNav';

/**
 * Route-level module guard. Resolves the effective vendor (so admin
 * impersonation evaluates the *impersonated* vendor's entitlement, not the
 * admin's), then checks plan entitlement + admin feature flag via the shared
 * resolveModuleGate decision function.
 *
 * `allowUrlVendor` (default false): for public tablet surfaces opened via a
 * `?vendor=` URL param (Kiosk, Token Queue, Waiter). When true and a `?vendor=`
 * param is present, the vendor's plan is read from the public-readable
 * PublicVendorProfile (subscription_package) instead of requiring a logged-in
 * session — so a kitchen tablet with the vendor baked into the link still works
 * without a vendor login, while a non-entitled vendor's surface is blocked.
 *
 * Returns { status: 'loading' | 'locked' | 'admin_disabled' | 'entitled', user }
 */
export function useModuleGate(moduleId, { allowUrlVendor = false } = {}) {
  const urlVendorId = allowUrlVendor
    ? new URLSearchParams(window.location.search).get('vendor')
    : null;

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();

  // Public-tablet path: vendor comes from ?vendor=, resolved via PublicVendorProfile.
  const usePublicProfile = !!urlVendorId && (!effectiveUser || effectiveUser.id !== urlVendorId);
  const { data: publicProfile, isLoading: profileLoading } = useQuery({
    queryKey: ['public-profile-plan', urlVendorId],
    queryFn: async () => {
      const r = await base44.entities.PublicVendorProfile.filter({ vendor_id: urlVendorId });
      return r[0] || null;
    },
    enabled: usePublicProfile,
    staleTime: 60 * 1000,
  });

  // Admin feature flag comes from PlatformSettings — read on BOTH paths, so an
  // admin switch also applies to a kitchen/kiosk tablet opened with ?vendor=.
  // A failed read leaves platformSettings undefined: callers then fall back to
  // plan-only (fail open), never a hard block.
  const flagKey = MODULE_ADMIN_FLAG[moduleId];
  const { data: platformSettings, isLoading: settingsLoading } = useQuery({
    queryKey: ['platform-settings-features'],
    queryFn: async () => {
      const all = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return resolvePlatformSettings(all);
    },
    staleTime: 5 * 60 * 1000,
    enabled: !!flagKey && (usePublicProfile || !!effectiveUser),
  });

  if (usePublicProfile) {
    if (profileLoading || !publicProfile) return { status: 'loading', user: null, moduleId };
    // Wait for the admin flags too, but only while the read is in flight: on a
    // fetch error settingsLoading is false and platformSettings stays undefined,
    // so the tablet resolves on the plan alone instead of hanging.
    if (flagKey && settingsLoading) return { status: 'loading', user: null, moduleId };
    // Synthetic user (id = the vendor's User.id from ?vendor=) so
    // resolveModuleGate reads both the plan and this vendor's overrides.
    const syntheticUser = { id: urlVendorId, subscription_package: publicProfile.subscription_package };
    return resolveModuleGate(moduleId, syntheticUser, platformSettings ?? null);
  }

  // Loading while the vendor resolves, or (for admin-flagged modules) until
  // PlatformSettings is fetched — never flash the page before the gate resolves.
  const needsSettings = !!flagKey && settingsLoading && !platformSettings;
  if (resolvingVendor || !effectiveUser || needsSettings) {
    return { status: 'loading', user: effectiveUser, moduleId };
  }

  return resolveModuleGate(moduleId, effectiveUser, platformSettings);
}