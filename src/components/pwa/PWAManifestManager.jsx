import { useEffect, useRef } from 'react';

const DEFAULT_ICON = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/6903716269f74fc202bea274/220bd5255_ORDER.png';

/**
 * Shared PWA Manifest Manager - reduces code duplication across PWA apps
 */
export function usePWAManifest({ user, config }) {
  const manifestUrlRef = useRef(null);
  // Holds the global default manifest link while a per-vendor manifest is
  // active, so it can be restored on unmount (SPA navigation back to non-menu
  // pages keeps the site installable with OrderFlow branding).
  const staticLinkRef = useRef(null);

  useEffect(() => {
    if (!user || !config) return;

    const {
      appName,
      shortName,
      description,
      startUrl,
      themeColor,
      backgroundColor = '#ffffff',
      orientation = 'portrait',
      dataAttribute,
      shortcuts = []
    } = config;

    const storeName = user.vendor_store_name || 'OrderFlow';
    const logoUrl = user.vendor_logo_url || DEFAULT_ICON;

    const manifest = {
      name: `${storeName} ${appName}`,
      short_name: shortName,
      description,
      id: '/',
      start_url: startUrl,
      scope: '/',
      display: 'standalone',
      orientation,
      background_color: backgroundColor,
      theme_color: themeColor,
      icons: [
        { src: logoUrl, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: logoUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
      ],
      categories: ['business', 'productivity'],
      shortcuts: shortcuts.map(s => ({
        ...s,
        icons: [{ src: logoUrl, sizes: '192x192' }]
      }))
    };

    // Cleanup previous manifest URL
    if (manifestUrlRef.current) {
      URL.revokeObjectURL(manifestUrlRef.current);
    }

    // Create manifest blob
    const manifestBlob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
    manifestUrlRef.current = URL.createObjectURL(manifestBlob);

    // The global static manifest (see index.html) makes the whole site
    // installable; on per-vendor menu pages we swap it out so the installed
    // app reflects the restaurant's branding rather than OrderFlow's default.
    if (!staticLinkRef.current) {
      const staticLink = document.querySelector('link[rel="manifest"][data-pwa-default="true"]');
      if (staticLink) {
        staticLinkRef.current = staticLink;
        staticLink.remove();
      }
    }

    // Inject or update manifest link
    let manifestLink = document.querySelector(`link[rel="manifest"][${dataAttribute}]`);
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      manifestLink.setAttribute(dataAttribute, 'true');
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = manifestUrlRef.current;

    // Update theme color
    updateMeta('theme-color', themeColor, dataAttribute);

    // Update page title
    document.title = `${storeName} ${appName}`;

    // Apple-specific meta tags
    const appleMetas = [
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { name: 'apple-mobile-web-app-title', content: `${storeName} ${shortName}` }
    ];
    appleMetas.forEach(m => updateMeta(m.name, m.content, dataAttribute));

    // Apple touch icon
    let appleTouchIcon = document.querySelector(`link[rel="apple-touch-icon"][${dataAttribute}]`);
    if (!appleTouchIcon) {
      appleTouchIcon = document.createElement('link');
      appleTouchIcon.rel = 'apple-touch-icon';
      appleTouchIcon.setAttribute(dataAttribute, 'true');
      document.head.appendChild(appleTouchIcon);
    }
    appleTouchIcon.href = logoUrl;

    return () => {
      if (manifestUrlRef.current) {
        URL.revokeObjectURL(manifestUrlRef.current);
        manifestUrlRef.current = null;
      }
      const vendorLink = document.querySelector(`link[rel="manifest"][${dataAttribute}]`);
      if (vendorLink) vendorLink.remove();
      // Restore the global default manifest so non-menu pages stay installable.
      if (staticLinkRef.current) {
        document.head.appendChild(staticLinkRef.current);
        staticLinkRef.current = null;
      }
    };
  }, [user, config]);
}

function updateMeta(name, content, dataAttribute) {
  let meta = document.querySelector(`meta[name="${name}"][${dataAttribute}]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    meta.setAttribute(dataAttribute, 'true');
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export default usePWAManifest;