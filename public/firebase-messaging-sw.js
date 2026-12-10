// Firebase Cloud Messaging Service Worker
//
// IMPORTANT: This worker is registered with an EXPLICIT NARROW SCOPE
// ('/firebase-cloud-messaging-push-scope') so it never controls "/" and can
// never race the installability worker (public/sw.js) out of its registration.
// Do NOT self-unregister from here — that used to destroy whichever registration
// controlled "/", intermittently breaking PWA install. If a stale cached copy of
// an older script causes a SyntaxError, the activation step below clears only
// our own versioned FCM caches; it never touches other registrations.

const FCM_CACHE_VERSION = 'fcm-sw-v2';
const FCM_CACHE_NAMES = ['fcm-runtime-v1', 'fcm-static-v1'];

self.addEventListener('install', (event) => {
  // Take over immediately so getToken() sees an active worker without waiting.
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      // Cache versioning: drop only our own obsolete FCM caches. Never delete
      // caches owned by the install worker (of-install-*) — those are managed
      // by public/sw.js and must not be touched from here.
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => FCM_CACHE_NAMES.includes(k) || k.startsWith('fcm-'))
            .map((k) => caches.delete(k))
        )
      )
    ])
  );
});

importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

let messaging = null;

function initFirebase(config) {
  if (!firebase.apps.length) {
    firebase.initializeApp(config);
  }
  messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || 'New Order!';
    const body = payload.notification?.body || 'You have a new order waiting.';
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      tag: 'order-notification',
      requireInteraction: true,
    });
  });
}

// Receive config from the main app thread (sent after the worker activates).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'FIREBASE_CONFIG') {
    try {
      initFirebase(event.data.config);
    } catch (err) {
      // Ignore — the caller will retry on next getToken() pass.
    }
  }
});
