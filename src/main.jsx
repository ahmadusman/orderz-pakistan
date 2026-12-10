import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  // <React.StrictMode>
  <App />
  // </React.StrictMode>,
)

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:beforeUpdate' }, '*');
  });
  import.meta.hot.on('vite:afterUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:afterUpdate' }, '*');
  });
}

// Register the install service worker so the app meets Android's PWA
// installability criteria (manifest + a fetch-handling SW). Pure passthrough,
// scoped to "/", and never caches order/menu state. Skipped in the Base44
// builder preview iframe (no origin isolation / would 404 on the sandbox).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});

    // ONE-TIME cleanup: earlier builds registered the FCM worker at scope "/"
    // (the same scope as the install worker) and that worker self-unregistered
    // on activate, intermittently destroying the install worker's registration.
    // Any such stale registration still sitting in a returning user's browser
    // is removed here so the correctly-scoped FCM worker and the install worker
    // can coexist. Guarded with a localStorage flag so it runs exactly once.
    const CLEANUP_FLAG = 'of_fcm_scope_cleanup_v1';
    if (!localStorage.getItem(CLEANUP_FLAG)) {
      localStorage.setItem(CLEANUP_FLAG, '1');
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => {
          const script = reg.active?.scriptURL || '';
          const scope = reg.scope || '';
          const isFcm = script.includes('firebase-messaging-sw.js');
          // Only unregister FCM workers that wrongly claimed the root scope.
          if (isFcm && scope.endsWith('/')) {
            reg.unregister().catch(() => {});
          }
        });
      }).catch(() => {});
    }
  });
}