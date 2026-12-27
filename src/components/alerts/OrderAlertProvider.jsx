// App-level new-order alert (Pass F).
//
// One provider, mounted in the app shell in src/App.jsx ABOVE the router
// outlet, so the alert survives navigation and fires on every authenticated
// vendor route. It owns: the Order subscription (+ polling fallback), the
// dedupe/watermark, the repeating alarm, the tab-title alert, the audio
// unlock banner, the sound-state indicator and the Acknowledge affordance.
// No screen runs its own copy of any of that.
//
// Suppression rules:
//   • counter orders (order_source 'counter' / source 'pos' / order_type
//     'counter') never ring ON THE TILL that rang them up — but they DO ring
//     on every other screen (Order Management, Kitchen Display), because the
//     people there have not seen that sale yet. A paid POS sale lands at
//     'confirmed', not 'pending', so it is treated as needing attention while
//     it sits in that starting state;
//   • 'awaiting_payment' orders never ring — alerts fire only after the
//     payment capture promotes them to 'pending';
//   • an order is never alerted twice: ids are deduped in-session, and a
//     persisted per-vendor watermark (highest created_date already
//     accounted for) means a reload can never re-alert an order that
//     existed before the refresh.

import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { isCounterChannel } from '@/lib/orderChannel';
import {
  playOnce, unlock, isBlocked, getSettings, setSettings, subscribeSettings,
} from '@/lib/orderAlarm';
import { Volume2, VolumeX, BellRing, Check } from 'lucide-react';

const POLL_MS = 15000;              // polling fallback for the realtime channel
// Statuses that still count as "needs attention". Anything else (confirmed,
// preparing, ready, out_for_delivery, delivered, cancelled) counts as acted
// on and silences the alarm.
const NEW_STATUSES = ['pending', 'scheduled'];

const OrderAlertContext = createContext(null);
export function useOrderAlertContext() {
  return useContext(OrderAlertContext);
}

// True when this order was rung up at a till.
export function isCounterOrder(order) {
  return isCounterChannel(order) || order?.order_type === 'counter';
}

// Does this order still need someone to look at it? An ONLINE order starts at
// 'pending'/'scheduled'. A counter sale is rung up PAID and lands at
// 'confirmed' — the same state an accepted online order sits in — so the plain
// status list alone would treat every POS sale as already handled and it would
// never ring anywhere.
function isNeedsAttention(order) {
  if (!order?.status) return false;
  if (NEW_STATUSES.includes(order.status)) return true;
  return isCounterOrder(order) && order.status === 'confirmed';
}

// Full-screen operator surfaces (POS till). The provider renders NO floating
// overlays on these routes — instead ALL THREE alert elements (sound pill,
// enable-sound prompt, new-order banner) relocate in-flow into the surface's
// own chrome via POSSoundChip. In-flow chrome occupies layout space, so it can
// never cover — or swallow taps on — the search bar, table selector or any
// other operator control. This is relocation, not exemption: every element is
// still present on the POS, just moved. Detection and the alarm still run
// here; only the floating UI is suppressed.
const OPERATOR_SURFACES = ['/StandardPOS'];

// Customer-facing surfaces (ordering menu, table-QR screens, kiosk, token
// display, customer account pages). The vendor's new-order alert has NO
// business here: a logged-in customer would see the sound chip at the top of
// the screen and hear the vendor's alarm when they place an order themselves.
// Unlike the operator surfaces above this is a FULL exemption — detection,
// sound and floating UI are all skipped, not relocated. The gate lives in the
// provider itself (this file), which is the single call site mounted in the
// app shell in src/App.jsx above the router outlet; the transport effect and
// the render gate both check it. tests/orderAlertProvider.test.js exercises
// it through that same mounted path.
const CUSTOMER_SURFACES = [
  '/WebMenu', '/AppMenu', '/CustomerMenu', '/vendor/', '/KioskView',
  '/TokenQueueDisplay', '/ClaimRestaurant', '/ReviewForm',
  '/CustomerOrderHistory', '/CustomerAccount', '/CustomerProfile', '/CustomerLoyalty',
  '/PaymentSuccess', '/PaymentCancelled',
];

