import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { LogOut, Star, ArrowLeft, MessageCircle } from 'lucide-react';
import ProfileDetailsSection from '@/components/profile/ProfileDetailsSection';
import ProfileAddressesSection from '@/components/profile/ProfileAddressesSection';
import ProfileLoyaltySection from '@/components/profile/ProfileLoyaltySection';
import ProfileOrderHistorySection from '@/components/profile/ProfileOrderHistorySection';

// The customer's own profile — reachable from the customer menus (bottom nav,
// app bar, web header). It only ever reads and writes the SIGNED-IN customer's
// own User record (updateMe) and their own loyalty view (keyed by
// customer_user_id server-side): no entity ids are taken from the URL.
export default function CustomerProfile() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const paramVendorId = searchParams.get('vendor') || null;

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Login gate: the platform's own login screen, then straight back here.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await base44.auth.me();
        if (alive) setUser(me);
      } catch {
        // Not signed in: the platform's login screen, then back to the profile.
        base44.auth.redirectToLogin(window.location.href);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // Trap the device / browser Back button. Reaching this screen goes through the
  // platform login redirect, which leaves the login page directly behind us in
  // history — so a plain Back would bounce into login and loop. Push a sentinel
  // entry and, when Back pops it, route to the store's menu instead (the "main
  // app" the customer expects).
  useEffect(() => {
    const target = paramVendorId ? `/AppMenu?vendor=${paramVendorId}` : '/';
    try { window.history.pushState(null, '', window.location.href); } catch { /* ignore */ }
    const onPop = () => navigate(target, { replace: true });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [paramVendorId, navigate]);

  // Which store's loyalty to show: the one the customer came from, otherwise
  // the store they ordered from last (their own orders only).
  const { data: lastVendorId } = useQuery({
    queryKey: ['profile-last-vendor', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerOrders', { limit: 1 });
      return res.data?.orders?.[0]?.vendor_id || null;
    },
    enabled: !!user && !paramVendorId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const vendorId = paramVendorId || lastVendorId || null;

  const { data: vendorProfile } = useQuery({
    queryKey: ['profile-vendor', vendorId],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId }, '-created_date', 1);
      return rows?.[0] || null;
    },
    enabled: !!vendorId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: loyaltyView, isLoading: loyaltyLoading } = useQuery({
    queryKey: ['profile-loyalty', vendorId, user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerLoyaltyView', { vendor_id: vendorId });
      return res.data || null;
    },
    enabled: !!user && !!vendorId,
    staleTime: 30 * 1000,
  });

  const brand = vendorProfile?.design_config?.primary_color || '#2e6be6';
  const tokens = useMemo(() => ({
    '--of-color-bg': '#f6f7fb',
    '--of-color-card': '#ffffff',
    '--of-color-card-border': '#e5e7eb',
    '--of-color-text': '#1b2430',
    '--of-color-text-muted': '#5b6675',
    '--of-color-primary': brand,
    '--of-color-on-primary': '#ffffff',
    '--of-color-danger': '#dc2626',
  }), [brand]);

  const points = loyaltyView?.customer?.total_points || 0;

  const logout = async () => {
    await base44.auth.logout('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--of-color-bg, #f6f7fb)' }}>
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return null;

  const displayName = user.full_name || (user.email || '').split('@')[0] || 'Your profile';

  return (
    <div className="min-h-screen" style={{ ...tokens, background: 'var(--of-color-bg)', color: 'var(--of-color-text)' }}>
      <div className="mx-auto w-full max-w-2xl pb-16">
        {/* Header — name + points badge */}
        <header className="px-4 sm:px-5 pt-5 pb-4" style={{ background: 'var(--of-color-card)' }}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              // Always go to the app menu, never browser-back: reaching the
              // profile often goes through the platform login redirect, so the
              // previous history entry is the login page — navigate(-1) would
              // bounce there and loop straight back in. Go to the store's menu
              // (replace, so Back from the menu then leaves the app cleanly).
              onClick={() => navigate(vendorId ? `/AppMenu?vendor=${vendorId}` : '/', { replace: true })}
              aria-label="Back"
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{ background: 'color-mix(in srgb, var(--of-color-text) 6%, transparent)' }}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--of-color-text-muted)' }}>
                My account
              </p>
              <h1 className="text-xl font-extrabold truncate" style={{ color: 'var(--of-color-text)' }}>{displayName}</h1>
            </div>

            <div
              className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold shrink-0"
              style={{ background: 'color-mix(in srgb, var(--of-color-primary) 12%, transparent)', color: 'var(--of-color-primary)' }}
            >
              <Star className="w-3.5 h-3.5" />
              {Number(points || 0).toLocaleString()} pts
            </div>
          </div>
        </header>

        <div className="px-4 sm:px-5 pt-4 space-y-4">
          <ProfileDetailsSection user={user} onSaved={setUser} />

          <ProfileAddressesSection
            addresses={user.customer_delivery_addresses || []}
            onChange={(addresses) => setUser((u) => ({ ...u, customer_delivery_addresses: addresses }))}
          />

          <ProfileOrderHistorySection user={user} />

          {/* WhatsApp order-updates opt-in. Messaging the store first opens the
              chat so the store's WhatsApp can push status updates back, and
              keeps the store's number from being flagged for unsolicited
              messages. "status" falls through to the recent-order lookup in
              whatsappAutoReply, so the customer gets their latest status at once. */}
          {vendorProfile?.vendor_whatsapp && (
            <section
              className="p-4 sm:p-5"
              style={{ background: 'var(--of-color-card)', border: '1px solid var(--of-color-card-border)', borderRadius: 18 }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: 'rgba(37,211,102,0.12)' }}
                >
                  <MessageCircle className="w-5 h-5" style={{ color: '#25D366' }} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>
                    Order updates on WhatsApp
                  </h2>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--of-color-text-muted)' }}>
                    Want live updates for your orders? Send us <b>“status”</b> on WhatsApp
                    {vendorProfile.vendor_store_name ? ` at ${vendorProfile.vendor_store_name}` : ''}.
                    We’ll reply with your latest order’s status and keep you posted as it’s confirmed,
                    prepared and delivered.
                  </p>
                  <a
                    href={`https://wa.me/${String(vendorProfile.vendor_whatsapp).replace(/\D/g, '')}?text=status`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 mt-3 w-full sm:w-auto px-4 py-2.5 rounded-xl text-sm font-semibold"
                    style={{ background: '#25D366', color: '#ffffff' }}
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send “status” on WhatsApp
                  </a>
                </div>
              </div>
            </section>
          )}

          <ProfileLoyaltySection
            points={points}
            lifetimePoints={loyaltyView?.customer?.lifetime_points || 0}
            tier={loyaltyView?.customer?.current_tier}
            vendorId={vendorId}
            loading={loyaltyLoading}
          />

          <Button
            variant="outline"
            onClick={logout}
            className="w-full"
            style={{ color: 'var(--of-color-danger)', borderColor: 'var(--of-color-card-border)' }}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Log out
          </Button>

          <p className="text-center text-[11px] pb-4" style={{ color: 'var(--of-color-text-muted)' }}>
            Only your own details, addresses and points are shown here.
          </p>
        </div>
      </div>
    </div>
  );
}