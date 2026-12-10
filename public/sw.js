// OrderFlow service worker — app shell + customer menu offline support.
//
// Strategies:
//   - navigations: network-first, falling back to the cached shell HTML, so the
//     app opens (and the router resolves) with no connection at all
//   - hashed build assets (/assets/…, JS + CSS): cache-first, filled on first fetch
//   - fonts: cache-first (gstatic) / stale-while-revalidate (googleapis)
//   - menu & product images: cache-first with a bounded cache + background refresh
//   - menu data (getPublicMenu): the last saved copy is served whenever the
//     network can't answer, and every successful response replaces it — so
//     reconnecting revalidates prices/availability automatically
//   - every other /functions/ call (orders, payments, auth): never intercepted,
//     so nothing is ever submitted or queued offline
//
// Registered only in production builds (see src/main.jsx) so the Base44 builder
// preview is untouched. The POS till relies on the shell + asset rules below.

const SHELL_CACHE = 'of-shell-v2';
const ASSET_CACHE = 'of-assets-v2';
const MENU_CACHE = 'of-menu-v2';
const IMAGE_CACHE = 'of-images-v2';
const IMAGE_LIMIT = 120;
const NETWORK_TIMEOUT = 8000;

const PRECACHE_URLS = ['/', '/manifest.webmanifest'];
const PRECACHE_IMAGES = [
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            await shell.add(new Request(url, { cache: 'reload' }));
          } catch {
            /* best-effort — each file is also cached on its first fetch */
          }
        })
      );
      const images = await caches.open(IMAGE_CACHE);
      await Promise.all(
        PRECACHE_IMAGES.map(async (url) => {
          try {
            await images.add(new Request(url, { mode: 'cors' }));
          } catch {
            /* best-effort */
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, ASSET_CACHE, MENU_CACHE, IMAGE_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('of-') && !keep.has(k)).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// ── helpers ────────────────────────────────────────────────────────────────

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

function hashString(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// One cache entry per menu request: the same vendor/mode asked for the same way
// resolves to the same key, so a customer only ever gets their own store's menu.
async function menuCacheKey(req) {
  let body = '';
  if (req.method === 'POST') {
    try {
      body = await req.clone().text();
    } catch {
      body = '';
    }
  }
  const url = new URL(req.url);
  return new Request(`${url.origin}/__of_menu_cache/${hashString(`${req.url}|${body}`)}`, {
    method: 'GET',
  });
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
    return fresh;
  } catch {
    return new Response('', { status: 504 });
  }
}

async function trimCache(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((k) => cache.delete(k)));
}

async function cacheFirstImage(req) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(req);
  if (cached) {
    // Refresh in the background so a changed photo shows up next time.
    fetch(req)
      .then((fresh) => {
        if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
      })
      .catch(() => {});
    return cached;
  }
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) {
      cache.put(req, fresh.clone()).catch(() => {});
      trimCache(IMAGE_CACHE, IMAGE_LIMIT).catch(() => {});
    }
    return fresh;
  } catch {
    return new Response('', { status: 504 });
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((fresh) => {
      if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
      return fresh;
    })
    .catch(() => null);
  if (cached) return cached;
  const fresh = await network;
  return fresh || new Response('', { status: 504 });
}

async function navigationResponse(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) cache.put('/', fresh.clone()).catch(() => {});
    return fresh;
  } catch {
    const cached = await cache.match('/');
    if (cached) return cached;
    return new Response('Offline and no app shell cached yet. Connect once, then offline works.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' },
    });
  }
}

// The public menu is fetched two ways: through the SDK
// (/api/apps/<appId>/functions/getPublicMenu, on the backend origin) and, for
// install/manifest links, directly at /functions/getPublicMenu.
function isMenuDataRequest(url) {
  if (url.searchParams.get('manifest') === '1') return false;
  if (url.pathname === '/functions/getPublicMenu') return true;
  return /\/apps\/[^/]+\/functions\/getPublicMenu$/.test(url.pathname);
}

// Menu data: fresh when the network answers, the saved copy when it doesn't.
async function menuDataResponse(req) {
  const cache = await caches.open(MENU_CACHE);
  const key = await menuCacheKey(req);
  const cached = await cache.match(key);

  // Known offline: answer from the saved copy without waiting on a timeout.
  if (self.navigator && self.navigator.onLine === false && cached) return cached;

  try {
    const fresh = await Promise.race([fetch(req), timeout(NETWORK_TIMEOUT)]);
    if (fresh && fresh.ok) cache.put(key, fresh.clone()).catch(() => {});
    return fresh;
  } catch (err) {
    if (cached) return cached;
    throw err;
  }
}

// ── fetch routing ──────────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Never touch the Firebase messaging worker (it handles push, not caching).
  if (url.pathname.includes('firebase-messaging-sw')) return;

  const sameOrigin = url.origin === self.location.origin;

  // Menu data — stale-while-revalidate. The manifest variant is a GET the
  // browser fetches for install; it is not cached here.
  if (isMenuDataRequest(url)) {
    event.respondWith(menuDataResponse(req));
    return;
  }

  // Orders, payments, auth and every other API call: never intercepted.
  if (req.method !== 'GET') return;
  if (sameOrigin && url.pathname.startsWith('/functions/')) return;

  // Fonts.
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(req, ASSET_CACHE));
    return;
  }
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req, ASSET_CACHE));
    return;
  }

  if (sameOrigin && url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, ASSET_CACHE));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(navigationResponse(req));
    return;
  }

  // Menu / product / logo images, wherever they are hosted.
  if (req.destination === 'image') {
    event.respondWith(cacheFirstImage(req));
    return;
  }

  if (
    sameOrigin &&
    (url.pathname === '/manifest.webmanifest' ||
      url.pathname === '/manifest.json' ||
      url.pathname.startsWith('/app-manifests/'))
  ) {
    event.respondWith(staleWhileRevalidate(req, SHELL_CACHE));
  }
});
