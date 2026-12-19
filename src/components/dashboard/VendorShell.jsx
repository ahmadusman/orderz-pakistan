import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { effectivePlanTier } from '@/lib/trialStatus';
import { isItemLocked } from '@/lib/vendorNav';
import { VENDOR_MODULES, moduleItems, resolveActiveNav } from '@/lib/vendorNavModules';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useModuleAdminDisabled } from '@/hooks/useModuleAdminDisabled';
import VendorSidebarNav from './VendorSidebarNav';
import VendorTopBar from './VendorTopBar';
import VendorSubTabs from './VendorSubTabs';
import VendorMobileHeader from './VendorMobileHeader';
import VendorMobileNav from './VendorMobileNav';
import AdminBackBanner from './AdminBackBanner';
import DayEndDialog from '@/components/dayend/DayEndDialog';

// THE VENDOR SHELL — one chrome for every vendor page: the 72px icon rail on the
// left, the existing top action bar, and the sub-tab bar of the active rail
// module. Pages only supply their content; no route, plan tier, badge or gating
// rule is redefined here (everything comes from NAV_GROUPS / NAV_ITEMS_BY_ID and
// the same isItemLocked helper the old sidebar used).
export default function VendorShell({ children }) {
  const { effectiveUser: user, isLoading } = useEffectiveVendor();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dayEndOpen, setDayEndOpen] = useState(false);

  const vendorId = user?.id;
  // Admin switches — same rule as the route guard, so a rail icon skips a tab an
  // admin turned off when it picks the module's first available tab.
  const adminDisabled = useModuleAdminDisabled(vendorId);

  // The signed-in account (not the impersonated vendor): an admin browsing any
  // vendor dashboard gets a persistent way back to the admin panel.
  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: false,
  });
  const isAdminViewer = currentUser?.role === 'admin';

  // Rail + tab badge counts. Mirrors what the dashboard used to compute and pass
  // to the sidebar, so the same numbers appear on every vendor page.
  const { data: counts = {} } = useQuery({
    queryKey: ['vendor-nav-counts', vendorId],
    enabled: !!vendorId,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const [activeOrders, awaitingVerification, outOfStock, inventory, reviews] = await Promise.all([
        base44.entities.Order.filter({
          vendor_id: vendorId,
          status: { $in: ['pending', 'confirmed', 'preparing'] },
        }),
        base44.entities.Order.filter({
          vendor_id: vendorId,
          payment_status: 'awaiting_verification',
        }),
        base44.entities.MenuItem.filter({ vendor_id: vendorId, is_available: false }),
        base44.entities.InventoryItem.filter({ vendor_id: vendorId, is_active: true }),
        base44.entities.Review.filter({ vendor_id: vendorId }, '-created_date', 50),
      ]);
      const reviewRows = Array.isArray(reviews) ? reviews : reviews?.items || [];
      return {
        orders: (activeOrders || []).length,
        pending_payments: (awaitingVerification || []).length,
        out_of_stock: (outOfStock || []).length,
        low_stock: (inventory || []).filter(
          (i) => (i.minimum_stock || 0) > 0 && (i.current_stock || 0) <= i.minimum_stock
        ).length,
        reviews: reviewRows.filter((r) => !r.reply?.text).length,
      };
    },
  });

  if (isLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-vd-page">
        <div className="w-10 h-10 rounded-vd-pill border-4 border-vd-accent border-t-transparent animate-spin" />
      </div>
    );
  }

  const effectiveTier = effectivePlanTier(user);
  // One tier source for the rail, the sub-tabs and the route guard: an
  // admin-created listing reads the package set on it, never a forced 'standard'
  // (that showed every All-in-One module as locked on such a listing).
  const effectivePackage = effectiveTier;
  const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${user.id}`;
  const { module: activeModule } = resolveActiveNav(location.pathname);

  const handleLogout = () => {
    localStorage.removeItem('admin_viewing_as');
    localStorage.removeItem('admin_viewing_as_name');
    localStorage.removeItem('admin_viewing_unclaimed_profile');
    base44.auth.logout();
  };
  const handleRefresh = () => queryClient.invalidateQueries();

  // Leave the vendor dashboard and drop any impersonation state, so the admin
  // panel opens as the admin rather than the vendor being viewed.
  const handleBackToAdmin = () => {
    localStorage.removeItem('admin_viewing_as');
    localStorage.removeItem('admin_viewing_as_name');
    localStorage.removeItem('admin_viewing_unclaimed_profile');
    navigate(createPageUrl('AdminDashboard'));
  };

  // Clicking a rail icon opens that module's first available tab; a module whose
  // tabs are all locked opens the upgrade screen for its first tab, exactly as
  // the sidebar did.
  const goModule = (moduleId) => {
    const module = VENDOR_MODULES.find((m) => m.id === moduleId);
    if (!module) return;
    const items = moduleItems(module, user.vendor_slug);
    const target = items.find((it) => !isItemLocked(it, effectiveTier) && !adminDisabled(it.id)) || items[0];
    if (!target) return;
    if (target.external) { window.open(target.href, '_blank'); return; }
    if (isItemLocked(target, effectiveTier)) { navigate(`/FeaturePreview/${target.id}`); return; }
    navigate(createPageUrl(target.path));
  };

  return (
    <div className="vd-scope min-h-screen flex bg-vd-page">
      <VendorSidebarNav
        activeModuleId={activeModule?.id || null}
        effectiveTier={effectiveTier}
        counts={counts}
        menuUrl={menuUrl}
        vendorSlug={user.vendor_slug}
        vendorId={user.id}
        onNavigate={goModule}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {isAdminViewer && (
          <AdminBackBanner
            viewingName={user?.vendor_store_name || user?.full_name || ''}
            onBack={handleBackToAdmin}
          />
        )}
        <VendorTopBar
          user={user}
          menuUrl={menuUrl}
          onDayEnd={() => setDayEndOpen(true)}
          onRefresh={handleRefresh}
          onLogout={handleLogout}
        />
        <VendorMobileHeader
          user={user}
          effectivePackage={effectivePackage}
          menuUrl={menuUrl}
          navigate={navigate}
          onOpenNav={() => setMobileNavOpen(true)}
          onDayEnd={() => setDayEndOpen(true)}
          onRefresh={handleRefresh}
          onLogout={handleLogout}
        />
        <VendorSubTabs
          module={activeModule}
          effectiveTier={effectiveTier}
          counts={counts}
          navigate={navigate}
          vendorSlug={user.vendor_slug}
          vendorId={user.id}
        />

        <main className="flex-1 min-w-0 max-[500px]:pb-16">{children}</main>
      </div>

      <VendorMobileNav
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        onOpenDrawer={() => setMobileNavOpen(true)}
        activeModuleId={activeModule?.id || null}
        user={user}
        effectiveTier={effectiveTier}
        navigate={navigate}
        counts={counts}
        onLogout={handleLogout}
      />

      <DayEndDialog open={dayEndOpen} onClose={() => setDayEndOpen(false)} vendor={user} />
    </div>
  );
}