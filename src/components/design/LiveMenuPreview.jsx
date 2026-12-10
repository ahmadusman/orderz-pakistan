import { useState, useEffect, useMemo, useRef } from 'react';
import WebMenu from '@/pages/WebMenu';
import CustomerMenu from '@/pages/CustomerMenu';
import { base44 } from '@/api/base44Client';
import { buildSubdomainUrl } from '@/lib/subdomain-config';
import PhoneFrame, { PHONE_OUTER } from './PhoneFrame';
import TabletFrame, { TABLET_OUTER } from './TabletFrame';
import BrowserFrame, { BROWSER_OUTER } from './BrowserFrame';

// Replaces the parallel WebMenuPreview / MenuMobilePreview renderers.
// Mounts the REAL customer-menu component (WebMenu for tablet/desktop,
// CustomerMenu for mobile) inside a scaled device frame, passing the DRAFT
// design_config and the vendor's real menu data. previewMode suppresses every
// side effect (data fetch, PWA manifest, service worker, document.title,
// geolocation, analytics, order placement) so the preview can never write data
// or affect the live menu. Safe interactions (tap a category, open an item)
// work because only side effects are gated, not rendering.
//
// Each frame keeps a TRUE fixed viewport (mobile 440×956, tablet 1024×1366,
// desktop 1280×800) and scales the WHOLE frame to fit the pane — the content
// itself is never transformed, so layout breakpoints behave as on the real
// device. All screens scroll without a visible scrollbar.

const DEVICE = {
  mobile: { outer: PHONE_OUTER, maxH: 640 },
  tablet: { outer: TABLET_OUTER, maxH: 560 },
  desktop: { outer: BROWSER_OUTER, maxH: 560 },
};

// The vendor's real menu URL for the browser-chrome address bar: their custom
// domain when configured (verified + SSL active), else their orderz.online
// slug URL — never a placeholder. Sample vendors (admin template preview)
// carry vendor_slug directly, so no fetch is needed there.
function useMenuUrl(user) {
  const [url, setUrl] = useState(() =>
    user?.vendor_slug ? buildSubdomainUrl(user.vendor_slug) : null
  );

  useEffect(() => {
    if (!user?.id || user.vendor_slug) return;
    let cancelled = false;
    (async () => {
      try {
        const mappings = await base44.entities.DomainMapping.filter({ vendor_id: user.id, is_active: true });
        const live = mappings.find((m) => m.is_verified && m.ssl_status === 'active');
        if (cancelled) return;
        if (live?.domain) { setUrl(`https://${live.domain}`); return; }
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
        if (cancelled) return;
        const slug = profiles[0]?.vendor_slug;
        setUrl(slug ? buildSubdomainUrl(slug) : null);
      } catch { /* falls back to the slug-derived URL at render */ }
    })();
    return () => { cancelled = true; };
  }, [user?.id, user?.vendor_slug]);

  return url;
}

export default function LiveMenuPreview({ device, config, user, categories, menuItems, banners, popularItemIds = [], currency }) {
  const ref = useRef(null);
  const d = DEVICE[device] || DEVICE.desktop;
  const [scale, setScale] = useState(0.6);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Scale the whole frame (bezel/chrome + true-size screen) to fit the pane
    // width and the height cap — the viewport inside stays at real device size.
    const update = () => setScale(Math.min(1, (el.clientWidth - 16) / d.outer.w, d.maxH / d.outer.h));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [d.outer.w, d.outer.h, d.maxH, device]);

  // Build a PublicVendorProfile-shaped profile from the vendor's User record +
  // the DRAFT design_config + banners. The live menu reads profile.design_config,
  // so passing the draft here is what makes unpublished changes visible.
  const profile = useMemo(() => ({
    ...user,
    vendor_id: user?.id,
    design_config: config,
    vendor_banners: banners || [],
    is_preview_mode: false,
    claim_status: 'claimed',
  }), [user, config, banners]);

  const previewData = useMemo(() => ({
    profile,
    categories: categories || [],
    menuItems: menuItems || [],
    popular_item_ids: popularItemIds || [],
    schedules: [],
    overlay: null,
  }), [profile, categories, menuItems, popularItemIds]);

  const fetchedUrl = useMenuUrl(user);
  // Last-resort derivation mirrors the slug generator: store name → slug.
  const menuUrl = fetchedUrl || buildSubdomainUrl(
    String(user?.vendor_store_name || 'menu').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  );

  const pane = (frame) => (
    <div ref={ref} className="flex w-full justify-center">{frame}</div>
  );

  if (device === 'mobile') {
    return pane(
      <PhoneFrame scale={scale}>
        <CustomerMenu previewMode previewData={previewData} />
      </PhoneFrame>
    );
  }

  if (device === 'tablet') {
    return pane(
      <TabletFrame scale={scale}>
        <WebMenu previewMode previewData={previewData} />
      </TabletFrame>
    );
  }

  return pane(
    <BrowserFrame scale={scale} url={menuUrl}>
      <WebMenu previewMode previewData={previewData} />
    </BrowserFrame>
  );
}