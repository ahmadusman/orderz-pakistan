import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { normalizePackage } from '@/lib/packageTier';

import { Crown, Receipt, Users, ChefHat } from 'lucide-react';
const PerformanceBand = React.lazy(() => import('../components/dashboard/PerformanceBand'));
const WhatsAppIntegration = React.lazy(() => import('../components/whatsapp/WhatsAppIntegration'));
const FloorDevicesBand = React.lazy(() => import('../components/dashboard/FloorDevicesBand'));
const KioskSettings = React.lazy(() => import('../components/kiosk/KioskSettings'));
const DiscountManager = React.lazy(() => import('../components/dashboard/DiscountManager'));

import PublishBanner from '@/components/dashboard/PublishBanner';
import TrialBanner from '@/components/dashboard/TrialBanner';
import { effectivePlanTier } from '@/lib/trialStatus';
import LiveOrdersStrip from '@/components/dashboard/LiveOrdersStrip';
import TodayMetrics from '@/components/dashboard/TodayMetrics';
import AlertsBlock from '@/components/dashboard/AlertsBlock';
import TestModeBanner from '@/components/dashboard/TestModeBanner';
import DashboardHeaderRow from '@/components/dashboard/DashboardHeaderRow';
import DashboardBanner from '@/components/dashboard/DashboardBanner';
import { useDashboardSummary } from '@/hooks/useDashboardSummary';

import SetupChecklist from '@/components/dashboard/SetupChecklist';
import ShareStoreCard from '@/components/dashboard/ShareStoreCard';
import IntegrationsConnectCards from '@/components/dashboard/IntegrationsConnectCards';
import ShortcutsRow from '@/components/dashboard/ShortcutsRow';
import OrderingChannelsCard from '@/components/dashboard/OrderingChannelsCard';
import RecentOrdersCard from '@/components/dashboard/RecentOrdersCard';
import { MetricsSkeleton } from '@/components/dashboard/Skeleton';
import ConnectionBanner from '@/components/dashboard/ConnectionBanner';
import { useLiveOrders } from '@/hooks/useLiveOrders';
import { useOrderAlertContext } from '@/components/alerts/OrderAlertProvider';
import RiderGateDialog from '@/components/orders/RiderGateDialog';

