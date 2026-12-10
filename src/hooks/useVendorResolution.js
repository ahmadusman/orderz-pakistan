import { useState, useEffect, useMemo, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { getSubdomainFromHostname, getCustomDomain } from '@/lib/subdomain-config';
import { resolveOverlay } from '@/lib/seasonalOverlay';

// Last menu this device successfully loaded, per vendor — the fallback the
// customer keeps browsing with when the network is gone.
const SNAPSHOT_PREFIX = 'of_menu_snapshot_';

function writeMenuSnapshot(key, data) {
  if (!key) return;
  try {
    localStorage.setItem(`${SNAPSHOT_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // Quota or private mode — the service worker cache still covers offline.
  }
}

function readMenuSnapshot(key) {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the current vendor from (in priority order):
 *   1. ?vendor=<id-or-slug> query param (a 24-char hex value is treated as a vendor id; any other value is treated as a vendor slug)
 *   2. custom domain (via resolveVendorDomain)
 *   3. subdomain of MAIN_DOMAIN (e.g. <slug>.orderz.online)
 *   4. ?slug=<slug> query param
 *
 * Data is loaded through the public `getPublicMenu` backend function (service role),
 * so it works for unauthenticated customers visiting a subdomain / custom domain.
 *
 * Returns { vendorId, profile, categories, menuItems, isLoading, error }.
 */
export function useVendorResolution(searchParams, options = {}) {
  const preview = options?.preview;
  const vendorIdFromQuery = searchParams.get('vendor');
  const slugFromQuery = searchParams.get('slug');
  const subdomain = useMemo(() => getSubdomainFromHostname(), []);
  const customDomain = useMemo(() => getCustomDomain(), []);
  // A ?vendor= value may be a real vendor id (24-char Mongo ObjectId OR a UUID
  // such as 5b68daf9-6113-4a7a-89b4-d35591f07714) OR a vendor slug/name
  // (e.g. "eastside-shawarma"). Only treat it as an id when it matches an id
  // format; otherwise treat it as a vendor slug.
  const ID_PATTERN = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  const vendorParamIsId = vendorIdFromQuery && ID_PATTERN.test(vendorIdFromQuery);
  const vendorSlugFromParam = vendorIdFromQuery && !vendorParamIsId ? vendorIdFromQuery : null;
  const [vendorId, setVendorId] = useState(vendorParamIsId ? vendorIdFromQuery : null);

  const { data: domainResolution } = useQuery({
    queryKey: ['domain-resolution', customDomain],
    queryFn: async () => (await base44.functions.invoke('resolveVendorDomain', { domain: customDomain })).data,
    enabled: !preview && !!customDomain && !vendorId,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const resolvedVendorId = vendorId || domainResolution?.vendor_id || null;
  const effectiveSlug = subdomain || slugFromQuery || vendorSlugFromParam || null;

  // Single server-cached, service-role request — bundles profile + categories +
  // menu items. Works for unauthenticated customers (no user auth required).
  const { data: menuData, isLoading, error } = useQuery({
    // A reconnect must always revalidate prices/availability, even if the last
    // (offline) copy is younger than staleTime.
    refetchOnReconnect: 'always',
    // Same key as WebMenu's own getPublicMenu query — when CustomerMenu is
    // mounted inside WebMenu (phone-width web visitors) react-query dedupes
    // the two into a single network call. Both consumers read the identical
    // payload shape (profile/categories/menuItems/popular_item_ids/overlay).
    queryKey: ['public-menu', resolvedVendorId || effectiveSlug],
    queryFn: async () => {
      const key = resolvedVendorId || effectiveSlug;
      const payload = resolvedVendorId
        ? { vendor_id: resolvedVendorId }
        : { vendor_slug: effectiveSlug };
      try {
        const res = await base44.functions.invoke('getPublicMenu', payload);
        if (!res.data || !res.data.profile) {
          throw new Error('Vendor not found');
        }
        writeMenuSnapshot(key, res.data);
        return res.data;
      } catch (err) {
        // Offline (or the request failed): show the last menu this device
        // viewed so the customer can keep browsing. The next successful fetch
        // replaces it, and the server still prices every order at submit time.
        const snapshot = readMenuSnapshot(key);
        if (snapshot) return snapshot;
        throw err;
      }
    },
    enabled: !preview && (!!resolvedVendorId || !!effectiveSlug),
    staleTime: 2 * 60 * 1000,
    retry: 1,
  });

  const profile = menuData?.profile || null;
  const overlay = menuData?.overlay || null;
  const categories = menuData?.categories || [];
  const menuItems = menuData?.menuItems || [];
  // Keep the active overlay in a ref so the realtime subscription (which fires
  // outside the render cycle) can re-layer it onto a live profile update.
  const activeOverlayRef = useRef(null);
  activeOverlayRef.current = overlay;

  // Live theme enforcement: when the vendor saves a design change in the
  // Design Studio, the PublicVendorProfile is updated and this realtime
  // subscription fires on any open customer Mobile Menu, applying the new
  // theme (colors, layout_variant, etc.) instantly — no manual refresh and
  // no waiting for the 2-minute getPublicMenu cache.
  const [liveProfile, setLiveProfile] = useState(null);
  useEffect(() => {
    if (preview) return;
    if (!profile?.vendor_id) return;
    const unsubscribe = base44.entities.PublicVendorProfile.subscribe((event) => {
      if (!event || !event.data) return;
      if ((event.type === 'update' || event.type === 'create') && event.data.vendor_id === profile.vendor_id) {
        const live = event.data;
        if (activeOverlayRef.current) {
          const { design } = resolveOverlay(
            live.design_config || {},
            [activeOverlayRef.current],
            live.vendor_timezone || profile?.vendor_timezone || 'UTC',
          );
          // Carry the server-computed `tables` projection (added by getPublicMenu,
          // not a PublicVendorProfile field) across live profile updates so a
          // design change mid-session never drops dine-in table tracking.
          setLiveProfile({ ...live, design_config: design, tables: profile.tables });
        } else {
          setLiveProfile({ ...live, tables: profile.tables });
        }
      }
    });
    return unsubscribe;
  }, [profile?.vendor_id]);

  // Once a slug/custom-domain-resolved profile loads, persist the real vendor id
  // so downstream effects (PWA install prompt, localStorage keys) use it.
  useEffect(() => {
    if (preview) return;
    if (profile?.vendor_id && profile.vendor_id !== vendorId) {
      setVendorId(profile.vendor_id);
    }
  }, [profile, vendorId]);

  // Record a public-link visit once per browser session per vendor, so admins
  // can see who viewed a vendor's link and from approximately where. When the
  // currently logged-in user matches the vendor being viewed, flag it as an
  // owner visit so admins know the restaurant checked their own link.
  useEffect(() => {
    if (preview) return;
    if (!profile?.vendor_id) return;
    const key = `of_visit_${profile.vendor_id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* ignore */ }

    (async () => {
      let isOwner = false;
      try {
        const authed = await base44.auth.isAuthenticated();
        if (authed) {
          const me = await base44.auth.me();
          if (me && me.id === profile.vendor_id) isOwner = true;
        }
      } catch { /* ignore auth errors on public menu */ }

      base44.functions
        .invoke('trackListingView', {
          vendor_id: profile.vendor_id,
          vendor_name: profile.vendor_store_name || '',
          profile_id: profile.id,
          source: 'web_menu',
          is_owner: isOwner,
          referrer: typeof document !== 'undefined' ? document.referrer || '' : ''
        })
        .catch(() => { /* analytics should never break the menu */ });
    })();
  }, [profile?.vendor_id]);

  if (preview) {
    return {
      vendorId: preview.profile?.vendor_id || null,
      profile: preview.profile,
      categories: preview.categories || [],
      menuItems: preview.menuItems || [],
      popularItemIds: preview.popular_item_ids || [],
      isLoading: false,
      error: null,
      overlay: preview.overlay || null,
    };
  }
  return { vendorId, profile: liveProfile || profile, categories, menuItems, popularItemIds: menuData?.popular_item_ids || [], isLoading, error, overlay };
}