import React, { useEffect } from 'react';
import { createPageUrl } from '@/utils';

// PWA Manifest Generator Component with Cache Management.
// Injects a real per-vendor manifest link (served by getPublicMenu) plus the
// iOS meta tags and apple-touch-icon so "Add to Home Screen" opens this
// restaurant's menu as its own app. Extracted verbatim from CustomerMenu.jsx.
// In Design Studio preview mode it never touches the document head or caches.
export default function PWAManifestGenerator({ vendor, pwaConfig, previewMode }) {
  useEffect(() => {
    // In Design Studio preview, never inject a manifest, set document.title,
    // register a service worker, or touch caches — the live menu is unaffected.
    if (previewMode) return;
    // CRITICAL: Always generate a manifest so iOS "Add to Home Screen" opens
    // the restaurant menu (not the landing page). Use PWA config for branding
    // if available, otherwise fall back to vendor info / defaults.
    const vendorId = vendor?.vendor_id || vendor?.id;
    if (!vendorId) return;

    const startUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${vendorId}`;

    const manifest = {
      name: pwaConfig?.app_name || vendor.vendor_store_name || 'Restaurant Menu',
      short_name: pwaConfig?.app_short_name || vendor.vendor_store_name?.substring(0, 12) || 'Menu',
      description: pwaConfig?.app_description || vendor.vendor_description || 'Order from our menu',
      start_url: startUrl,
      scope: `${window.location.origin}${createPageUrl('CustomerMenu')}`, // Scope for menu pages
      id: `orderflow-vendor-${vendorId}`, // CRITICAL: Unique ID per vendor for browser to recognize as different apps
      display: 'standalone',
      background_color: pwaConfig?.app_background_color || '#FFFFFF',
      theme_color: pwaConfig?.app_theme_color || vendor?.design_config?.primary_color || '#3B82F6',
      orientation: 'portrait',
      icons: pwaConfig?.app_icon_url ? [
        {
          src: pwaConfig?.app_icon_url,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        },
        {
          src: pwaConfig?.app_icon_url,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ] : []
    };

    console.log('✅ Generating PWA Manifest for vendor:', vendorId);
    console.log('📱 Manifest data:', manifest);

    // Check for version changes and clear cache if needed
    const storedVersion = localStorage.getItem(`pwa_version_${vendorId}`);
    const currentVersion = pwaConfig?.version ? String(pwaConfig.version) : null;
    
    if (currentVersion && storedVersion !== currentVersion) {
      console.log('🔄 PWA version changed! Refreshing service workers...');
      console.log('Previous version:', storedVersion);
      console.log('Current version:', currentVersion);

      // Narrow cache cleanup: only drop caches owned by this app's own
      // versioned namespaces (of-*). We must NOT delete caches the install
      // worker or the FCM worker rely on, and we must NOT call
      // registration.unregister() — that used to wipe the install worker at
      // "/", breaking PWA install. Asking the install worker to update is
      // enough to pick up the new version.
      if ('caches' in window) {
        caches.keys().then(names => {
          names.forEach(name => {
            if (name.startsWith('of-')) caches.delete(name);
          });
        });
      }

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
          registrations.forEach(registration => {
            // Update only; never unregister from here.
            registration.update().catch(() => {});
          });
        });
      }

      // Update stored version
      localStorage.setItem(`pwa_version_${vendorId}`, currentVersion);

      console.log('✅ Refresh complete. New version:', currentVersion);
      
      // Show notification to user
      const showUpdateNotification = () => {
        const notification = document.createElement('div');
        notification.style.cssText = `
          position: fixed;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 16px 24px;
          border-radius: 12px;
          box-shadow: 0 10px 40px rgba(0,0,0,0.3);
          z-index: 10000;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 14px;
          font-weight: 600;
          animation: slideDown 0.5s ease-out;
        `;
        notification.innerHTML = '✨ App updated! Fresh content loaded.';
        document.body.appendChild(notification);
        
        setTimeout(() => {
          notification.style.animation = 'slideUp 0.5s ease-out';
          setTimeout(() => notification.remove(), 500);
        }, 3000);
      };
      
      // Only show notification if not first visit
      if (storedVersion) {
        setTimeout(showUpdateNotification, 1000);
      }
    } else if (currentVersion) {
      console.log('✅ PWA version matches. Version:', currentVersion);
      // Store version if not stored yet
      if (!storedVersion) {
        localStorage.setItem(`pwa_version_${vendorId}`, currentVersion);
      }
    }

    // Serve a REAL per-vendor manifest from a URL (never a blob — iOS Safari
    // cannot read blob manifests). The getPublicMenu function returns it with
    // Content-Type application/manifest+json and a unique `id` per vendor, so
    // each restaurant installs as a distinct app instead of sharing the
    // global "/" identity. On a custom domain the menu lives at the domain
    // root, so mode=root collapses id/start_url/scope to that domain.
    const cpath = window.location.pathname;
    const mode = (cpath === '/AppMenu' || cpath === '/CustomerMenu') ? 'menu' : 'root';
    const manifestUrl = `${window.location.origin}/functions/getPublicMenu?vendor=${encodeURIComponent(vendorId)}&manifest=1&mode=${mode}&origin=${encodeURIComponent(window.location.origin)}&start_path=${encodeURIComponent(cpath + window.location.search)}&menu_path=${encodeURIComponent(cpath)}`;
    // Remove every existing manifest link (including the global default) so
    // only the per-vendor manifest is ever present on vendor pages.
    document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove());
    const manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    manifestLink.href = manifestUrl;
    document.head.appendChild(manifestLink);

    // Add meta tags for PWA
    const metaTags = [
      { name: 'application-name', content: manifest.name },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { name: 'apple-mobile-web-app-title', content: manifest.short_name },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'theme-color', content: manifest.theme_color }
    ];

    metaTags.forEach(({ name, content }) => {
      let meta = document.querySelector(`meta[name="${name}"]`);
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = name;
        document.head.appendChild(meta);
      }
      meta.content = content;
    });

    // iOS falls back to document.title when apple-mobile-web-app-title is
    // absent/invalid; without this the static "OrderFlow" title from
    // index.html would show as the home-screen name.
    document.title = manifest.name;

    // Add apple-touch-icon. iOS reads THIS link tag (not the manifest icons
    // array) for the home-screen icon, so it must be the vendor's own logo.
    // Explicit PWA icon first, then the vendor logo — never the OrderFlow
    // default from index.html. Without this, a vendor that uploaded a logo
    // but no dedicated PWA icon would get the OrderFlow icon on iOS.
    const appleIconSrc = pwaConfig?.app_icon_url || vendor?.vendor_logo_url;
    if (appleIconSrc) {
      let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
      if (!appleIcon) {
        appleIcon = document.createElement('link');
        appleIcon.rel = 'apple-touch-icon';
        document.head.appendChild(appleIcon);
      }
      appleIcon.href = appleIconSrc;
    }

    console.log('✅ PWA Manifest injected into page successfully');

    // Add CSS for notifications
    if (!document.getElementById('pwa-notification-styles')) {
      const style = document.createElement('style');
      style.id = 'pwa-notification-styles';
      style.textContent = `
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(-100px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
        @keyframes slideUp {
          from {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
          to {
            opacity: 0;
            transform: translateX(-50%) translateY(-100px);
          }
        }
      `;
      document.head.appendChild(style);
    }

  }, [vendor, pwaConfig]);

  return null; // This component doesn't render anything
}