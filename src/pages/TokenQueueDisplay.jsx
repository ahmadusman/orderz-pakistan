import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import useStandalone from '@/hooks/useStandalone';
import StandaloneManifest from '@/components/standalone/StandaloneManifest';
import NeedsTabletScreen from '@/components/standalone/NeedsTabletScreen';

const STATUS_COLORS = {
  pending:   { bg: '#FEF3C7', text: '#92400E', border: '#FCD34D', label: 'Waiting' },
  confirmed: { bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD', label: 'Confirmed' },
  preparing: { bg: '#FFF7ED', text: '#9A3412', border: '#FDBA74', label: 'Preparing' },
  ready:     { bg: '#D1FAE5', text: '#065F46', border: '#6EE7B7', label: 'Ready ✓' },
  delivered: { bg: '#E5E7EB', text: '#6B7280', border: '#D1D5DB', label: 'Done' },
  cancelled: { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5', label: 'Cancelled' },
};

function TokenCard({ order, highlight, big }) {
  const st = STATUS_COLORS[order.status] || STATUS_COLORS.pending;
  return (
    <div
      className={`rounded-2xl border-2 flex flex-col items-center justify-center p-5 transition-all ${highlight ? 'scale-105 shadow-2xl' : 'shadow'}`}
      style={{ backgroundColor: st.bg, borderColor: st.border }}
    >
      <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: st.text }}>
        {order.order_source === 'kiosk' ? 'Kiosk' : order.order_source === 'counter' ? 'Counter' : order.order_source === 'table' ? 'Table' : 'Order'}
      </p>
      <p className={big ? 'text-6xl xl:text-7xl' : 'text-5xl'} font-black style={{ color: st.text }}>{order.order_token || order.order_number}</p>
      {order.table_number && (
        <p className="text-sm mt-1 font-medium" style={{ color: st.text }}>Table {order.table_number}</p>
      )}
      <div className="mt-3 px-3 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: st.border, color: st.text }}>
        {st.label}
      </div>

    </div>
  );
}

