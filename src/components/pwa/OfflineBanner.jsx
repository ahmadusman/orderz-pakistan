import React from 'react';
import { WifiOff } from 'lucide-react';
import useOnlineStatus from '@/hooks/useOnlineStatus';

// Small, non-blocking banner shown while the device has no connection. The
// cached menu stays browsable; checkout is blocked separately.
export default function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[70] flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white"
      style={{ background: '#1870B0' }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      {"You're offline — browsing in offline mode"}
    </div>
  );
}