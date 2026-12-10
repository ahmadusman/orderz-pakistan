import { useEffect } from 'react';
import { STANDALONE_APPS } from '@/lib/standaloneApps';

// Swaps the page's manifest so a standalone operational screen installs as its
// own app: unique manifest id + start_url (`<route>?app=1`) + its own name and
// icon, instead of the global OrderFlow manifest. Also fixes the iOS
// home-screen identity (apple-touch-icon + apple-mobile-web-app-title +
// document.title — iOS reads these, not the manifest icons).
//
// Rendered once at the top of each standalone screen. In-dashboard pages never
// mount it, so their head tags are untouched.
export default function StandaloneManifest({ appKey }) {
  useEffect(() => {
    const app = STANDALONE_APPS[appKey];
    if (!app) return;

    document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove());
    const manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    manifestLink.href = app.manifest;
    document.head.appendChild(manifestLink);

    const setMeta = (name, content) => {
      let meta = document.querySelector(`meta[name="${name}"]`);
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = name;
        document.head.appendChild(meta);
      }
      meta.content = content;
    };
    setMeta('application-name', app.name);
    setMeta('apple-mobile-web-app-title', app.appleTitle);
    setMeta('theme-color', app.themeColor);

    let icon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'apple-touch-icon';
      document.head.appendChild(icon);
    }
    icon.href = app.icon;

    document.title = app.name;
  }, [appKey]);

  return null;
}