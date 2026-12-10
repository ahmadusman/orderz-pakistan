// Origin used for CUSTOMER-FACING links (QR codes, printed menu URLs).
//
// window.location.origin is correct on the published app, vendor subdomains
// and custom domains — but inside the Base44 builder / live preview the
// origin is a builder host (app.base44.com or preview--*.base44.app) that
// real customers cannot open: scanning such a QR lands them on the Base44
// main app instead of the restaurant menu. Anywhere a link is printed for
// customers, use getPublicOrigin() instead of window.location.origin.
export const PUBLISHED_APP_URL = 'https://orderz.online';

export function getPublicOrigin() {
  if (typeof window === 'undefined') return PUBLISHED_APP_URL;
  const host = window.location.hostname;
  // Builder console, per-build preview hosts AND the *.base44.app deploy
  // domain are not the canonical customer surface — a QR code or printed
  // link built on any of them carries the production origin instead.
  // Every other host (orderz.online, vendor subdomain, custom domain,
  // localhost dev) is used exactly as-is.
  if (host === 'app.base44.com' || host.endsWith('.base44.app')) {
    return PUBLISHED_APP_URL;
  }
  return window.location.origin;
}