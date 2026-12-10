import { toast } from '@/lib/dialogs';
import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Bell, BellOff } from 'lucide-react';
import { describePushFailure, isIOSDevice, isInstalledPWA } from '@/lib/pushEnableError';

// Firebase config — pulled from env-like constants (injected at build time via index.html meta or set here)
// We read FIREBASE_WEB_API_KEY and VAPID key via backend lookup to avoid exposing them in source
// For the client SDK, these are public-facing keys so we store them in a small config object.

const FIREBASE_CONFIG_FUNCTION = 'getFirebaseConfig'; // backend function to return public config

// Order-alerts pill for the consolidated top bar: 16px bell, label, text
// button. Permission handling, FCM registration and error states are
// unchanged from the original manager — only the presentation is new. When
// the browser itself has blocked notifications, the label says so (there is
// no Enable button because the vendor can't fix that from here).
export default function FirebaseNotificationManager({ vendorId }) {
  const [permission, setPermission] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'default');
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  // Last failure, kept so the pill's tooltip can carry the full reason.
  const [lastError, setLastError] = useState('');

  useEffect(() => {
    // Check if already registered
    const stored = localStorage.getItem(`fcm_registered_${vendorId}`);
    if (stored) setRegistered(true);
  }, [vendorId]);

  const registerToken = async () => {
    setLoading(true);
    setLastError('');
    let stage = 'unknown';

    // Every failure reports the STEP it died in plus the real error, so the
    // vendor (and support) can tell whether it was permission, the service
    // worker, the push subscription, the push config or the token save.
    const fail = (s, err) => {
      stage = s;
      const status = err?.response?.status ?? err?.status ?? null;
      const serverMsg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.data?.error ||
        err?.message ||
        (err ? String(err) : '');

      console.error(`[order alerts] enable failed at "${s}"`, {
        stage: s,
        httpStatus: status,
        serverMessage: serverMsg || null,
        permission:
          typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
        secureContext: window.isSecureContext,
        installedPWA: isInstalledPWA(),
        userAgent: navigator.userAgent,
        response: err?.response?.data ?? null,
        error: err,
      });

      setLastError(
        `[${s}] ${status ? `HTTP ${status} — ` : ''}${serverMsg || 'no details'}`
      );
      toast.error(describePushFailure(s, { status, serverMsg }));
    };

    try {
      // 1. Conditions no retry can fix.
      if (!window.isSecureContext) return fail('insecure');
      if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
        return fail('unsupported');
      }
      if (isIOSDevice() && !isInstalledPWA()) return fail('ios_pwa');

      // 2. Firebase SDK.
      let fbApp, fbMsg;
      try {
        fbApp = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
        fbMsg = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js');
      } catch (e) {
        return fail('firebase_load', e);
      }

      let supported = false;
      try {
        supported = await fbMsg.isSupported();
      } catch {
        supported = false;
      }
      if (!supported) return fail('unsupported');

      // 3. Public push config from the backend.
      let firebaseConfig = null;
      try {
        const configRes = await base44.functions.invoke('getFirebaseConfig', {});
        firebaseConfig = configRes.data;
      } catch (e) {
        return fail('config', e);
      }
      if (!firebaseConfig?.apiKey || !firebaseConfig?.vapidKey) {
        return fail(
          'config',
          new Error(
            `getFirebaseConfig returned no ${
              !firebaseConfig?.apiKey ? 'apiKey (FIREBASE_WEB_API_KEY)' : 'vapidKey (FIREBASE_VAPID_KEY)'
            }`
          )
        );
      }

      // 4. Permission.
      let perm = Notification.permission;
      if (perm === 'default') {
        try {
          perm = await Notification.requestPermission();
        } catch (e) {
          setPermission(Notification.permission);
          return fail('permission', e);
        }
      }
      setPermission(perm);
      if (perm !== 'granted') return fail('permission');

      // 5. Register the FCM worker under a NARROW, dedicated scope so it can
      //    never control "/" and race the installability worker (public/sw.js).
      //    The scope is a virtual path that does not need to resolve to a document.
      const FCM_SW_PATH = '/firebase-messaging-sw.js';
      const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
      let swReg;
      try {
        swReg = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
        if (!swReg) {
          swReg = await navigator.serviceWorker.register(FCM_SW_PATH, { scope: FCM_SW_SCOPE });
        }
        await new Promise((resolve) => {
          if (swReg.active) {
            resolve();
            return;
          }
          const sw = swReg.installing || swReg.waiting;
          if (sw) {
            sw.addEventListener('statechange', function handler() {
              if (sw.state === 'activated') {
                sw.removeEventListener('statechange', handler);
                resolve();
              }
            });
          } else {
            resolve();
          }
        });
      } catch (e) {
        return fail('service_worker', e);
      }

      // Send config to SW for background message handling
      if (swReg.active) {
        swReg.active.postMessage({ type: 'FIREBASE_CONFIG', config: firebaseConfig });
      }

      // 6. Push subscription (the FCM token).
      let token;
      try {
        const app =
          fbApp.getApps().length > 0 ? fbApp.getApps()[0] : fbApp.initializeApp(firebaseConfig);
        const messaging = fbMsg.getMessaging(app);
        token = await fbMsg.getToken(messaging, {
          vapidKey: firebaseConfig.vapidKey,
          serviceWorkerRegistration: swReg,
        });
      } catch (e) {
        return fail('subscription', e);
      }
      if (!token) return fail('subscription', new Error('getToken returned an empty FCM token'));

      // 7. Save the device token for this vendor.
      try {
        const existing = await base44.entities.VendorDeviceToken.filter({
          vendor_id: vendorId,
          fcm_token: token,
        });
        if (!existing?.length) {
          await base44.entities.VendorDeviceToken.create({
            vendor_id: vendorId,
            fcm_token: token,
            device_info: navigator.userAgent.slice(0, 200),
          });
        }
      } catch (e) {
        return fail('token_save', e);
      }

      localStorage.setItem(`fcm_registered_${vendorId}`, '1');
      setRegistered(true);
    } catch (err) {
      fail(stage, err);
    } finally {
      setLoading(false);
    }
  };

  const disableNotifications = async () => {
    try {
      const tokens = await base44.entities.VendorDeviceToken.filter({ vendor_id: vendorId });
      for (const t of tokens) {
        await base44.entities.VendorDeviceToken.delete(t.id);
      }
      localStorage.removeItem(`fcm_registered_${vendorId}`);
      setRegistered(false);
    } catch (err) {
      console.error('Error disabling notifications:', err);
    }
  };

  // Blocked is a persistent state, so its pill must fit the top bar's measured
  // width budget — the short label keeps the mid tier ≥40px of slack at 1200px,
  // and the title tooltip carries the full explanation.
  // All three pills are shrinkable (min-w-0 + truncate on the label): between
  // 821–999px the bar's content budget is smaller than the pills, and an
  // ellipsis beats a page that scrolls sideways.
  if (permission === 'denied') {
    return (
      <div className="flex min-w-0 items-center gap-2 text-[13px]" title="Alerts blocked in browser settings — allow notifications for this site in your browser to turn them on">
        <BellOff className="w-4 h-4 text-vd-danger shrink-0" />
        <span className="min-w-0 truncate font-medium text-vd-body">Alerts blocked</span>
      </div>
    );
  }

  if (registered) {
    return (
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <Bell className="w-4 h-4 text-vd-accent shrink-0" />
        <span className="min-w-0 truncate font-medium text-vd-body">Order alerts on</span>
        <button
          onClick={disableNotifications}
          className="shrink-0 whitespace-nowrap font-semibold text-vd-accentText hover:opacity-80 transition"
        >
          Disable
        </button>
      </div>
    );
  }

  return (
    <div
      className="flex min-w-0 items-center gap-2 text-[13px]"
      title={lastError || 'Enable browser order alerts'}
    >
      <BellOff className="w-4 h-4 text-vd-danger shrink-0" />
      <span className="min-w-0 truncate font-medium text-vd-body">Order alerts off</span>
      <button
        onClick={registerToken}
        disabled={loading}
        className="font-semibold text-vd-accentText hover:opacity-80 transition disabled:opacity-50 whitespace-nowrap"
      >
        {/* Stays "Enable" while loading (disabled + opacity-50 signals
            progress) — a wider transient label would exceed the bar's
            measured width budget at the 1200px tier floor. */}
        Enable
      </button>
    </div>
  );
}