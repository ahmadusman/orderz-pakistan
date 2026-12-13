import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { Shield, ArrowLeft } from 'lucide-react';
import VendorShell from '@/components/dashboard/VendorShell';
import { VENDOR_SHELL_PAGES } from '@/lib/vendorNavModules';
import usePlans from '@/hooks/usePlans';

export default function Layout({ children, currentPageName }) {
  // Keeps the shared package catalog (PlatformSettings.packages) warm for every
  // page under the layout, so plan names/prices anywhere in the app read the
  // admin's live config rather than the built-in defaults.
  usePlans();
  const [user, setUser] = useState(null);
  const [isAdminViewing, setIsAdminViewing] = useState(false);
  const [viewingVendorName, setViewingVendorName] = useState('');

  // Clickjacking protection for authenticated surfaces. A blanket X-Frame-Options
  // header cannot be used because vendors intentionally embed the public customer
  // menu on their own sites; public menu pages don't use this Layout and stay
  // embeddable, while every authenticated page wrapped here busts out of frames.
  useEffect(() => {
    try {
      // The Base44 builder preview renders this app inside a cross-origin iframe
      // (preview--*.base44.app under app.base44.com). The frame-bust below would
      // be blocked by the browser and the catch-branch would hide the whole app,
      // blanking the preview. Skip the guard there; production pages are top-level
      // so the bust never fires anyway, and the catch-branch still protects real
      // cross-origin framing in production.
      const params = new URLSearchParams(window.location.search);
      if (params.has('base44_data_env') || params.has('previewFE_version')) return;
      if (window.self !== window.top) {
        window.top.location.href = window.self.location.href;
      }
    } catch (_) {
      // Cross-origin parent: cannot navigate top — refuse to render framed.
      document.documentElement.style.display = 'none';
    }
  }, []);

  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000,
    retry: false
  });

  useEffect(() => {
    if (!currentUser) return;

    const viewingAsVendorId = localStorage.getItem('admin_viewing_as');
    const viewingAsVendorName = localStorage.getItem('admin_viewing_as_name');

    if (currentUser.role === 'admin' && viewingAsVendorId) {
      base44.entities.User.filter({ id: viewingAsVendorId })
        .then(vendorUsers => {
          if (vendorUsers.length > 0) {
            setUser(vendorUsers[0]);
            setIsAdminViewing(true);
            setViewingVendorName(viewingAsVendorName || vendorUsers[0].vendor_store_name || 'Vendor');
          } else {
            localStorage.removeItem('admin_viewing_as');
            localStorage.removeItem('admin_viewing_as_name');
            setUser(currentUser);
            setIsAdminViewing(false);
            setViewingVendorName('');
          }
        })
        .catch(() => {
          localStorage.removeItem('admin_viewing_as');
          localStorage.removeItem('admin_viewing_as_name');
          setUser(currentUser);
          setIsAdminViewing(false);
          setViewingVendorName('');
        });
    } else {
      setUser(currentUser);
      setIsAdminViewing(false);
      setViewingVendorName('');
    }
  }, [currentUser]);

  const handleStopViewing = () => {
    localStorage.removeItem('admin_viewing_as');
    localStorage.removeItem('admin_viewing_as_name');
    localStorage.removeItem('admin_viewing_unclaimed_profile');
    window.location.href = createPageUrl('AdminDashboard');
  };

  // Don't show layout on home page or customer menu. VendorDashboard is NOT
  // excluded: it is wrapped by the vendor shell (rail + sub-tabs) below.
  if (['Home', 'CustomerMenu', 'CustomerLoyalty', 'StandardPOS', 'KitchenDisplay', 'WaiterInterface', 'KioskView', 'TokenQueueDisplay', 'AdminDashboard'].includes(currentPageName)) {
    return <>{children}</>;
  }

  // Vendor pages are wrapped in the rail + top sub-tab shell.
  const isVendorPage = VENDOR_SHELL_PAGES.has(currentPageName);

  // Show simple layout for authenticated pages
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Admin Viewing Banner — dark slate so it can't be mistaken for a
          vendor-facing alert. Same treatment everywhere impersonation is active.
          Vendor pages get their own admin bar inside VendorShell, so skip this
          one there to avoid two stacked bars. */}
      {isAdminViewing && !isVendorPage && (
        <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between sticky top-0 z-50 shadow-lg h-[52px]">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <p className="font-semibold">Admin View Mode</p>
              <p className="text-xs text-slate-300">
                You are viewing as: {viewingVendorName}
              </p>
            </div>
          </div>
          <Button
            onClick={handleStopViewing}
            size="sm"
            className="bg-white/10 text-white hover:bg-white/20 border border-white/20"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Admin Dashboard
          </Button>
        </div>
      )}

      {/* Main Content — vendor pages get the rail + top sub-tab shell; every
          other page keeps the plain wrapper it had before. */}
      <main className={isVendorPage ? '' : 'min-h-screen'}>
        {isVendorPage ? <VendorShell>{children}</VendorShell> : children}
      </main>
    </div>
  );
}