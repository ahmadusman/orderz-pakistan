import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { getCustomDomain } from '@/lib/subdomain-config';

const INDEXABLE = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
const NOINDEX = 'noindex, nofollow';

function setRobots(content) {
  let meta = document.querySelector('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'robots';
    document.head.appendChild(meta);
  }
  meta.content = content;
}

/**
 * Controls the robots meta tag for customer-facing menu pages.
 *
 * Rule: only claimed, published vendors served from their OWN custom domain
 * are indexable. Everything else (unclaimed listings, preview/unpublished
 * stores, or any menu served from the platform / subdomain URL) is noindex.
 *
 * Custom-domain ownership is confirmed server-side via resolveVendorDomain
 * (which works for anonymous visitors, unlike a client DomainMapping query
 * that RLS would block). On non-custom domains no extra call is made and the
 * page stays noindex (the SEOIndexController default for these routes).
 */
export function useVendorRobotsMeta({ profile, vendorId, enabled = true }) {
  const customDomain = getCustomDomain();

  const { data: domainOwner } = useQuery({
    queryKey: ['robots-domain-owner', customDomain],
    queryFn: async () => {
      const res = await base44.functions.invoke('resolveVendorDomain', { domain: customDomain });
      return res.data?.vendor_id || null;
    },
    enabled: enabled && !!customDomain,
    staleTime: 30 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (!enabled) return;
    // While the profile/domain are still resolving, keep the safe noindex default.
    if (!profile) return;

    const isUnclaimed = profile.claim_status === 'unclaimed';
    const isPreview = profile.is_preview_mode === true;
    const isOwnCustomDomain = !!customDomain && !!vendorId && domainOwner === vendorId;

    const indexable = !isUnclaimed && !isPreview && isOwnCustomDomain;
    setRobots(indexable ? INDEXABLE : NOINDEX);
  }, [profile, customDomain, domainOwner, vendorId]);
}