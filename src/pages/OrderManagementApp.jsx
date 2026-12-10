import React, { Suspense, lazy, useMemo, useState, useEffect } from 'react';
import { usePWAManifest } from '../components/pwa/PWAManifestManager';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';

const OrderManagement = lazy(() => import('./OrderManagement'));
const OrderManagementMobile = lazy(() => import('./OrderManagementMobile'));

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500 mx-auto mb-4"></div>
        <p className="text-gray-700">Loading Orders...</p>
      </div>
    </div>
  );
}

export default function OrderManagementApp() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();

  const pwaConfig = useMemo(() => {
    if (!user) return null;
    return {
      appName: 'Orders',
      shortName: 'Orders',
      description: 'Order Management System for tracking and managing orders',
      startUrl: `${window.location.origin}/OrderManagementApp?vendor=${user.id}`,
      themeColor: '#7c3aed',
      backgroundColor: '#ffffff',
      orientation: 'any',
      dataAttribute: 'data-order-app',
      shortcuts: [{ name: 'Pending Orders', url: `${window.location.origin}/OrderManagementApp?vendor=${user.id}&filter=pending` }]
    };
  }, [user]);

  usePWAManifest({ user, config: pwaConfig });

  if (resolvingVendor) return <LoadingScreen />;

  return (
    <Suspense fallback={<LoadingScreen />}>
      {isMobile ? <OrderManagementMobile /> : <OrderManagement />}
    </Suspense>
  );
}