export default function TokenQueueDisplay() {
  const urlParams = new URLSearchParams(window.location.search);
  const urlVendorId = urlParams.get('vendor');

  // Standalone mode (?app=1): unattended wall display. Bigger tokens, a
  // tablet-minimum gate, its own install identity, and — critical here — a
  // visible connection-lost banner. A board frozen on old numbers with no
  // indication is worse than one that says it has lost connection.
  const isStandalone = useStandalone();
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);

  // Live clock + staleness tick. The board re-renders only on data changes,
  // so without this the header clock (and the lost-connection check below)
  // would silently freeze between identical polls.
  const [now, setNow] = useState(() => new Date());
  const [lastGoodFetch, setLastGoodFetch] = useState(null);
  const [bootAt] = useState(() => Date.now());

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.removeEventListener('resize', onResize);
      clearInterval(tick);
    };
  }, []);

  const [nowCalling, setNowCalling] = useState(null);
  const [prevReadyIds, setPrevReadyIds] = useState(new Set());
  const audioRef = useRef(null);

  // Vendor ID: an explicit ?vendor= URL param takes precedence (the queue
  // display is opened on a kitchen tablet with the vendor baked into the link).
  // Otherwise resolve via useEffectiveVendor so admin impersonation targets the
  // impersonated vendor, not the admin's own account.
  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  const vendorId = urlVendorId || effectiveUser?.id;

  const playChime = () => {
    try {
      // Web Audio API bell chime — two ascending tones
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [880, 1320].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = now + i * 0.18;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.3, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    } catch (e) { /* no-op */ }
  };

  const { data: profile } = useQuery({
    queryKey: ['queue-profile', vendorId],
    queryFn: async () => {
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return profiles[0] || null;
    },
    enabled: !!vendorId,
    staleTime: 10 * 60 * 1000,
  });

  // Public, minimal, PII-free queue data. Order RLS requires a vendor session,
  // which an unattended wall tablet does not have, so the board reads through
  // the getQueueDisplay service-role function. It returns only token number,
  // status, source and table — never customer name/phone/address/items/totals.
  const { data: orders = [] } = useQuery({
    queryKey: ['queue-orders', vendorId],
    queryFn: async () => {
      const res = await base44.functions.invoke('getQueueDisplay', { vendor_id: vendorId });
      setLastGoodFetch(Date.now());
      return res.data?.orders || [];
    },
    enabled: !!vendorId,
    ...visibilityPollOptions(5000),
    staleTime: 0,
  });

  // Detect newly "ready" orders to announce
  useEffect(() => {
    const readyOrders = orders.filter(o => o.status === 'ready' && o.order_token);
    const newlyReady = readyOrders.filter(o => !prevReadyIds.has(o.id));
    if (newlyReady.length > 0) {
      setNowCalling(newlyReady[0]);
      playChime();
      const t = setTimeout(() => setNowCalling(null), 6000);
      setPrevReadyIds(new Set(readyOrders.map(o => o.id)));
      return () => clearTimeout(t);
    }
    setPrevReadyIds(new Set(readyOrders.map(o => o.id)));
  }, [orders]);

  const activeOrders = orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const readyOrders = activeOrders.filter(o => o.status === 'ready');
  const waitingOrders = activeOrders.filter(o => o.status !== 'ready');
  const primaryColor = profile?.design_config?.primary_color || '#3B82F6';
  const storeName = profile?.vendor_store_name || 'Queue Display';

  // Lost connection: no successful poll for 30s (or none at all since load).
  // The board keeps showing the last numbers but says so, loudly.
  const lostConnection = !!vendorId && (
    (lastGoodFetch && now.getTime() - lastGoodFetch > 30000) ||
    (!lastGoodFetch && now.getTime() - bootAt > 30000)
  );

  // Landscape/tablet minimum in standalone: a phone-sized token board is
  // unreadable from across a room — refuse instead of rendering it tiny.
  if (isStandalone && viewportWidth < 768) {
    return (
      <>
        <StandaloneManifest appKey="token" />
        <NeedsTabletScreen
          title="Queue display needs a larger screen"
          description="This board is built to be read from across a room — open it on a tablet, TV or display at least 768px wide."
        />
      </>
    );
  }

  if (!vendorId && resolvingVendor) {
    return (
      <>
        {isStandalone && <StandaloneManifest appKey="token" />}
        <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-gray-700 border-t-white rounded-full animate-spin" />
        </div>
      </>
    );
  }

  if (!vendorId) {
    return (
      <>
        {isStandalone && <StandaloneManifest appKey="token" />}
        <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
          <div className="text-center">
            <p className="text-2xl font-bold mb-2">No Vendor Selected</p>
            <p className="text-gray-400">Add ?vendor=YOUR_VENDOR_ID to the URL, or log in as a vendor.</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {isStandalone && <StandaloneManifest appKey="token" />}
      <div className="min-h-screen bg-gray-950 text-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-8 py-5 border-b border-gray-800" style={{ background: `linear-gradient(90deg, ${primaryColor}22, transparent)` }}>
        <div className="flex items-center gap-4">
          {profile?.vendor_logo_url && (
            <img src={profile.vendor_logo_url} alt={storeName} className="w-12 h-12 rounded-xl object-cover" />
          )}
          <div>
            <h1 className={isStandalone ? 'text-3xl xl:text-5xl font-black' : 'text-2xl font-black'}>{storeName}</h1>
            <p className="text-gray-400 text-sm">Live Order Queue</p>
          </div>
        </div>
        <div className="text-right">
          <p className={isStandalone ? 'text-4xl xl:text-5xl font-mono font-bold text-white' : 'text-3xl font-mono font-bold text-white'}>
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
          <p className="text-gray-400 text-sm">{now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</p>
        </div>
      </div>

      {/* Connection-lost banner — a frozen board must say so */}
      {lostConnection && (
        <div className="bg-red-600 text-white py-3 px-8 text-center font-bold uppercase tracking-widest">
          ⚠ Connection lost — showing last known numbers. Check this display&apos;s internet.
        </div>
      )}

      {/* "Now Calling" flash banner */}
      {nowCalling && (
        <div
          className="py-5 px-8 text-center animate-pulse"
          style={{ backgroundColor: primaryColor }}
        >
          <p className="text-white text-lg font-bold uppercase tracking-widest">🔔 Now Ready — Please Collect</p>
          <p className={isStandalone ? 'text-white text-6xl xl:text-7xl font-black mt-1' : 'text-white text-5xl font-black mt-1'}>{nowCalling.order_token}</p>
        </div>
      )}

      <div className="flex flex-1 gap-0 overflow-hidden">
        {/* Ready section */}
        <div className={isStandalone ? 'w-[38%] border-r border-gray-800 flex flex-col bg-gray-900' : 'w-72 border-r border-gray-800 flex flex-col bg-gray-900'}>
          <div className="px-6 py-4 border-b border-gray-800">
            <p className="text-green-400 font-bold text-lg uppercase tracking-wide">✅ Ready to Collect</p>
            <p className="text-gray-500 text-sm">{readyOrders.length} order{readyOrders.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {readyOrders.length === 0 ? (
              <div className="text-center py-10 text-gray-600">
                <p className="text-4xl mb-2">⏳</p>
                <p className="text-sm">No orders ready yet</p>
              </div>
            ) : (
              readyOrders.map(order => (
                <TokenCard key={order.id} order={order} highlight={nowCalling?.id === order.id} big={isStandalone} />
              ))
            )}
          </div>
        </div>

        {/* Queue section */}
        <div className="flex-1 flex flex-col">
          <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
            <div>
              <p className="text-yellow-400 font-bold text-lg uppercase tracking-wide">🍳 In Queue</p>
              <p className="text-gray-500 text-sm">{waitingOrders.length} order{waitingOrders.length !== 1 ? 's' : ''}</p>
            </div>
            <div className="flex gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-yellow-200 inline-block" /> Waiting</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-300 inline-block" /> Preparing</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-blue-300 inline-block" /> Confirmed</span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {waitingOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-700">
                <p className="text-6xl mb-4">🎉</p>
                <p className="text-xl font-bold">Queue is Clear!</p>
                <p className="text-sm mt-1">All orders have been served</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {waitingOrders.map(order => (
                  <TokenCard key={order.id} order={order} highlight={false} big={isStandalone} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer stats */}
      <div className="border-t border-gray-800 px-8 py-3 flex items-center justify-between text-sm text-gray-500">
        <span>Today: {orders.length} total orders</span>
        <span>POS · Kiosk · Table Queue System</span>
        <span className="flex items-center gap-2">
          {lostConnection ? (
            <>
              <span className="w-2 h-2 bg-red-500 rounded-full inline-block" />
              Connection lost · retrying
            </>
          ) : (
            <>
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse inline-block" />
              Live · Updates every 5s
            </>
          )}
        </span>
      </div>
      </div>
    </>
  );
}