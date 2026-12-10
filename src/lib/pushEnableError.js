// Turning a failed "Enable order alerts" attempt into something a vendor (or
// support) can act on. Every failure is tagged with the STEP it happened in, so
// the message names the real cause instead of a generic "request failed".

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ reports itself as a Mac — the touch points give it away.
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
}

export function isInstalledPWA() {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
      window.navigator.standalone === true
    );
  } catch {
    return false;
  }
}

// `status` is the HTTP status of the failing request (null when the failure was
// local) and `serverMsg` the message the backend/browser actually returned.
export function describePushFailure(stage, { status, serverMsg } = {}) {
  const detail = [status ? `HTTP ${status}` : '', serverMsg || '']
    .filter(Boolean)
    .join(' — ');
  const suffix = detail ? ` (${detail})` : '';

  switch (stage) {
    case 'insecure':
      return 'Notifications need a secure connection. Open the dashboard over https and try again.';
    case 'unsupported':
      return `This browser cannot receive web push${suffix}. Try Chrome, Edge or Safari on a desktop, or an Android device.`;
    case 'ios_pwa':
      return 'On iPhone and iPad, notifications only work after you add the app to your Home Screen (Share → Add to Home Screen) and open it from that icon.';
    case 'firebase_load':
      return `The push library could not be loaded${suffix}. Check the connection and try again.`;
    case 'config':
      return `Push configuration is missing or unavailable${suffix}.`;
    case 'permission':
      return 'Notification permission was denied. Allow notifications for this site in your browser settings (and in your device notification settings), then try again.';
    case 'service_worker':
      return `Service worker registration failed${suffix}.`;
    case 'subscription':
      return `Push subscription failed${suffix}.`;
    case 'token_save':
      return `The device token could not be saved${suffix}.`;
    default:
      return `Failed to enable notifications${suffix}.`;
  }
}