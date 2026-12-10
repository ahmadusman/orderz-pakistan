import { useEffect, useState } from 'react';

// Live online/offline state for the customer surfaces: the offline banner and
// the checkout guard both read this, and it flips back as soon as the device
// reconnects (react-query then refetches the menu on reconnect).
export default function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return online;
}