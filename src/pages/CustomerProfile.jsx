import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LogOut, Star, ArrowLeft, Gift, Plus, Lock, AlertCircle, Loader2, CheckCircle } from 'lucide-react';
import ProfileDetailsSection from '@/components/profile/ProfileDetailsSection';
import ProfileAddressesSection from '@/components/profile/ProfileAddressesSection';
import ProfileLoyaltySection from '@/components/profile/ProfileLoyaltySection';
import ProfileOrderHistorySection from '@/components/profile/ProfileOrderHistorySection';

const GC_PIN_RE = /^\d{4,6}$/;

// "My gift cards" — inlined here (no separate file needed). Cards the customer
// saved to their account; adding one proves the PIN once (or sets it on first
// use), then the card auto-applies at checkout. All vendor-private reads go
// through the redeemGiftCard backend (list_mine / save_to_account).
function GiftCardsSection() {
  const [cards, setCards] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [pinMode, setPinMode] = useState('enter');
  const [showPin, setShowPin] = useState(false);
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [justAdded, setJustAdded] = useState(false);

  const loadCards = async () => {
    setLoadingList(true);
    try {
      const res = await base44.functions.invoke('redeemGiftCard', { list_mine: true }).then((r) => r.data);
      setCards(Array.isArray(res?.cards) ? res.cards : []);
    } catch {
      setCards([]);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => { loadCards(); }, []);

  const resetAdd = () => {
    setAdding(false); setCode(''); setShowPin(false); setPin(''); setPinConfirm('');
    setError(null); setPinMode('enter');
  };

  const handleAdd = async () => {
    if (!code.trim()) { setError('Enter the gift card code'); return; }
    if (showPin) {
      if (pinMode === 'setup') {
        if (!GC_PIN_RE.test(pin)) { setError('PIN must be 4 to 6 digits'); return; }
        if (pin !== pinConfirm) { setError('The two PINs do not match'); return; }
      } else if (!GC_PIN_RE.test(pin)) { setError('Enter the 4 to 6 digit PIN'); return; }
    }
    setBusy(true);
    setError(null);
    try {
      const res = await base44.functions
        .invoke('redeemGiftCard', { save_to_account: true, code: code.trim().toUpperCase(), pin: showPin ? pin : undefined })
        .then((r) => r.data);
      if (res?.saved) {
        setJustAdded(true);
        resetAdd();
        await loadCards();
        setTimeout(() => setJustAdded(false), 3000);
      } else {
        setError(res?.error || 'Could not add this card');
      }
    } catch (err) {
      const data = err?.response?.data || {};
      if (data.needs_pin_setup) {
        setShowPin(true); setPinMode('setup');
        setError('This card has no PIN yet. Set one to add it.');
      } else if (data.needs_pin) {
        setShowPin(true); setPinMode('enter');
        setError('This card is protected. Enter its PIN to add it.');
      } else {
        setError(data.error || 'Could not add this card');
        if (data.pin_wrong) setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const sectionStyle = { background: 'var(--of-color-card)', border: '1px solid var(--of-color-card-border)', borderRadius: 18 };

  return (
    <section className="p-4 sm:p-5" style={sectionStyle}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--of-color-text)' }}>
          <Gift className="w-4 h-4" style={{ color: 'var(--of-color-primary)' }} />
          My gift cards
        </h2>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--of-color-primary)' }}>
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        )}
      </div>

      {justAdded && (
        <div className="mt-3 flex items-center gap-2 p-2 rounded-lg text-xs" style={{ background: 'color-mix(in srgb, var(--of-color-primary) 10%, transparent)', color: 'var(--of-color-primary)' }}>
          <CheckCircle className="w-4 h-4" /> Card added to your account.
        </div>
      )}

      <div className="mt-3 space-y-2">
        {loadingList ? (
          <p className="text-sm" style={{ color: 'var(--of-color-text-muted)' }}>Loading…</p>
        ) : cards.length === 0 && !adding ? (
          <p className="text-sm" style={{ color: 'var(--of-color-text-muted)' }}>No saved cards yet. Add one and it'll apply automatically at checkout.</p>
        ) : (
          cards.map((c) => (
            <div key={c.card_id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'color-mix(in srgb, var(--of-color-text) 4%, transparent)' }}>
              <span className="font-mono text-sm" style={{ color: 'var(--of-color-text)' }}>•••• {String(c.code).slice(-4)}</span>
              <span className="text-sm font-bold" style={{ color: 'var(--of-color-text)' }}>{c.currency} {Number(c.current_balance).toFixed(2)}</span>
            </div>
          ))
        )}
      </div>

      {adding && (
        <div className="mt-3 space-y-2 p-3 rounded-xl" style={{ border: '1px solid var(--of-color-card-border)' }}>
          {error && (
            <div className="flex items-center gap-2 p-2 bg-red-50 rounded text-xs text-red-700">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </div>
          )}
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD-EFGH-JKLM" className="font-mono uppercase tracking-wider text-center" maxLength={14} disabled={showPin} />
          {showPin && (
            <div className="space-y-2 p-2 rounded-lg" style={{ background: 'color-mix(in srgb, var(--of-color-text) 4%, transparent)' }}>
              <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--of-color-text-muted)' }}>
                <Lock className="w-3.5 h-3.5" />
                {pinMode === 'setup' ? 'Set a PIN for this card (4–6 digits)' : 'Enter the card PIN'}
              </p>
              <Input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="PIN" className="text-center tracking-widest" maxLength={6} />
              {pinMode === 'setup' && (
                <Input type="password" inputMode="numeric" value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Confirm PIN" className="text-center tracking-widest" maxLength={6} />
              )}
            </div>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={resetAdd} disabled={busy}>Cancel</Button>
            <Button type="button" size="sm" onClick={handleAdd} disabled={busy} className="flex-1" style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : showPin ? 'Add card' : 'Continue'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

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

  const displayName = user.customer_display_name || user.full_name || (user.email || '').split('@')[0] || 'Your profile';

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

          <ProfileLoyaltySection
            points={points}
            lifetimePoints={loyaltyView?.customer?.lifetime_points || 0}
            tier={loyaltyView?.customer?.current_tier}
            vendorId={vendorId}
            loading={loyaltyLoading}
          />

          <GiftCardsSection />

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