// Public marketing, legal and payment-return pages — open to anyone. The
// vendor's alert chrome has no business here: a signed-in visitor would see the
// enable/mute notification chip on the landing page and could switch the
// vendor's order alerts off from it. FULL exemption, like the customer surfaces
// above. The site root is matched exactly ('/' prefixes every route).
const PUBLIC_SURFACES = [
  '/landing', '/Pricing', '/Features', '/About', '/FAQ',
  '/gloriafood-alternative', '/lifetime-subscription',
  '/ComparisonPage', '/compare', '/PCICompliance',
  '/StaffLogin', '/VendorOnboarding', '/VendorTerms', '/VendorPrivacy',
  '/VendorAccountDeletion', '/oauth', '/p', '/SupportCenter',
  '/SupportAssistant', '/AccountDeletion', '/TermsAndConditions',
  '/PrivacyPolicy', '/AppDownloads', '/canada', '/pakistan', '/Canada',
  '/Pakistan', '/PayPalReturn', '/BankReturn', '/OrderStatus',
  '/SquareCallback', '/CustomerDisplay',
];

export default function OrderAlertProvider({ children }) {
  const { user } = useAuth();
  const vendorId = user?.id || null;
  const location = useLocation();
  const onOperatorSurface = OPERATOR_SURFACES.some((p) => location.pathname.startsWith(p));
  const isCustomerSurface = CUSTOMER_SURFACES.some((p) => location.pathname.startsWith(p));
  const isPublicSurface =
    location.pathname === '/' ||
    PUBLIC_SURFACES.some(
      (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
    );
  // Read by the (stable) detection callbacks at event time, so a route change
  // never needs to re-subscribe.
  const onOperatorSurfaceRef = useRef(onOperatorSurface);
  onOperatorSurfaceRef.current = onOperatorSurface;

  const [unackIds, setUnackIds] = useState(new Set());
  const [soundEnabled, setSoundEnabled] = useState(getSettings().enabled);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  // Bumped whenever the vendor changes a sound setting, so a live cadence
  // change (repeat interval / repeat-until-ack) re-arms the running alarm.
  const [settingsTick, setSettingsTick] = useState(0);

  const vendorIdRef = useRef(null);
  // Wall-clock of the last realtime event for this vendor. While the channel
  // is demonstrably alive, the 15s poll stands down entirely — the realtime
  // subscription is the only detection loop running. The poll only pays its
  // way when the channel is silent (its fallback role).
  const lastRealtimeAtRef = useRef(0);
  const watermarkRef = useRef('');
  const seenRef = useRef(new Set());
  // Last status observed per order id. Detection must distinguish "this order
  // was already here" from "this order just changed state" — the payment
  // capture promoting an order into 'pending' is the alert moment, and a
  // same-status tick must stay silent.
  const statusByIdRef = useRef(new Map());
  const alertedRef = useRef(new Set());
  const unackRef = useRef(new Set());
  const baseTitleRef = useRef('');

  const persistWatermark = useCallback(() => {
    try {
      localStorage.setItem(`orderAlertWatermark:${vendorIdRef.current}`, watermarkRef.current);
    } catch { /* ignore */ }
  }, []);

  const advanceWatermark = useCallback((order) => {
    const created = order?.created_date ? String(order.created_date) : '';
    if (created && created > watermarkRef.current) {
      watermarkRef.current = created;
      persistWatermark();
    }
  }, [persistWatermark]);

  const maybeAlert = useCallback((order, checkWatermark) => {
    if (!order || !order.id) return;
    if (order.status === 'awaiting_payment') return;
    // A counter sale is not news to the till that just rang it up — but every
    // OTHER screen (Order Management, Kitchen Display) must hear it. Scoped to
    // the surface, never to the order.
    if (isCounterOrder(order) && onOperatorSurfaceRef.current) return;
    if (!isNeedsAttention(order)) return;
    if (alertedRef.current.has(order.id)) return;
    const created = order.created_date ? String(order.created_date) : '';
    if (checkWatermark && created && created <= watermarkRef.current) return;
    alertedRef.current.add(order.id);
    unackRef.current = new Set([...unackRef.current, order.id]);
    setUnackIds(new Set(unackRef.current));
    playOnce();
  }, []);

  useEffect(() => subscribeSettings(() => {
    setSoundEnabled(getSettings().enabled);
    setSettingsTick((n) => n + 1);
  }), []);

  // Audio unlock — browsers (especially iOS) block audio until a user gesture.
  useEffect(() => { setAudioUnlocked(!isBlocked()); }, []);
  useEffect(() => {
    if (audioUnlocked) return;
    const onGesture = () => { if (unlock()) setAudioUnlocked(true); };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, [audioUnlocked]);

  // Track the page's natural title so we can restore it on acknowledge.
  // Titles we set ourselves ("(N) New order …") never update the baseline.
  useEffect(() => {
    const el = document.querySelector('title');
    if (!el) return;
    baseTitleRef.current = el.textContent || '';
    const obs = new MutationObserver(() => {
      const t = el.textContent || '';
      if (!/^\(\d+\) New order/.test(t)) baseTitleRef.current = t;
    });
    obs.observe(el, { childList: true });
    return () => obs.disconnect();
  }, []);

  // Tab-title alert + restore. Works even when the device is muted.
  useEffect(() => {
    const n = unackIds.size;
    if (n > 0) {
      document.title = `(${n}) New order${n > 1 ? 's' : ''} — OrderFlow`;
    } else if (baseTitleRef.current) {
      document.title = baseTitleRef.current;
    }
  }, [unackIds]);

  // Repeating alarm: rings CONTINUOUSLY until the vendor acts on the order —
  // accepted or cancelled (auto-ack on status change) or Acknowledge tapped.
  // There is no time cap: the alert never gives up on its own. Cadence comes
  // from the vendor's sound settings (repeat interval + repeat-until-ack),
  // the same store the Sound Settings card writes to.
  useEffect(() => {
    if (unackIds.size === 0) return;
    const s = getSettings();
    if (!s.repeatUntilAck) return;
    const interval = Math.max(2, Number(s.repeatInterval) || 4) * 1000;
    const t = setInterval(() => { playOnce(); }, interval);
    return () => clearInterval(t);
  }, [unackIds, settingsTick]);

  // Order transport: realtime subscription (primary) + 15s poll (fallback).
  useEffect(() => {
    if (!vendorId || isCustomerSurface || isPublicSurface) return undefined;
    vendorIdRef.current = vendorId;
    // Watermark: the highest created_date we have already accounted for.
    // Loaded from (or initialised — as "now" — into) localStorage, so after a
    // reload every order that already existed is at or below the watermark
    // and can never re-trigger the sound.
    let stored = '';
    try {
      stored = localStorage.getItem(`orderAlertWatermark:${vendorId}`) || '';
    } catch { /* ignore */ }
    watermarkRef.current = stored || new Date().toISOString();
    persistWatermark();
    lastRealtimeAtRef.current = 0; // first poll runs; realtime then takes over
    seenRef.current = new Set();
    statusByIdRef.current = new Map();
    alertedRef.current = new Set();
    unackRef.current = new Set();
    setUnackIds(new Set());

    let isActive = true;
    let unsub = () => {};
    const autoAckIfActed = (order) => {
      if (
        order.status && !isNeedsAttention(order) &&
        unackRef.current.has(order.id)
      ) {
        unackRef.current.delete(order.id);
        setUnackIds(new Set(unackRef.current));
      }
    };
    try {
      unsub = base44.entities.Order.subscribe((event) => {
        if (!isActive || !event) return;
        const order = event.data;
        if (!order || order.vendor_id !== vendorIdRef.current) return;
        lastRealtimeAtRef.current = Date.now();
        seenRef.current.add(order.id);
        statusByIdRef.current.set(order.id, order.status);
        if (event.type === 'create') {
          // Alert FIRST, against the pre-existing watermark, then advance it —
          // the order's own timestamp must not count against itself. An order
          // still awaiting payment has NOT alerted yet, so it must not push the
          // watermark past itself (its capture would then be silenced).
          maybeAlert(order, true);
          if (order.status !== 'awaiting_payment') advanceWatermark(order);
        } else if (event.type === 'update') {
          advanceWatermark(order);
          autoAckIfActed(order);
          // Payment capture promotes awaiting_payment → pending: that is the
          // moment the alert fires (never at creation of the unpaid order).
          maybeAlert(order, false);
        }
      });
    } catch {
      // Subscription unavailable — the poll below covers detection.
    }

    const poll = async () => {
      try {
        // Realtime healthy? Then this tick does nothing — zero query load.
        if (Date.now() - lastRealtimeAtRef.current < POLL_MS * 1.5) return;
        // Detection needs only an identifier + timestamp + routing/status —
        // never full order payloads (orderAlertSignal returns the projection).
        const res = await base44.functions.invoke('orderAlertSignal', {});
        const list = res?.data?.orders;
        if (!isActive || !Array.isArray(list)) return;
        list.forEach((order) => {
          if (!order || !order.id) return;
          const unseen = !seenRef.current.has(order.id);
          const prevStatus = statusByIdRef.current.get(order.id);
          seenRef.current.add(order.id);
          statusByIdRef.current.set(order.id, order.status);
          if (unseen) {
            maybeAlert(order, true);
            if (order.status !== 'awaiting_payment') advanceWatermark(order);
          } else {
            // A status TRANSITION into a needs-attention status is the alert
            // moment — the same rule the realtime update path applies. Without
            // this, an order first seen awaiting payment and later captured
            // (or promoted by any flow) was marked "seen" and never rang.
            if (prevStatus !== order.status) maybeAlert(order, false);
            autoAckIfActed(order);
            if (order.status !== 'awaiting_payment') advanceWatermark(order);
          }
        });
      } catch { /* ignore — realtime or the next poll covers it */ }
    };
    const pollTimer = setInterval(poll, POLL_MS);
    poll();

    return () => {
      isActive = false;
      unsub();
      clearInterval(pollTimer);
      unackRef.current = new Set();
      setUnackIds(new Set());
    };
  }, [vendorId, isCustomerSurface, isPublicSurface, advanceWatermark, maybeAlert, persistWatermark]);

  const acknowledge = useCallback(() => {
    unackRef.current = new Set();
    setUnackIds(new Set());
  }, []);

  const isNewOrder = useCallback((id) => unackIds.has(id), [unackIds]);
  const unlockAudio = useCallback(() => { setAudioUnlocked(unlock()); }, []);
  const toggleSound = useCallback(() => {
    const next = !getSettings().enabled;
    if (next) unlock();
    setSettings({ enabled: next });
  }, []);
  const testSound = useCallback(() => { unlock(); playOnce(); }, []);

  const value = {
    newCount: unackIds.size,
    isNewOrder,
    acknowledge,
    soundEnabled,
    toggleSound,
    audioUnlocked,
    unlockAudio,
    testSound,
  };

  return (
    <OrderAlertContext.Provider value={value}>
      {children}
      {vendorId && !onOperatorSurface && !isCustomerSurface && !isPublicSurface && (
        <>
          {/* Unacknowledged new orders — visible affordance while it rings.
              The CONTAINER never catches taps (pointer-events-none); only its
              interactive children do (pointer-events-auto). A tap that lands
              anywhere else — including the pill's padding or transparent
              surroundings — passes straight through to the page beneath. */}
          {unackIds.size > 0 && (
            <div
              data-testid="new-order-alert"
              className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[79] flex items-center gap-3 rounded-full bg-slate-900 px-4 py-2 text-white shadow-lg"
            >
              <BellRing className="w-4 h-4 animate-pulse text-amber-400" />
              <span className="text-sm font-medium">
                {unackIds.size === 1 ? '1 new order' : `${unackIds.size} new orders`}
              </span>
              <button
                type="button"
                onClick={acknowledge}
                data-testid="acknowledge-orders"
                className="pointer-events-auto flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold hover:bg-amber-400"
              >
                <Check className="w-3.5 h-3.5" />
                Acknowledge
              </button>
            </div>
          )}
          {/* Always-visible sound state — armed or muted — in ONE small corner
              chip. The enable-sound prompt lives INSIDE this cluster (it never
              floats over content on its own). Container pointer-events-none,
              interactive children pointer-events-auto. */}
          <div
            data-testid="sound-indicator"
            className="pointer-events-none fixed top-3 right-3 z-[78] flex items-center gap-1 rounded-full border border-slate-200 bg-white/90 px-1.5 py-1 shadow backdrop-blur"
          >
            {!audioUnlocked && (
              <button
                type="button"
                onClick={unlockAudio}
                data-testid="audio-unlock-banner"
                className="pointer-events-auto flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white"
              >
                <VolumeX className="w-3.5 h-3.5" />
                Enable sounds
              </button>
            )}
            <button
              type="button"
              onClick={toggleSound}
              data-testid="sound-toggle"
              title={soundEnabled ? 'Order sounds on — click to mute' : 'Order sounds muted — click to enable'}
              className={`pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full ${soundEnabled ? 'text-emerald-600' : 'text-slate-400'}`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </>
      )}
    </OrderAlertContext.Provider>
  );
}