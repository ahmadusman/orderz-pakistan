// Per-vendor PWA manifest builder. Shared by the getPublicMenu manifest
// endpoint so the logic isn't duplicated. Returns a plain manifest object;
// the caller is responsible for serializing it and setting Content-Type.
//
// The critical field is `id` — browsers use it as the unique identity of an
// installed app. Two vendors must never share one. We derive it from the
// vendor's own menu URL (which contains the vendor id), so each restaurant
// installs as a distinct app. On a custom domain the menu lives at the root,
// so id/start_url/scope collapse to the domain root (still unique per domain).

const PLATFORM_DEFAULT_ICON =
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

function shortName(name) {
  if (!name) return 'Menu';
  const n = String(name).trim();
  return n.length <= 12 ? n : n.substring(0, 12);
}

// Infer an icon MIME type from the URL extension. The manifest `type` field is
// optional but Chrome prefers it present; when we can't tell, omit it and let
// the browser sniff.
function iconType(src) {
  if (!src) return undefined;
  const m = String(src).toLowerCase().match(/\.(png|jpe?g|webp|svg|gif)$/);
  if (!m) return undefined;
  const ext = m[1];
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'svg') return 'image/svg+xml';
  return `image/${ext}`;
}

function buildIcon(src) {
  const icon = { src, sizes: '192x192', purpose: 'any' };
  const type = iconType(src);
  if (type) icon.type = type;
  return icon;
}

export function buildVendorManifest(profile, opts) {
  const { origin, mode, startPath, menuPath } = opts; // mode: 'menu' (main domain) | 'root' (custom domain)
  const vendorId = profile.vendor_id;
  const pwa = profile.pwa_config || {};
  const design = profile.design_config || {};

  const safeOrigin = origin || '';

  // Path-exact start_url: when the client passes the exact installing URL
  // (startPath = path+query, e.g. /CustomerMenu?vendor=<id> or /AppMenu?slug=<slug>),
  // use it verbatim so an installed app opens the same URL it was installed
  // from. menuPath (path only) drives `scope`. Both must be same-origin relative
  // paths (start with '/'); otherwise fall back to the canonical defaults.
  const isRel = (s) => typeof s === 'string' && s.startsWith('/');
  let startUrl;
  let scope;
  if (isRel(startPath)) {
    startUrl = `${safeOrigin}${startPath}`;
    const pathOnly = isRel(menuPath) ? menuPath : startPath.split('?')[0];
    scope = `${safeOrigin}${pathOnly}`;
  } else if (mode === 'root') {
    startUrl = `${safeOrigin}/`;
    scope = `${safeOrigin}/`;
  } else {
    startUrl = `${safeOrigin}/AppMenu?vendor=${encodeURIComponent(vendorId)}`;
    scope = `${safeOrigin}/AppMenu`;
  }

  const name = pwa.app_name || profile.vendor_store_name || 'Restaurant Menu';
  const short_name = pwa.app_short_name || shortName(profile.vendor_store_name);
  const description =
    pwa.app_description || profile.vendor_description || 'Order from our menu';

  const themeColor = pwa.app_theme_color || design.primary_color || '#3B82F6';
  const bgColor =
    pwa.app_background_color || design.background_color || '#FFFFFF';

  // Vendor's own logo first, then explicit PWA icon, then a neutral platform
  // default. Never another vendor's logo.
  const iconSrc = pwa.app_icon_url || profile.vendor_logo_url || PLATFORM_DEFAULT_ICON;

  const icons = [
    { ...buildIcon(iconSrc), sizes: '192x192', purpose: 'any' },
    { ...buildIcon(iconSrc), sizes: '512x512', purpose: 'any' },
    { ...buildIcon(iconSrc), sizes: '192x192', purpose: 'maskable' },
    { ...buildIcon(iconSrc), sizes: '512x512', purpose: 'maskable' },
  ];

  return {
    name,
    short_name,
    description,
    id: startUrl,
    start_url: startUrl,
    scope,
    display: 'standalone',
    orientation: 'any',
    background_color: bgColor,
    theme_color: themeColor,
    categories: ['business', 'food'],
    icons,
  };
}