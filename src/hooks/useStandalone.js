import { useEffect, useState } from 'react';

// Standalone operational-app mode (?app=1 on a route). The screen is wrapped
// as a WebView Android app / installed PWA: the whole viewport is the tool.
//
// - The URL never changes, so a plain URLSearchParams read is stable for the
//   session; no router state involved — the in-dashboard version of the same
//   route is completely unaffected.
// - Applies the `of-standalone` class to <html> which disables pull-to-refresh
//   and overscroll bounce (see index.css).
// - Requests a screen wake lock where the browser allows it (Android Chrome,
//   desktop) and re-acquires it every time the app becomes visible again —
//   these screens run all shift. iOS Safari has no wake-lock API; silent no-op.
export default function useStandalone() {
  const [isStandalone] = useState(
    () => new URLSearchParams(window.location.search).get('app') === '1'
  );

  useEffect(() => {
    if (!isStandalone) return undefined;
    document.documentElement.classList.add('of-standalone');

    let lock = null;
    const acquire = async () => {
      try {
        if (navigator.wakeLock && (!lock || lock.released)) {
          lock = await navigator.wakeLock.request('screen');
        }
      } catch (_) {
        // Not allowed here (e.g. iOS) — the screen simply sleeps normally.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    acquire();
    document.addEventListener('visibilitychange', onVisibility);
    // Re-assert every minute: a browser can silently release a wake lock
    // (battery saver, system policy) with no visibility event — the token
    // queue board runs unattended on a wall for hours.
    const reassert = setInterval(acquire, 60 * 1000);

    return () => {
      document.documentElement.classList.remove('of-standalone');
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(reassert);
      if (lock && !lock.released) lock.release().catch(() => {});
      lock = null;
    };
  }, [isStandalone]);

  return isStandalone;
}