import WhatsAppOrderingToggle from '@/components/dashboard/WhatsAppOrderingToggle';

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VendorDashboard() {
  const [user, setUser] = useState(null);
  const [isAdminViewing, setIsAdminViewing] = useState(false);

  const [riderGate, setRiderGate] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Single period selector shared by the metrics row and the analytics charts.
  const [period, setPeriod] = useState(() => localStorage.getItem('dashboard_period') || 'daily');
  const handlePeriodChange = (p) => { setPeriod(p); localStorage.setItem('dashboard_period', p); };
  // Comparison basis ("vs weekday" / "vs previous") — the same state
  // TodayMetrics consumes, hoisted to the page so the header's segmented
  // control drives it. Previously internal to TodayMetrics; same localStorage
  // key, no second source of truth.
  const [compareMode, setCompareMode] = useState(() => localStorage.getItem('dashboard_compare_mode') || 'weekday');
  const handleCompareModeChange = (mode) => { setCompareMode(mode); localStorage.setItem('dashboard_compare_mode', mode); };

  // Setup checklist "share" step completion — persisted in localStorage so it
  // survives reloads, mirrored to state so the checklist re-renders instantly
  // when the copy / QR buttons are tapped.
  const [linkShared, setLinkShared] = useState(false);
  useEffect(() => { if (user) setLinkShared(localStorage.getItem(`setup_link_shared_${user.id}`) === '1'); }, [user]);

  const { data: loggedInUser, error: authError } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: false
  });

  useEffect(() => {
    if (authError) {
      base44.auth.redirectToLogin();
      return;
    }
    if (!loggedInUser) return;
    const loadUserData = async () => {
      try {
        // Fetch the freshest user record so the onboarding_completed check below
        // isn't fooled by a stale React Query cache (which caused a redirect loop
        // between this dashboard and the onboarding page).
        const freshMe = await base44.auth.me();
        let userToDisplay = freshMe;
        const viewingAsVendorId = localStorage.getItem('admin_viewing_as');
        const unclaimedProfileId = localStorage.getItem('admin_viewing_unclaimed_profile');
        if (freshMe.role === 'admin' && unclaimedProfileId) {
          // Admin viewing an unclaimed listing — no User record, build a pseudo-user from the PublicVendorProfile
          const profiles = await base44.entities.PublicVendorProfile.filter({ id: unclaimedProfileId, claim_status: 'unclaimed' });
          if (profiles.length > 0) {
            const p = profiles[0];
            userToDisplay = {
              id: p.vendor_id,
              role: 'user',
              onboarding_completed: true,
              full_name: p.vendor_store_name,
              email: p.vendor_email || '',
              vendor_store_name: p.vendor_store_name,
              vendor_logo_url: p.vendor_logo_url,
              vendor_header_bg_image: p.vendor_header_bg_image,
              vendor_description: p.vendor_description,
              vendor_currency: p.vendor_currency,
              vendor_whatsapp: p.vendor_whatsapp,
              vendor_phone: p.vendor_phone,
              vendor_email: p.vendor_email,
              vendor_slug: p.vendor_slug,
              vendor_location: p.vendor_location,
              vendor_order_types: p.vendor_order_types,
              subscription_package: p.subscription_package,
              is_preview_mode: p.is_preview_mode,
              _is_unclaimed_listing: true,
              _profile_id: p.id
            };
            setIsAdminViewing(true);
          } else {
            localStorage.removeItem('admin_viewing_as');
            localStorage.removeItem('admin_viewing_as_name');
            localStorage.removeItem('admin_viewing_unclaimed_profile');
          }
        } else if (freshMe.role === 'admin' && viewingAsVendorId) {
          const vendorUsers = await base44.entities.User.filter({ id: viewingAsVendorId });
          if (vendorUsers.length > 0) { userToDisplay = vendorUsers[0]; setIsAdminViewing(true); }
          else { localStorage.removeItem('admin_viewing_as'); localStorage.removeItem('admin_viewing_as_name'); }
        }
        setUser(userToDisplay);
        // An impersonating admin must never be bounced into the viewed
        // vendor's onboarding: VendorOnboarding decides by the logged-in
        // admin's own onboarding_completed (true) and immediately navigates
        // back here — an infinite redirect loop. Let the admin straight into
        // the dashboard; the vendor still gets their own onboarding when
        // they log in themselves.
        const isImpersonating = freshMe.role === 'admin' && (!!viewingAsVendorId || !!unclaimedProfileId);
        if (!isImpersonating && userToDisplay.role !== 'admin' && !userToDisplay.onboarding_completed) {
          navigate(createPageUrl('VendorOnboarding')); return;
        }
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: userToDisplay.id });
        if (profiles.length === 0) {
          await base44.entities.PublicVendorProfile.create({
            vendor_id: userToDisplay.id,
            vendor_store_name: userToDisplay.vendor_store_name || 'My Restaurant',
            vendor_logo_url: userToDisplay.vendor_logo_url || '',
            vendor_header_bg_image: userToDisplay.vendor_header_bg_image || '',
            vendor_description: userToDisplay.vendor_description || '',
            vendor_currency: userToDisplay.vendor_currency || 'PKR',
            vendor_whatsapp: userToDisplay.vendor_whatsapp || '',
            vendor_phone: userToDisplay.vendor_phone || '',
            vendor_email: userToDisplay.vendor_email || '',
            vendor_location: userToDisplay.vendor_location || { lat: 0, lng: 0, address: '' },
            vendor_delivery_config: userToDisplay.vendor_delivery_config || { type: 'none' },
            vendor_operating_hours: userToDisplay.vendor_operating_hours || {},
            vendor_tax: userToDisplay.vendor_tax || { name: '', percentage: 0 },
            vendor_packaging_fee: userToDisplay.vendor_packaging_fee || 0,
            vendor_other_fees: userToDisplay.vendor_other_fees || [],
            vendor_banners: userToDisplay.vendor_banners || [],
            design_config: userToDisplay.design_config || {},
            pwa_config: userToDisplay.pwa_config || {},
          });
        }
      } catch { base44.auth.redirectToLogin(); }
    };
    loadUserData();
  }, [loggedInUser, navigate, authError]);

  // Live order transport (Pass E): realtime subscription (platform native
  // channel) with polling fallback — 15s visible, 60s hidden, resume on focus.
  // Gated by the same Standard-or-unclaimed condition that guarded the old
  // one-shot query.
  // Trial enforcement: effectivePlanTier reads an expired unpaid trial as
  // 'starter', so live orders stop for a vendor who finished the trial
  // without paying — same rule the sidebar and module gates use.
  const liveEnabled = !!user?.id && effectivePlanTier(user) !== 'starter';
  const {
    orders: liveOrders, isLoading: liveOrdersLoading, isFetching: liveOrdersFetching,
    status: liveStatus, lastUpdated: liveLastUpdated, refresh: refreshLiveOrders,
  } = useLiveOrders(user?.id, { enabled: liveEnabled });

  // New-order alerting moved to the app-level OrderAlertProvider (Pass F) —
  // the dashboard only reads the shared state here, for the strip's highlight.
  const orderAlert = useOrderAlertContext();
  const isNewOrder = orderAlert?.isNewOrder || (() => false);
  const acknowledgeOrders = orderAlert?.acknowledge || (() => {});
  const newCount = orderAlert?.newCount || 0;
  // Consolidated dashboard summary — one backend call for the whole first
  // screen (alerts, today's metrics, cash, printers, pause, setup, plan) and
  // the read-only shared reads below (categories, menu items, inventory,
  // platform settings). vendorProfile and tables stay separate: they're
  // mutation-managed (pause / table-status need instant feedback + targeted
  // cache invalidation that a 60s summary poll can't give).
  const { data: summary } = useDashboardSummary(user?.id);
  const categories = summary?.categories || [];
  const menuItems = summary?.menuItems || [];
  const platformSettings = summary?.platformSettings || null;
  const { data: tables = [] } = useQuery({ queryKey: ['dashboard-tables', user?.id], queryFn: () => base44.entities.Table.filter({ vendor_id: user?.id }),     enabled: !!user?.id && effectivePlanTier(user) !== 'starter', staleTime: 1 * 60 * 1000 });
  // (Categories, menu items, inventory and platform settings are now served by
  // the consolidated dashboard summary above — see useDashboardSummary.)

  const { data: vendorProfile } = useQuery({
    queryKey: ['vendor-profile', user?.id],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: user.id }).then(r => r[0] || null),
    enabled: !!user?.id, staleTime: 30 * 1000, ...visibilityPollOptions(60 * 1000),
  });

  const updateTableStatusMutation = useMutation({
    mutationFn: ({ id, status }) => base44.entities.Table.update(id, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dashboard-tables'] })
  });

  const updateOrderStatusMutation = useMutation({
    // Status changes route through the backend rider gate (updateOrderStatus):
    // a self-fulfilled delivery can't be delivered without a rider on record.
    mutationFn: async ({ id, status }) => {
      const res = await base44.functions.invoke('updateOrderStatus', { action: 'set_status', order_id: id, status });
      return res.data;
    },
    onMutate: async ({ id, status }) => {
      const qk = ['recent-orders', user?.id];
      await queryClient.cancelQueries({ queryKey: qk });
      const prev = queryClient.getQueryData(qk);
      // Optimistic update — reflects the change instantly, scoped to this order.
      queryClient.setQueryData(qk, (old = []) => old.map((o) => (o.id === id ? { ...o, status } : o)));
      return { prev, qk };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(ctx.qk, ctx.prev);
      const gate = e?.response?.data;
      if (gate?.code === 'rider_required') { setRiderGate(gate); return; }
      toast.error('Could not update order status. Reverting.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['recent-orders', user?.id] }),
  });

  // Double-accept guard (Pass E): if the order's status already changed on
  // another device (delivered via realtime), don't overwrite it — tell staff.
  const handleOrderStatusChange = ({ id, status, from }) => {
    const order = liveOrders.find((o) => o.id === id);
    if (order && from && order.status !== from) {
      toast.error('This order was already accepted by someone else.');
      return;
    }
    updateOrderStatusMutation.mutate({ id, status });
  };

  // A failed card charge is accepted only through the strip's two-step
  // "Accept anyway": the confirming press acknowledges the order unpaid
  // (payment_status → pending, exactly as Order Management's acknowledgement)
  // and only then accepts it through the canonical updateOrderStatus path.
  const acknowledgeFailedOrder = async (order, next) => {
    try {
      await base44.entities.Order.update(order.id, { payment_status: 'pending' });
      updateOrderStatusMutation.mutate({ id: order.id, status: next });
    } catch {
      toast.error('Could not accept the order. Reverting.');
    }
  };

  // One-click cancel on the strip's failed-payment banner: resolves the
  // failed order server-side (manageOrderIssue cancel, reason
  // 'payment_failed') and the red card leaves the board on the next fetch.
  const failCancelMutation = useMutation({
    mutationFn: (order) => base44.functions.invoke('manageOrderIssue', {
      action: 'cancel',
      order_id: order.id,
      reason: 'payment_failed',
      note: 'Cancelled from the failed-payment banner.',
    }).then((r) => r.data),
    onSuccess: () => { toast.success('Order cancelled'); queryClient.invalidateQueries({ queryKey: ['orders'] }); },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Action failed'),
  });

  const reviews = summary?.reviews || [];

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-vd-page">
        <div className="w-10 h-10 rounded-vd-pill border-4 border-vd-accent border-t-transparent animate-spin" />
      </div>
    );
  }

  const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${user.id}`;
  const webMenuUrl = `${window.location.origin}${createPageUrl('WebMenu')}?vendor=${user.id}`;
  const hasCompletedSetup = user.vendor_store_name && categories.length > 0 && menuItems.length > 0;
  // Three packages: starter, standard, all_in_one.
  // Unclaimed (admin-created) listings fall under the Standard package: they get
  // orders/analytics/coupons access but NOT the All-in-One premium modules.
  const pkg = normalizePackage(user.subscription_package);
  const isUnclaimedListing = !!user._is_unclaimed_listing;
  const isAllInOne = pkg === 'all_in_one';
  const isStandardPaid = pkg === 'standard' || isAllInOne || isUnclaimedListing;
  const currency = user.vendor_currency || 'PKR';
  // Effective tier drives sidebar plan-gating (Pass D): unclaimed listings are
  // treated as Standard so the sidebar unlocks Standard modules for them, and
  // an expired unpaid trial reads as Starter so paid modules lock.
  const effectiveTier = effectivePlanTier(user);

  // Zero vs no-data: a "0" while the account has never had an order is an
  // absence — show the setup checklist instead of the metrics row. A real 0
  // (account has order history, just none today) is a legitimate value.
  const hasOrders = !liveOrdersLoading && liveOrders.length > 0;

  // Pause-ordering state (drives the AlertsBlock entry; the header control
  // manages its own live countdown). Reuses orders_paused_until on the profile.
  const pauseEndMs = vendorProfile?.orders_paused_until ? new Date(vendorProfile.orders_paused_until).getTime() : 0;
  const isPaused = pauseEndMs > Date.now();
  const handleResume = async () => {
    if (!vendorProfile) return;
    try {
      await base44.entities.PublicVendorProfile.update(vendorProfile.id, { orders_paused_until: null });
      queryClient.invalidateQueries({ queryKey: ['vendor-profile', user.id] });
    } catch { /* ignore */ }
  };

  // Check if a feature is disabled system-wide by admin
  const isAdminDisabled = (key) => {
    const vendorOverride = platformSettings?.vendor_feature_overrides?.[user.id]?.[key];
    if (vendorOverride !== undefined) return false; // vendor has explicit override, not "admin disabled"
    return platformSettings?.feature_flags?.[key] === false;
  };

  // Resolve feature flags: vendor override > system flag > user toggle
  const resolveFeature = (key, userToggleValue) => {
    const vendorOverride = platformSettings?.vendor_feature_overrides?.[user.id]?.[key];
    if (vendorOverride !== undefined) return vendorOverride;
    const systemFlag = platformSettings?.feature_flags?.[key];
    if (systemFlag === false) return false; // system disabled
    return !!userToggleValue; // fall back to vendor's own toggle
  };

  const posEnabled = resolveFeature('pos_system_enabled', user.feature_pos_enabled);
  const kitchenEnabled = resolveFeature('kitchen_display_enabled', user.feature_kitchen_display_enabled);
  const tableEnabled = resolveFeature('table_management_enabled', user.feature_table_management_enabled);

  const posAdminDisabled = isAdminDisabled('pos_system_enabled');
  const kitchenAdminDisabled = isAdminDisabled('kitchen_display_enabled');
  const tableAdminDisabled = isAdminDisabled('table_management_enabled');

  const toggleFeature = async (feature, currentValue) => {
    const updated = { [feature]: !currentValue };
    await base44.auth.updateMe(updated);
    setUser(prev => ({ ...prev, ...updated }));
  };

  // A platform admin can lift a system-wide POS switch right here. The repair
  // runs in the data the POS gate actually reads, then the dashboard re-reads
  // it — the admin panel and the till can no longer disagree.
  const enablePosAsAdmin = async () => {
    try {
      await base44.functions.invoke('manageVendorAdmin', { action: 'enable_pos', vendor_id: user.id });
      setUser(prev => ({ ...prev, feature_pos_enabled: true }));
      await queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('POS switched on');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not switch POS on');
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Link copied!');
    if (user?.id) { localStorage.setItem(`setup_link_shared_${user.id}`, '1'); setLinkShared(true); }
  };

  // Trial-days-left + escalation rules now live in src/lib/trialStatus.js
  // (single source of truth) and are rendered by the TrialBanner component.

  // ── Shared content sections ──────────────────────────────────────────────────

  // The duplicate stat rows were merged into the single TodayMetrics component
  // (period selector + unified row), rendered in the main content below.

  // The rail, top bar, sub-tabs and mobile header now live in VendorShell
  // (mounted in Layout for every vendor page) — this page supplies content only.
  return (
    <div className="vd-scope flex flex-col">
      <div className="contents">
        <main className="contents">
          <div className="flex flex-col gap-5 px-8 pt-7 pb-12 max-[500px]:pb-24">
            {/* 1. Page header row — welcome, live indicator, range controls */}
            <DashboardHeaderRow
              user={user}
              period={period}
              onPeriodChange={handlePeriodChange}
              compareMode={compareMode}
              onCompareModeChange={handleCompareModeChange}
              lastUpdated={liveLastUpdated}
              onRefresh={refreshLiveOrders}
              isRefreshing={liveOrdersFetching}
              showLive={isStandardPaid}
            />

            {/* 2. Alerts slot — one stacked slot; every row renders the
                shared banner shape (warn / danger — the only two variants). */}
            <div className="flex flex-col gap-2">
              <TestModeBanner gateways={summary?.test_mode_gateways || []} navigate={navigate} />
              {isStandardPaid && liveStatus === 'disconnected' && (
                <ConnectionBanner onRetry={refreshLiveOrders} isRetrying={liveOrdersFetching} />
              )}
              <PublishBanner user={user} categories={categories} menuItems={menuItems} />
              <TrialBanner
                user={user}
                canPersist={!isAdminViewing}
                onUserUpdate={(patch) => setUser(prev => ({ ...prev, ...patch }))}
              />
              <AlertsBlock
                user={user}
                menuItems={menuItems}
                orders={liveOrders}
                isPaused={isPaused}
                pauseEndMs={pauseEndMs}
                onResume={handleResume}
                navigate={navigate}
              />
            </div>
            {isStandardPaid && liveOrdersLoading ? (
              <MetricsSkeleton />
            ) : (
              <SetupChecklist
                vendorId={user.id}
                vendorProfile={vendorProfile}
                menuItemCount={menuItems.length}
                linkShared={linkShared}
                hasOrders={hasOrders}
                onCopyLink={() => copyToClipboard(menuUrl)}
                navigate={navigate}
              />
            )}
            {/* 4. KPI strip — one card, five cells (folds in cash on hand) */}
            {isStandardPaid && hasOrders && (
              <TodayMetrics vendorId={user.id} currency={currency} period={period} compareMode={compareMode} user={user} />
            )}
            {/* 5. Operate band — left: live operations; right: the setup and
                channel cards (the right column renders FIRST below 1280px —
                it's what a new vendor needs before they have orders). */}
            <div className="grid items-start gap-5 min-[1280px]:grid-cols-[minmax(0,1fr)_372px]">
              {/* Left column */}
              <div className="order-2 flex flex-col gap-5 min-[1280px]:order-1">
                {isStandardPaid && (
                  <LiveOrdersStrip
                    orders={liveOrders}
                    isLoading={liveOrdersLoading}
                    currency={currency}
                    onStatusChange={handleOrderStatusChange}
                    onOpenOrder={() => navigate(createPageUrl('OrderManagement'))}
                    status={liveStatus}
                    lastUpdated={liveLastUpdated}
                    isFetching={liveOrdersFetching}
                    onRefresh={refreshLiveOrders}
                    isNewOrder={isNewOrder}
                    onAcknowledge={acknowledgeOrders}
                    newCount={newCount}
                    onCancelOrder={() => navigate(createPageUrl('OrderManagement'))}
                    onAcceptFailed={acknowledgeFailedOrder}
                    onFailCancel={(order) => failCancelMutation.mutate(order)}
                  />
                )}
                {isStandardPaid && liveOrders.length > 0 && (
                  <RecentOrdersCard
                    orders={liveOrders.slice(0, 6)}
                    currency={currency}
                    onStatusChange={(s) => updateOrderStatusMutation.mutate(s)}
                    navigate={navigate}
                  />
                )}
                {isStandardPaid && <React.Suspense fallback={<div className="h-16 vd-card animate-pulse" />}><DiscountManager user={user} /></React.Suspense>}
              </div>
              {/* Right column */}
              <div className="order-1 flex flex-col gap-5 min-[1280px]:order-2">
                <ShareStoreCard
                  menuUrl={menuUrl}
                  webMenuUrl={webMenuUrl}
                  vendorSlug={user.vendor_slug}
                  onCopyLink={() => copyToClipboard(menuUrl)}
                  onQrCode={() => { window.open(`https://api.qrserver.com/v1/create-qr-code/?size=800x800&data=${encodeURIComponent(menuUrl)}`, '_blank'); if (user?.id) { localStorage.setItem(`setup_link_shared_${user.id}`, '1'); setLinkShared(true); } }}
                />
                <OrderingChannelsCard>
                  <WhatsAppOrderingToggle vendorId={user.id} />
                  {isAllInOne && (
                    <React.Suspense fallback={<div className="h-8 animate-pulse rounded-vd-control bg-vd-muted" />}>
                      <KioskSettings user={user} onUserUpdate={(updated) => setUser(prev => ({ ...prev, ...updated }))} />
                    </React.Suspense>
                  )}
                </OrderingChannelsCard>
                {isStandardPaid && (
                  <React.Suspense fallback={<div className="h-48 vd-card animate-pulse" />}>
                    <WhatsAppIntegration vendorId={user.id} vendorPhone={user.vendor_whatsapp} menuUrl={menuUrl} />
                  </React.Suspense>
                )}
                {!isStandardPaid && (
                  <button onClick={() => navigate(createPageUrl('VendorPayment'))} className="vd-card p-5 flex items-center justify-between text-left hover:border-vd-accent transition">
                    <div><p className="vd-h3">Upgrade Plan</p><p className="text-vd-meta text-sm mt-0.5">Unlock orders, analytics & more</p></div>
                    <div className="w-12 h-12 bg-vd-muted rounded-vd-control flex items-center justify-center"><Crown className="w-6 h-6 text-vd-meta" /></div>
                  </button>
                )}
              </div>
            </div>
            {isStandardPaid && (
              <React.Suspense fallback={<div className="h-48 vd-card animate-pulse" />}>
                <PerformanceBand
                  user={user}
                  currency={currency}
                  period={period}
                  menuItemCount={menuItems.length}
                  navigate={navigate}
                  showAnalyticsCards={isStandardPaid && hasOrders}
                  showReviews={isAllInOne}
                />
              </React.Suspense>
            )}
            {/* 7. Setup & integrations + shortcuts — below the KPIs and the
                orders / revenue panels. Status is live; plan-locked cards keep
                their place with a 🔒 upgrade cue. */}
            {isStandardPaid && (
              <IntegrationsConnectCards
                vendorId={user.id}
                navigate={navigate}
                effectiveTier={effectiveTier}
              />
            )}
            <ShortcutsRow navigate={navigate} effectiveTier={effectiveTier} />
            {isAllInOne && (
              <React.Suspense fallback={<div className="h-48 vd-card animate-pulse" />}>
                <FloorDevicesBand
                  showTables={tableEnabled}
                  showTerminals={!posAdminDisabled}
                  tables={tables}
                  onTableStatus={(s) => updateTableStatusMutation.mutate(s)}
                  onViewAll={() => navigate(createPageUrl('DiningTableManager'))}
                  modules={[
                    { icon: Receipt, label: 'POS system', description: 'Counter sales', enabled: posEnabled, onToggle: () => !posAdminDisabled && toggleFeature('feature_pos_enabled', posEnabled), adminDisabled: posAdminDisabled, onAdminEnable: loggedInUser?.role === 'admin' ? enablePosAsAdmin : null },
                    { icon: ChefHat, label: 'Kitchen display', description: 'Kitchen screen', enabled: kitchenEnabled, onToggle: () => !kitchenAdminDisabled && toggleFeature('feature_kitchen_display_enabled', kitchenEnabled), adminDisabled: kitchenAdminDisabled },
                    { icon: Users, label: 'Table management', description: 'Dine-in control', enabled: tableEnabled, onToggle: () => !tableAdminDisabled && toggleFeature('feature_table_management_enabled', tableEnabled), adminDisabled: tableAdminDisabled },
                  ]}
                  user={user}
                  onUserUpdate={(updated) => setUser(prev => ({ ...prev, ...updated }))}
                />
              </React.Suspense>
            )}
          </div>
        </main>
      </div>

      <RiderGateDialog
        gate={riderGate}
        currency={currency}
        onResolved={() => setRiderGate(null)}
        onClose={() => setRiderGate(null)}
      />
    </div>
  );
}