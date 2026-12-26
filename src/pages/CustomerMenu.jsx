import { toast } from '@/lib/dialogs';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { claimWhatsAppTab, discardWhatsAppTab, goToWhatsApp, buildWaUrl } from '@/lib/whatsappOrderWindow';
import { orderFulfilment } from '@/lib/fulfilment';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import CustomerCheckoutDialog from '@/components/checkout/CustomerCheckoutDialog';
import ManualTransferPayDialog from '@/components/checkout/ManualTransferPayDialog';
import { isManualTransferMethod } from '@/lib/manualPayments';
import { startPayfastCheckout } from '@/lib/payfastCheckout';
import OfflineBanner from '@/components/pwa/OfflineBanner';
import useOnlineStatus from '@/hooks/useOnlineStatus';
import { useVendorResolution } from '@/hooks/useVendorResolution';
import { useActiveDeliveryZones } from '@/hooks/useActiveDeliveryZones';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { menuGridClass } from '@/lib/menuGrid';
import { selectSpecialOffers } from '@/lib/specialOffers';
import { invokeErrorMessage, orderErrorMessage } from '@/lib/orderErrorMessage';
import { validateCustomerOrder } from '@/lib/validateOrder';
import { prefillOrderForm, mergePrefill, loadLocalContact, saveLocalContact } from '@/lib/customerCheckoutPrefill';
import { getBannerSize } from '@/lib/bannerSize';
import { taxAmountFor } from '@/lib/taxCalc';
import { vendorTaxFor } from '@/lib/taxAuthority';
import {
  Search, ShoppingCart, X,
  Star, MapPin, Clock, Share2, Home, AlertCircle, Navigation, Smartphone, Utensils
} from 'lucide-react';
import DeliveryMap from '../components/checkout/DeliveryMap';import { useVendorRobotsMeta } from '@/hooks/useVendorRobotsMeta';
import { useVendorHeadMeta } from '@/hooks/useVendorHeadMeta';
import PersonalizedRecommendations from '../components/recommendations/PersonalizedRecommendations';
import PushNotificationManager from '../components/notifications/PushNotificationManager';
import ScheduledOrderPicker from '../components/checkout/ScheduledOrderPicker';import CategoryTabBar from '@/components/menu/CategoryTabBar';import PromoBannerCountdown from '@/components/menu/PromoBannerCountdown';import ItemDetailDialog from '@/components/menu/ItemDetailDialog';import FeaturedItemCard from '@/components/menu/FeaturedItemCard';import FeaturedStoryCard from '@/components/menu/FeaturedStoryCard';import PoweredByOrderFlow from '../components/webmenu/PoweredByOrderFlow';
import MenuSkeleton from '@/components/webmenu/MenuSkeleton';
import OperatingWindowBadge from '@/components/webmenu/OperatingWindowBadge';
import FoodgoMenuLayout from '@/components/foodgo/FoodgoMenuLayout';
import DrillInMenuLayout from '@/components/drillin/DrillInMenuLayout';
import CustomerMenuFooterNav from '@/components/webmenu/CustomerMenuFooterNav';
import useTablesideSession from '@/hooks/useTablesideSession';
import TablesideCheckPanel from '@/components/tableside/TablesideCheckPanel';
import TablesideRoundDialog from '@/components/tableside/TablesideRoundDialog';
import { generatePatternBackground, PATTERN_BACKGROUNDS, calculateDistance, isPointInPolygon, reverseGeocode } from '@/lib/menuUtils';
import { mapCustomerMenuConfig } from '@/components/theme/customerMenuConfig';
import { WebMenuThemeProvider, useWebMenuTheme } from '@/components/theme/WebMenuThemeProvider';
import { mapDesignToTheme } from '@/lib/themeBridge';
import MenuCategoryNav from '@/components/webmenu/MenuCategoryNav';
import MenuHero from '@/components/webmenu/MenuHero';
import CategorySectionHeader from '@/components/webmenu/CategorySectionHeader';
import { resolveLayoutConfig, resolveLayoutVariant } from '@/lib/layoutResolver';
import { dayWindows, windowContains } from '@/lib/hoursWindows';
import { resolveClassicDesign } from '@/lib/classicDesigns';
import ClassicDesign1Menu from '@/components/classic/ClassicDesign1Menu';
import ClassicDesign2Menu from '@/components/classic/ClassicDesign2Menu';
import ClassicSpotlightMenu from '@/components/classic/ClassicDesignSpotlightMenu';
import ClassicCompactMenu from '@/components/classic/ClassicDesignCompactMenu';
import ClassicGalleryMenu from '@/components/classic/ClassicDesignGalleryMenu';
import ClassicRailMenu from '@/components/classic/ClassicDesignRailMenu';
import ClassicMagazineMenu from '@/components/classic/ClassicDesignMagazineMenu';
import ClassicStoriesMenu from '@/components/classic/ClassicDesignStoriesMenu';
import ClassicMenuCardMenu from '@/components/classic/ClassicDesignMenuCardMenu';
import ClassicCarouselMenu from '@/components/classic/ClassicDesignCarouselMenu';
import SeasonalBanner from '@/components/webmenu/SeasonalBanner';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';
import OrderTypeIndicator, { OrderTypeIndicatorSpacer } from '@/components/menu/OrderTypeIndicator';
import useSharedOrderType from '@/hooks/useSharedOrderType';
import { configureOrderType, getOrderType, setOrderType } from '@/lib/orderTypeStore';
import { findNextScheduledSlot } from '@/lib/scheduledSlots';
import { UNCLAIMED_ORDERING_MESSAGE, isUnclaimedListing } from '@/lib/claimStatus';
import useDeliveryAreaCheck from '@/hooks/useDeliveryAreaCheck';
import UnclaimedBanner from '@/components/menu/UnclaimedBanner';
import RightRail from '@/components/webmenu/variants/RightRail';
import MenuItemCard from '@/components/menu/MenuItemCard';
import CustomerMenuSplash from '@/components/menu/CustomerMenuSplash';
import PWAManifestGenerator from '@/components/pwa/PWAManifestGenerator';
import BranchSelector from '@/components/branches/BranchSelector';
import BranchSwitchButton from '@/components/branches/BranchSwitchButton';
import {
  BRANCH_BYPASS_PARAM, branchLinksOf, branchPickerActive,
  isBranchPicked, markBranchPicked, clearBranchPicked,
} from '@/lib/branchLinks';

// Generate SVG pattern backgrounds - same as DesignStudio
// Pattern backgrounds, distance, polygon & geocoding helpers moved to @/lib/menuUtils

// iOS detection that also catches iPadOS 13+, which reports as Macintosh with
// touch support instead of iPad. Used to suppress the custom install banner:
// iOS installability isn't reliably fixable client-side on this platform (no
// server-side head control; client-injected manifest links lose the race with
// Safari's head read), and a prompt that opens the wrong page is worse than
// none. The banner stays Android-only, where the install flow works.
const isIOSDevice = (() => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPad|iPhone|iPod/.test(ua);
  const isMacWithTouch = /Macintosh|MacIntel/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  return isAppleMobile || isMacWithTouch;
})();

export default function CustomerMenu({ previewMode, previewData, surface = 'app' } = {}) {
  // 'app' (default) = the PWA / standalone mobile menu — the /CustomerMenu
  // route and the PWA are unchanged by omission. WebMenu mounts this
  // component with surface="web" for phone-width visitors; the web surface
  // suppresses app-only behaviours: notification prompts, PWA manifest +
  // install banner, URL lat/lng writes, reverse geocoding, duplicate auth
  // probing and duplicate location detection.
  const isWebSurface = surface === 'web';
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { vendorId, profile, categories = [], menuItems = [], isLoading, error: profileError, overlay: seasonalOverlay, popularItemIds = [] } = useVendorResolution(searchParams, previewMode ? { preview: previewData } : undefined);
  const tableId = searchParams.get('table');
  // The per-table secret from the printed QR (?table=<id>&t=<token>). It opens
  // a signed server-side guest session; without it a table link can only
  // browse and the guest orders with their server.
  const qrTableToken = searchParams.get('t');
  const tableside = useTablesideSession({
    tableId,
    qrToken: qrTableToken,
    enabled: !!tableId && !previewMode,
  });
  useVendorRobotsMeta({ profile, vendorId, enabled: !previewMode });
  useVendorHeadMeta({ profile, vendorId, enabled: !previewMode });
  // An unclaimed (pre-built, not yet owned) listing can be browsed but never
  // ordered from: every ordering path below reads this one flag.
  const isUnclaimed = isUnclaimedListing(profile);
  // Offline: the cached menu stays browsable, ordering is blocked (no orders or
  // payments are ever queued offline — the server must price and validate).
  const isOffline = !useOnlineStatus();
  
  // NEW: Customer location from URL
  const customerLat = searchParams.get('lat');
  const customerLng = searchParams.get('lng');
  const [customerLocation, setCustomerLocation] = useState(
    customerLat && customerLng ? { lat: parseFloat(customerLat), lng: parseFloat(customerLng) } : null
  );
  const [distanceFromRestaurant, setDistanceFromRestaurant] = useState(null);
  const [isWithinDeliveryZone, setIsWithinDeliveryZone] = useState(true);
  const [deliveryZones, setDeliveryZones] = useState([]);
  const [gettingLocation, setGettingLocation] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  // Restore the cart saved for this store (read synchronously from the URL's
  // ?vendor so there is no empty-first-render race). In-memory state alone
  // resets whenever the page remounts — e.g. opening the cart/checkout view and
  // pressing Back — which is why the cart looked "emptied".
  const [cart, setCart] = useState(() => {
    try {
      const vid = new URLSearchParams(window.location.search).get('vendor');
      if (!vid) return [];
      const raw = localStorage.getItem(`cart:${vid}`);
      const saved = raw ? JSON.parse(raw) : null;
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [showItemDialog, setShowItemDialog] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showCheckout, setShowCheckout] = useState(false);
  // A manual pay-by-transfer order (bank transfer / Raast / JazzCash /
  // EasyPaisa) is NOT paid when it is placed: the customer pays into the
  // vendor's own account, so they get the transfer screen with the copyable
  // order number instead of the WhatsApp hand-off.
  const [manualPayOrder, setManualPayOrder] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  // Menu and Cart share ONE order-type selection (lib/orderTypeStore). It is
  // seeded from that store so the choice survives navigating between Menu, item
  // detail and Cart, and the two effects below keep store and orderForm in step.
  const sharedOrderType = useSharedOrderType();
  const initialOrderType = getOrderType();
  const [orderForm, setOrderForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_address: '',
    delivery_type: tableId ? 'dine_in' : initialOrderType.mode,
    payment_method: 'cash',
    notes: '',
    delivery_location: null,
    is_scheduled: tableId ? false : initialOrderType.scheduled,
    scheduled_for: null, pickup_time: null
  });
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [currentBannerIndex, setCurrentBannerIndex] = useState(0);

  // Order type ⇄ shared store. orderForm stays the field every price, payload
  // and checkout already reads; the store is what the Menu selectors and the
  // Cart's own buttons both write, so neither screen can drift from the other.
  useEffect(() => {
    if (tableId) return; // a table QR is locked to dine-in
    if (orderForm.delivery_type !== 'pickup' && orderForm.delivery_type !== 'delivery') return;
    const scheduled = orderForm.is_scheduled === true;
    setOrderType({
      mode: orderForm.delivery_type,
      scheduled,
      slot: scheduled ? (orderForm.scheduled_for || null) : null,
    });
  }, [orderForm.delivery_type, orderForm.is_scheduled, orderForm.scheduled_for, tableId]);

  useEffect(() => {
    if (tableId) return;
    setOrderForm((prev) => {
      if (prev.delivery_type !== 'pickup' && prev.delivery_type !== 'delivery') return prev;
      // The scheduled slot travels with the selection, so the checkout submits
      // exactly the date/time the indicator is showing.
      const nextSlot = sharedOrderType.scheduled
        ? (sharedOrderType.slot || prev.scheduled_for || null)
        : null;
      if (prev.delivery_type === sharedOrderType.mode
        && (prev.is_scheduled === true) === sharedOrderType.scheduled
        && (prev.scheduled_for || null) === nextSlot) return prev;
      return {
        ...prev,
        delivery_type: sharedOrderType.mode,
        is_scheduled: sharedOrderType.scheduled,
        scheduled_for: nextSlot,
        pickup_time: nextSlot,
      };
    });
  }, [sharedOrderType.mode, sharedOrderType.scheduled, sharedOrderType.slot, tableId]);

  // Teach the shared store what THIS restaurant offers, as soon as the profile
  // is known: a stored selection for a mode the vendor has turned off is
  // clamped to the vendor's first available mode, and "Schedule" is only
  // applied when the store can attach a real slot inside opening hours.
  useEffect(() => {
    if (tableId || !profile) return;
    const offered = (profile.vendor_order_types || ['pickup', 'delivery'])
      .filter((t) => t === 'pickup' || t === 'delivery');
    const scheduleEnabled = profile.scheduled_orders_enabled !== false;
    const scheduleSettings = {
      operatingHours: profile.vendor_operating_hours,
      timezone: profile.vendor_timezone || 'UTC',
      minLeadTime: profile.scheduled_orders_min_lead_time ?? 30,
      maxDaysAhead: profile.scheduled_orders_max_days_ahead ?? 7,
      slotInterval: profile.scheduled_orders_slot_interval ?? 30,
    };
    configureOrderType({
      allowedModes: offered,
      scheduleEnabled,
      nextSlot: scheduleEnabled ? () => findNextScheduledSlot(scheduleSettings) : null,
    });
  }, [tableId, profile]);

  // Every "cart / checkout" control goes through here, so an unclaimed listing
  // can never reach the checkout — it explains why instead.
  const openCheckout = () => {
    if (isUnclaimed) { toast.info(UNCLAIMED_ORDERING_MESSAGE); return; }
    setShowCheckout(true);
  };

  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [nextOpenTime, setNextOpenTime] = useState('');
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [ordersPaused, setOrdersPaused] = useState(false);
  const [pauseTimeRemaining, setPauseTimeRemaining] = useState(0);
  const [showSplash, setShowSplash] = useState(true);
  const [splashReady, setSplashReady] = useState(false);
  // Holds the splash mounted through its exit animation (splash_animation)
  // instead of unmounting instantly when the duration elapses.
  const [splashLeaving, setSplashLeaving] = useState(false);
  const [activeFooterTab, setActiveFooterTab] = useState('menu');
  // Linked branches: null = follow what this session already chose (kept in
  // sessionStorage), otherwise an explicit pick/switch made in this visit.
  const [branchPickedOverride, setBranchPickedOverride] = useState(null);

  // Carousel autoplay — carousel_interval (seconds). 0 = off. Reads profile
  // directly (design isn't resolved until after the early returns below), so
  // this hook stays unconditional. Mirrors the web WebBannerCarousel effect.
  useEffect(() => {
    const banners = (profile?.vendor_banners || []).filter(b => b.is_active);
    const interval = profile?.design_config?.carousel_interval;
    if (!interval || banners.length <= 1) return;
    const t = setInterval(
      () => setCurrentBannerIndex((p) => (p + 1) % banners.length),
      interval * 1000
    );
    return () => clearInterval(t);
  }, [profile?.vendor_banners, profile?.design_config?.carousel_interval]);

  useEffect(() => {
    // The auth probe runs on EVERY surface (a phone-width web visitor is often
    // the same signed-in customer as in the app) — only a preview is skipped.
    // Guests simply resolve to null, exactly as before.
    if (previewMode) return;
    const checkAuth = async () => {
      try {
        const user = await base44.auth.me();
        setCurrentUser(user || null);
        // Same prefill as the desktop web checkout: name, phone and the default
        // saved address, merged so nothing the customer already typed is lost.
        if (user) setOrderForm(prev => mergePrefill(prev, prefillOrderForm(user)));
      } catch (error) {
        setCurrentUser(null);
      }
    };
    checkAuth();
  }, []);

  // Carry the customer's contact over from last time on THIS device, so they
  // never re-type name / phone / address every order. Works for a guest and for
  // a signed-in user alike, and does not depend on the account being able to
  // store the phone. mergePrefill only fills fields still blank, so it never
  // clobbers anything the customer has already typed this visit.
  useEffect(() => {
    if (previewMode) return;
    const local = loadLocalContact(vendorId);
    if (local) setOrderForm(prev => mergePrefill(prev, local));
  }, [vendorId]);

  // Persist the cart for this store whenever it changes, so it survives opening
  // the cart/checkout and pressing Back, or a reload. Cleared to [] on a
  // completed order, which simply saves an empty cart.
  useEffect(() => {
    if (previewMode || !vendorId) return;
    try { localStorage.setItem(`cart:${vendorId}`, JSON.stringify(cart || [])); } catch { /* ignore */ }
  }, [cart, vendorId]);

  // PWA Install Prompt (app surface only — never on the public web menu)
  useEffect(() => {
    if (previewMode || isWebSurface) return;
    // Check if already installed or dismissed
    const isInstalled = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    const dismissed = localStorage.getItem(`pwa_install_dismissed_${vendorId}`);
    
    if (isInstalled || dismissed) {
      setShowInstallPrompt(false);
      return;
    }

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Show custom install prompt after a short delay
      setTimeout(() => setShowInstallPrompt(true), 2000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // iOS is intentionally excluded from the custom install banner (see
    // isIOSDevice): iOS installability isn't reliably fixable client-side here,
    // and a prompt that opens the wrong page is worse than none. The banner
    // remains Android-only, where the install flow works.

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [vendorId]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        console.log('PWA installed');
      }
      setDeferredPrompt(null);
    }
    setShowInstallPrompt(false);
  };

  const dismissInstallPrompt = () => {
    localStorage.setItem(`pwa_install_dismissed_${vendorId}`, 'true');
    setShowInstallPrompt(false);
  };

  // Auto-detect location on page load (only for non-dine-in). On the web
  // surface this is skipped entirely: WebMenu already runs its own
  // geolocation fix, so this would only duplicate the permission prompt.
  useEffect(() => {
    if (previewMode || isWebSurface) return;
    if (tableId) return; // Skip for dine-in orders
    if (customerLocation) return; // Already have location from URL
    
    // Auto-detect location
    if (navigator.geolocation) {
      setGettingLocation(true);
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const newLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          setCustomerLocation(newLocation);
          
          // Update URL with location
          const params = new URLSearchParams(searchParams);
          params.set('lat', newLocation.lat.toString());
          params.set('lng', newLocation.lng.toString());
          setSearchParams(params);
          
          // Auto-fetch address for this location
          const address = await reverseGeocode(newLocation.lat, newLocation.lng);
          if (address) {
            setOrderForm(prev => ({
              ...prev,
              delivery_location: newLocation,
              customer_address: address
            }));
          } else {
            setOrderForm(prev => ({ ...prev, delivery_location: newLocation }));
          }
          
          setGettingLocation(false);
        },
        (error) => {
          console.log('Auto-location detection failed:', error.message);
          setGettingLocation(false);
        },
        { timeout: 10000, enableHighAccuracy: false }
      );
    }
  }, [tableId, customerLocation, searchParams, setSearchParams]);

  // profile, isLoading, profileError provided by useVendorResolution above

  // Handle splash screen
  useEffect(() => {
    // Table QR links open straight into the menu — no splash animation.
    if (!profile?.design_config?.splash_enabled || tableId) {
      setShowSplash(false);
      setSplashReady(false);
      return;
    }
    
    // Mark splash as ready to show
    setSplashReady(true);
    
    const duration = (profile.design_config.splash_duration || 2) * 1000;
    // Enter the exit phase (still mounted) so the chosen animation plays.
    const timer = setTimeout(() => {
      setSplashLeaving(true);
    }, duration);
    
    return () => clearTimeout(timer);
  }, [profile?.design_config?.splash_enabled, profile?.design_config?.splash_duration]);

  // Check if orders are paused
  useEffect(() => {
    if (!profile?.orders_paused_until) {
      setOrdersPaused(false);
      setPauseTimeRemaining(0);
      return;
    }

    const checkPauseStatus = () => {
      const pauseUntil = new Date(profile.orders_paused_until);
      const now = new Date();
      
      if (pauseUntil > now) {
        setOrdersPaused(true);
        const remainingMs = pauseUntil - now;
        setPauseTimeRemaining(Math.ceil(remainingMs / 1000));
      } else {
        setOrdersPaused(false);
        setPauseTimeRemaining(0);
      }
    };

    checkPauseStatus();
    const interval = setInterval(checkPauseStatus, 1000);
    return () => clearInterval(interval);
  }, [profile?.orders_paused_until]);

  // NEW: Check if store is open based on operating hours
  useEffect(() => {
    if (!profile?.vendor_operating_hours) {
      setIsStoreOpen(true); // Assume open if no hours configured
      setNextOpenTime('');
      return;
    }

    const checkOperatingHours = () => {
      const now = new Date();
      // Evaluate open/closed in the VENDOR's timezone, not the customer's
      // browser clock — otherwise a cross-timezone customer is falsely shown
      // "Store is Closed" with checkout disabled. Mirrors WebMenu's approach.
      const tz = profile?.vendor_timezone || 'UTC';
      const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      let currentDay, currentTime;
      try {
        const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
        const p = Object.fromEntries(fmt.formatToParts(now).map(x => [x.type, x.value]));
        currentDay = (p.weekday || '').toLowerCase();
        let h = parseInt(p.hour, 10); if (h === 24) h = 0;
        currentTime = h * 60 + (parseInt(p.minute, 10) || 0);
      } catch {
        currentDay = dayNames[now.getDay()];
        currentTime = now.getHours() * 60 + now.getMinutes();
      }

      // A day may hold several blocks (e.g. 10:00-12:00, then 14:00-20:00).
      const todayWindows = dayWindows(profile.vendor_operating_hours[currentDay]);

      if (!todayWindows.length) {
        // Store is closed today - find next opening
        findNextOpening();
        setIsStoreOpen(false);
        return;
      }

      // Open when the current time falls inside any of today's blocks
      // (a block ending before it starts crosses midnight, e.g. 22:00 – 02:00).
      const isOpenTonight = todayWindows.some((win) => windowContains(win, currentTime));

      if (isOpenTonight) {
        setIsStoreOpen(true);
        setNextOpenTime('');
      } else {
        setIsStoreOpen(false);
        findNextOpening();
      }
    };

    const findNextOpening = () => {
      const now = new Date();
      const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const tz = profile?.vendor_timezone || 'UTC';
      let currentDayIndex;
      try {
        const wd = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(now).toLowerCase();
        currentDayIndex = days.indexOf(wd);
        if (currentDayIndex < 0) currentDayIndex = now.getDay();
      } catch {
        currentDayIndex = now.getDay();
      }
      
      // Format time for display (e.g., "14:00" -> "2:00 PM")
      const formatTime = (timeStr) => {
          const [h, m] = timeStr.split(':').map(Number);
          const ampm = h >= 12 ? 'PM' : 'AM';
          const hour = h % 12 === 0 ? 12 : h % 12;
          return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
      };

      // Check the next 7 days
      for (let i = 0; i < 7; i++) {
        const checkDayIndex = (currentDayIndex + i) % 7;
        const checkDayName = days[checkDayIndex];
        const dayWindowsList = dayWindows(profile.vendor_operating_hours[checkDayName]);

        if (dayWindowsList.length) {
          const dayLabel = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : days[checkDayIndex].charAt(0).toUpperCase() + days[checkDayIndex].slice(1);
          setNextOpenTime(`${dayLabel} at ${formatTime(dayWindowsList[0].open)}`);
          return;
        }
      }
      
      setNextOpenTime('Opening hours not set');
    };

    checkOperatingHours();
    
    // Check every minute
    const interval = setInterval(checkOperatingHours, 60000);
    return () => clearInterval(interval);
  }, [profile]);

  // Multi-zone delivery: fetch the vendor's active named zones. When any exist
  // they replace the legacy single radius/polygon for both the zone check and
  // the delivery-fee preview (mirrors the server-side pricing engine).
  // Shared react-query hook — dedupes with WebMenu's identical fetch when
  // CustomerMenu is mounted inside it (phone-width web visitors).
  const { data: fetchedZones } = useActiveDeliveryZones(vendorId, !!vendorId);
  useEffect(() => {
    setDeliveryZones(fetchedZones || []);
  }, [fetchedZones]);

  // Live delivery-area check for the address in the form: the coordinates the
  // customer already has, or the typed address forward-geocoded. Out of area,
  // delivery is off and pickup/scheduled orders become prepaid only. Declared
  // at the top level, before every early return, so the hook order is stable.
  const deliveryArea = useDeliveryAreaCheck({
    profile,
    zones: deliveryZones,
    address: orderForm.customer_address,
    location: orderForm.delivery_location,
  });
  // isWithinDeliveryZone now reflects the CHOSEN location (pin / saved address),
  // and is true whenever nothing has been chosen — so a silent GPS fix can no
  // longer block, and a pin inside the zone clears the warning.
  const outsideDeliveryArea = deliveryArea.outsideArea || !isWithinDeliveryZone;
  const deliveryBlocked = outsideDeliveryArea;
  // Delivery disappears from every order-type control for this address.
  const offeredOrderTypes = (profile?.vendor_order_types || [])
    .filter((t) => t !== 'delivery' || !deliveryBlocked);

  // Zone helpers shared by the zone check and fee preview. Radius zones without
  // an explicit center fall back to the store location.
  const activeDeliveryZones = deliveryZones.filter((z) => z && z.is_active !== false);
  const locationInZone = (zone, loc) => {
    if (!loc) return false;
    if (zone.zone_type === 'polygon') {
      return (zone.polygon?.length || 0) >= 3 && isPointInPolygon([loc.lat, loc.lng], zone.polygon);
    }
    const cLat = typeof zone.center_lat === 'number' ? zone.center_lat : profile?.vendor_location?.lat;
    const cLng = typeof zone.center_lng === 'number' ? zone.center_lng : profile?.vendor_location?.lng;
    return calculateDistance(cLat, cLng, loc.lat, loc.lng) <= (zone.radius_km || 5);
  };

  // Calculate distance and zone validation when profile and customer location are available
  useEffect(() => {
    // Distance readout can use any known point (pin first, else GPS).
    const anyLoc = orderForm.delivery_location || customerLocation;
    if (profile?.vendor_location && anyLoc) {
      setDistanceFromRestaurant(calculateDistance(
        profile.vendor_location.lat, profile.vendor_location.lng, anyLoc.lat, anyLoc.lng,
      ));
    }

    const oT = profile?.vendor_order_types || ['pickup', 'delivery'];
    if (oT.length === 1) setOrderForm(p => ({ ...p, delivery_type: oT[0] }));

    // The zone decision follows ONLY a location the customer actually chose —
    // the map pin or a saved address. The silent auto-GPS fix taken on load can
    // sit outside the zone and must never block delivery before they pick, so
    // with no chosen location we treat it as within (never blocked here); the
    // server still re-checks on submit.
    const chosen = orderForm.delivery_location;
    if (!oT.includes('delivery') || !chosen || !profile?.vendor_location) {
      setIsWithinDeliveryZone(true);
      return;
    }

    let withinZone;
    if (activeDeliveryZones.length > 0) {
      withinZone = activeDeliveryZones.some((z) => locationInZone(z, chosen));
    } else if (profile.vendor_delivery_zone_type === 'polygon' && profile.vendor_delivery_zone_polygon?.length >= 3) {
      withinZone = isPointInPolygon([chosen.lat, chosen.lng], profile.vendor_delivery_zone_polygon);
    } else {
      const deliveryRadius = profile.vendor_delivery_radius || 5;
      withinZone = calculateDistance(
        profile.vendor_location.lat, profile.vendor_location.lng, chosen.lat, chosen.lng,
      ) <= deliveryRadius;
    }

    setIsWithinDeliveryZone(withinZone);
    if (!withinZone && orderForm.delivery_type === 'delivery' && oT.includes('pickup')) {
      setOrderForm(p => ({ ...p, delivery_type: 'pickup' }));
    }
  }, [profile, customerLocation, orderForm.delivery_location, orderForm.delivery_type, deliveryZones]);

  // Out of the delivery area, a delivery selection cannot stand: fall back to
  // pickup and move the shared order-type store with it, so the pill, the
  // inline selectors and the cart never disagree.
  useEffect(() => {
    if (!outsideDeliveryArea) return;
    if (orderForm.delivery_type === 'delivery' && (profile?.vendor_order_types || []).includes('pickup')) {
      setOrderForm((p) => ({ ...p, delivery_type: 'pickup' }));
    }
    if (sharedOrderType.value === 'delivery') sharedOrderType.setType('pickup');
  }, [outsideDeliveryArea, orderForm.delivery_type]);

  // NEW: Effect to reverse geocode when customer location changes and address is empty
  useEffect(() => {
    const fetchAddressFromLocation = async () => {
      if (customerLocation && !orderForm.customer_address && orderForm.delivery_type === 'delivery' && !isWebSurface) {
        // Web surface: no third-party reverse geocoding — the customer types
        // their delivery address manually.
        const address = await reverseGeocode(customerLocation.lat, customerLocation.lng);
        if (address) {
          setOrderForm(prev => ({
            ...prev,
            customer_address: address,
            delivery_location: customerLocation
          }));
        }
      }
    };
    
    if (customerLocation && orderForm.delivery_type === 'delivery') {
      fetchAddressFromLocation();
    }
  }, [customerLocation, orderForm.customer_address, orderForm.delivery_type]);

  // NEW: Get current location
  const handleGetLocation = () => {
    if (navigator.geolocation) {
      setGettingLocation(true);
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const newLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          setCustomerLocation(newLocation);

          // Update URL with location (app surface only — a web visitor sharing
          // the menu link must not be sharing their coordinates, and the URL
          // is the web surface's canonical addressable location)
          if (!isWebSurface) {
            const params = new URLSearchParams(searchParams);
            params.set('lat', newLocation.lat.toString());
            params.set('lng', newLocation.lng.toString());
            setSearchParams(params);
          }

          // Auto-fetch address for this location (app surface only — no
          // third-party reverse geocoding from the public web menu)
          const address = isWebSurface ? null : await reverseGeocode(newLocation.lat, newLocation.lng);
          if (address) {
            setOrderForm(prev => ({
              ...prev,
              delivery_location: newLocation,
              customer_address: address
            }));
          } else {
            setOrderForm(prev => ({ ...prev, delivery_location: newLocation, customer_address: '' }));
          }
          
          setGettingLocation(false);
        },
        (error) => {
          console.error('Geolocation error:', error);
          toast.error('Could not get your location. Please enable location access.');
          setGettingLocation(false);
        }
      );
    } else {
      toast.error('Geolocation is not supported by your browser');
    }
  };

  // Build the choices-only payload for the secure createOrder backend function.
  // The server recomputes all totals from stored menu prices — the client never
  // sends money. `paid`/`reference` are set only after a verified online payment.
  const buildOrderPayload = (orderData, { paid = false, reference = '' } = {}) => ({
    vendor_id: vendorId,
    customer_user_id: currentUser?.id || null,
    source: tableId ? 'qr_table' : 'web_menu',
    table_id: tableId || null,
    table_number: profile?.tables?.find(t => t.id === tableId)?.table_number || null,
    customer_name: orderData.customer_name,
    customer_phone: orderData.customer_phone,
    customer_address: orderData.customer_address || '',
    delivery_location: orderData.delivery_location || null,
    is_scheduled: orderData.is_scheduled || false,
    scheduled_for: orderData.scheduled_for || null,
    pickup_time: orderData.pickup_time || null,
    items: (cart ?? []).map(item => ({
      menu_item_id: item.item_id,
      name: item.name,
      quantity: item.quantity,
      variation: item.variation?.name || '',
      addons: (item.addons || []).map(a => a.name),
      customizations: (item.customizations || []).map(c => ({
        group: c.group,
        option: c.name,
        price_adjustment: c.price_adjustment || 0
      }))
    })),
    coupon_code: appliedCoupon?.code || '',
    loyalty_discount_amount: orderData.loyalty_discount_amount || 0,
    loyalty_reward_id: orderData.loyalty_reward_id || null,
    // The hold placed at Apply. createOrder claims it and deducts the points
    // only when the order is actually placed (reserve → commit → release).
    loyalty_reservation_id: orderData.loyalty_reservation_id || null,
    // Tip CHOICE only (percent or custom dollars) — the server recomputes the
    // amount from the vendor's settings; the client never sends a trusted tip.
    tip_type: orderData.tip_type || 'none',
    tip_percent: orderData.tip_percent ?? null,
    tip_fixed: orderData.tip_fixed === '' ? null : (orderData.tip_fixed ?? null),
    order_type: orderData.delivery_type,
    payment_method: orderData.payment_method,
    payment_status: paid ? 'paid' : 'pending',
    payment_reference: reference || '',
    notes: orderData.notes || ''
  });

  const invokeCreateOrder = async (orderData, opts) => {
    const payload = buildOrderPayload(orderData, opts);
    if (tableId && !payload.order_token) {
      try {
        const tokenRes = await base44.functions.invoke('generateOrderToken', { vendor_id: vendorId, order_type: 'table' });
        payload.order_token = tokenRes.data?.full_token || '';
      } catch (e) { /* non-critical */ }
    }
    const res = await base44.functions.invoke('createOrder', payload);
    const order = res.data?.order;
    if (!order) throw new Error(orderErrorMessage(res));
    return order;
  };

  // Save customer phone to their profile if logged in (best-effort, non-blocking).
  const persistCustomerPhone = async (orderData) => {
    if (previewMode) return;
    // Remember the contact on THIS device (guest or signed-in) so it prefills
    // next time — the reliable half of the "don't make me re-type it" fix.
    saveLocalContact(vendorId, orderData);
    if (currentUser && orderData.customer_phone) {
      try {
        await base44.auth.updateMe({
          customer_phone: orderData.customer_phone,
          customer_whatsapp: orderData.customer_phone
        });
      } catch (e) { /* don't block the order */ }
    }
  };

  // Shared success handler — WhatsApp deeplink + confirmation toast + cart clear.
  // Called both for cash orders (after createOrder) and online-paid orders
  // (after the Square charge confirms).
  const completeOrder = (order) => {
    setCart([]);
    setShowCheckout(false);
    setAppliedCoupon(null);
    setCouponCode('');

    // Manual transfer: no gateway can confirm this money. Show the transfer
    // screen (vendor's details, exact amount, copyable order number) instead of
    // the WhatsApp hand-off; the restaurant verifies it in Pending Payments.
    if (isManualTransferMethod(order?.payment_method)) {
      discardWhatsAppTab(waTabRef.current);
      waTabRef.current = null;
      setManualPayOrder(order);
      return;
    }

    // PayFast: the order exists and the customer is handed straight to PayFast's
    // hosted page (card / wallet / Raast). Nothing here marks it paid — only
    // PayFast's verified server callback does.
    if (String(order?.payment_method || '').toLowerCase() === 'payfast') {
      discardWhatsAppTab(waTabRef.current);
      waTabRef.current = null;
      startPayfastCheckout(order.id, order.customer_phone).catch((e) => {
        toast.error(invokeErrorMessage(e, 'Could not open the PayFast payment page. Please try again.'));
      });
      return;
    }

    const currency = profile?.vendor_currency || 'PKR';
    let message = `*New Order Received!*\n\n`;
    message += `📋 *Order #${order.order_number}*\n`;

    if (order.is_scheduled && order.scheduled_for) {
      const scheduledDate = new Date(order.scheduled_for);
      message += `⏰ *SCHEDULED ORDER*\n`;
      message += `🕐 *For*: ${scheduledDate.toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true
      })}\n\n`;
    }

    message += `👤 *Customer*: ${order.customer_name}\n`;
    message += `📞 *Phone*: ${order.customer_phone}\n\n`;

    // The customer's GPS position — stored on the order (delivery) or the
    // live-detected position (pickup) — always reaches the vendor's WhatsApp.
    const loc = order.delivery_location || customerLocation;
    if (orderFulfilment(order) === 'dine_in') {
      message += `📍 *Type*: Dine-in\n`;
      message += `🍽️ *Table*: ${order.table_number}\n\n`;
    } else if (orderFulfilment(order) === 'pickup') {
      message += `📍 *Type*: Pickup\n${order.pickup_time ? `🛍️ *Pickup Time*: ${order.pickup_time === 'asap' ? 'ASAP' : new Date(order.pickup_time).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}\n` : ''}\n`;
      if (loc) {
        message += `🗺️ *Customer Location*: https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}\n`;
      }
    } else {
      message += `📍 *Type*: Delivery\n`;
      message += `🏠 *Address*: ${order.customer_address}\n`;
      if (loc) {
        message += `🗺️ *Location*: https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}\n`;
      }
      message += `\n`;
    }

    message += `*Items:*\n`;
    (order?.items ?? []).forEach(item => {
      message += `• ${item?.quantity}x ${item?.name}`;
      if (item?.variation) message += ` (${item.variation})`;
      if (item?.addons && item.addons.length > 0) {
        const addonNames = item.addons.join(', ');
        if (addonNames) message += ` [Addons: ${addonNames}]`;
      }
      if (item?.customizations && item.customizations.length > 0) {
        const customizationDetails = item.customizations.map(c => `${c?.group}: ${c?.option}`).join(', ');
        if (customizationDetails) message += ` [Custom: ${customizationDetails}]`;
      }
      message += `\n  Price: ${currency} ${(item?.subtotal ?? 0).toFixed(2)}\n`;
    });

    message += `\n━━━━━━━━━━━━━━━━━━━━\n`;
    message += `*Order Summary:*\n`;
    message += `Subtotal: ${currency} ${order.subtotal.toFixed(2)}\n`;

    if (order.tax_amount > 0) message += `Tax: ${currency} ${order.tax_amount.toFixed(2)}\n`;
    if (order.delivery_fee > 0) message += `Delivery Charges: ${currency} ${order.delivery_fee.toFixed(2)}\n`;
    if (order.packaging_fee > 0) message += `Packaging Fee: ${currency} ${order.packaging_fee.toFixed(2)}\n`;
    if (order.other_fees > 0) message += `Other Fees: ${currency} ${order.other_fees.toFixed(2)}\n`;
    if (order.discount_amount > 0) message += `Discount (${order.coupon_code}): -${currency} ${order.discount_amount.toFixed(2)}\n`;

    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `*TOTAL: ${currency} ${order.total_amount?.toFixed(2)}*\n\n`;

    message += `💳 *Payment Method*: ${order.payment_method}\n`;
    if (order.notes) message += `📝 *Instructions*: ${order.notes}\n\n`;
    message += `✅ Please confirm this order!`;

    goToWhatsApp(waTabRef.current, buildWaUrl(profile?.vendor_whatsapp, message));
    waTabRef.current = null;

    toast.success(`Order placed successfully!\n\nOrder #${order.order_number}\n\nYou'll be redirected to WhatsApp to send your order details to the restaurant.`);
  };

  // A gift card is a TENDER, not a discount: the order is created first (the
  // server needs a real order id to attribute the redemption to), then the card
  // is charged against it and the order's collected amount is stamped
  // server-side. A failed redemption never passes silently — the vendor would
  // otherwise be short the money.
  const redeemAppliedGiftCard = async (order, orderData) => {
    const code = orderData?.gift_card_code;
    const amount = Number(orderData?.gift_card_amount) || 0;
    if (!code || amount <= 0 || !order?.id) return;
    try {
      const res = await base44.functions.invoke('redeemGiftCard', {
        code,
        amount,
        order_id: order.id,
        order_number: order.order_number,
        customer_name: orderData.customer_name,
        notes: `Online order ${order.order_number}`,
        pin: orderData.gift_card_pin || undefined,
      });
      if (res?.data?.error) throw new Error(res.data.error);
    } catch (e) {
      toast.error(
        `Order #${order.order_number} was placed, but the gift card could not be applied: ` +
        `${e?.response?.data?.error || e?.message || 'card not charged'}. ` +
        `The card was not charged — please pay the balance directly with the restaurant.`
      );
    }
  };

  // The blank tab claimed by the tap, waiting for the order to be saved.
  const waTabRef = useRef(null);

  const realPlaceOrderMutation = useMutation({
    mutationFn: async (orderData) => {
      await persistCustomerPhone(orderData);
      const order = await invokeCreateOrder(orderData, {});
      await redeemAppliedGiftCard(order, orderData);
      return order;
    },
    onSuccess: (order) => completeOrder(order),
    onError: (error) => {
      console.error('❌ Order failed:', error);
      // The tap claimed a blank tab for WhatsApp — release it on failure.
      discardWhatsAppTab(waTabRef.current);
      waTabRef.current = null;
      toast.error(invokeErrorMessage(error));
    }
  });
  // In Design Studio preview, never place an order or open WhatsApp — the stub
  // toasts instead. Rendering is unchanged.
  const placeOrderMutation = previewMode
    ? { mutate: () => toast.info('Preview mode — ordering is disabled.'), isPending: false, mutateAsync: async () => {} }
    : realPlaceOrderMutation;

  // For online card (Square): create the pending order first so the payment can be
  // charged against its server-computed total, then confirm/capture marks it paid.
  const handleCreatePendingOrder = async (orderData) => {
    if (previewMode) { toast.info('Preview mode — ordering is disabled.'); throw new Error('preview'); }
    await persistCustomerPhone(orderData);
    return await invokeCreateOrder(orderData, {});
  };

  const handleOrderComplete = (order) => completeOrder(order);

  // The failed-payment panel's "Cancel this order" resolved the order
  // server-side: clear the cart and close the checkout like a completion.
  const handleOrderCancelled = () => {
    discardWhatsAppTab(waTabRef.current);
    waTabRef.current = null;
    setCart([]);
    setShowCheckout(false);
    setAppliedCoupon(null);
    setCouponCode('');
    toast.info('Your order was cancelled.');
  };

  const handlePlaceOrder = (orderData) => {
    // Deep link / stale session: never submit an order for an unclaimed listing.
    if (isUnclaimed) { toast.info(UNCLAIMED_ORDERING_MESSAGE); return; }
    // Offline: refuse here too, so no order is submitted without a connection.
    if (isOffline) { toast.error("You're offline — reconnect to place your order."); return; }
    // Claim the WhatsApp tab synchronously inside the tap — iOS blocks a window
    // opened after the order-save await. Success aims it, failure closes it.
    waTabRef.current = claimWhatsAppTab();
    placeOrderMutation.mutate(orderData);
  };

  // ── Cart + display-total helpers ─────────────────────────────────────────
  // Display-only: the authoritative totals are recomputed server-side by
  // createOrder. These mirror the stored-menu-price math so the checkout summary
  // the customer sees matches what they'll be charged.
  const addToCart = (item, variation = null, selections = [], quantity = 1) => {
    if (isUnclaimed) { toast.info(UNCLAIMED_ORDERING_MESSAGE); return; }
    const varPrice = variation?.price ?? variation?.price_adjustment ?? 0;
    let base = item.base_price;
    if (item.has_discount && item.discount_value > 0) {
      base = item.discount_type === 'percentage'
        ? base - (base * item.discount_value / 100)
        : base - item.discount_value;
      base = Math.max(0, base);
    }
    const customizations = selections.filter(s => s?.group).map(s => ({ group: s.group, name: s.name, price_adjustment: s.price_adjustment || 0 }));
    const addons = selections.filter(s => !s?.group).map(s => ({ name: s.name, price: s.price || 0 }));
    const customPrice = customizations.reduce((sum, c) => sum + (c.price_adjustment || 0), 0);
    const addonPrice = addons.reduce((sum, a) => sum + (a.price || 0), 0);
    const unit = base + varPrice + customPrice + addonPrice;
    const cartItemId = `${item.id}-${variation?.name || 'base'}-${selections.map(s => s.name).sort().join(',')}`;

    setCart(prev => {
      const existing = prev.find(c => c.id === cartItemId);
      if (existing) {
        return prev.map(c => c.id === cartItemId
          ? { ...c, quantity: c.quantity + quantity, total: unit * (c.quantity + quantity) }
          : c);
      }
      return [...prev, {
        id: cartItemId,
        item_id: item.id,
        name: item.name,
        base_price: item.base_price,
        image_url: item.image_url || null,
        variation: variation ? { name: variation.name, price: varPrice } : null,
        addons,
        customizations,
        quantity,
        total: unit * quantity
      }];
    });
    toast.success(`${item.name} added to cart`);
  };

  const updateQuantity = (itemId, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      const newQty = Math.max(0, item.quantity + delta);
      if (newQty === 0) return null;
      const unit = item.quantity > 0 ? item.total / item.quantity : 0;
      return { ...item, quantity: newQty, total: unit * newQty };
    }).filter(Boolean));
  };

  const removeFromCart = (itemId) => {
    setCart(prev => prev.filter(item => item.id !== itemId));
  };

  const calculateSubtotal = () => (cart || []).reduce((sum, item) => sum + (item.total || 0), 0);

  const calculateDiscount = () => {
    if (!appliedCoupon) return 0;
    const subtotal = calculateSubtotal();
    let discount = appliedCoupon.discount_type === 'percentage'
      ? (subtotal * (appliedCoupon.discount_value || 0)) / 100
      : (appliedCoupon.discount_value || 0);
    if (appliedCoupon.maximum_discount) discount = Math.min(discount, appliedCoupon.maximum_discount);
    return Math.min(discount, Math.max(0, subtotal));
  };

  const calculateDeliveryFee = () => {
    if (orderForm.delivery_type !== 'delivery') return 0;
    const subtotal = calculateSubtotal();
    // Multi-zone: cheapest matching zone fee wins (mirrors the server engine).
    if (activeDeliveryZones.length > 0 && customerLocation) {
      const matched = activeDeliveryZones.filter((z) => locationInZone(z, customerLocation));
      if (matched.length > 0) {
        const zoneFee = (z) => {
          let fee = (z.base_fee || 0) + (z.per_km_rate || 0) * (distanceFromRestaurant || 0);
          if (typeof z.min_fee === 'number') fee = Math.max(fee, z.min_fee);
          if (typeof z.max_fee === 'number') fee = Math.min(fee, z.max_fee);
          if (typeof z.free_delivery_over === 'number' && subtotal >= z.free_delivery_over) fee = 0;
          return Math.max(0, fee);
        };
        return Math.min(...matched.map(zoneFee));
      }
    }
    const cfg = profile?.vendor_delivery_config || {};
    if (cfg.type === 'none') return 0;
    if (cfg.type === 'fixed') return cfg.fixed_amount || 0;
    if (cfg.type === 'free_on_minimum') return subtotal >= (cfg.minimum_order || 0) ? 0 : (cfg.fixed_amount || 0);
    if (cfg.type === 'distance') return (cfg.per_km_rate || 0) * (distanceFromRestaurant || 0);
    if (cfg.type === 'dynamic') {
      const dyn = cfg.dynamic_config || {};
      let fee = (dyn.base_fee || 0) + (dyn.per_km_rate || 0) * (distanceFromRestaurant || 0);
      if (typeof dyn.min_fee === 'number') fee = Math.max(fee, dyn.min_fee);
      if (typeof dyn.max_fee === 'number') fee = Math.min(fee, dyn.max_fee);
      if (typeof dyn.free_delivery_over === 'number' && subtotal >= dyn.free_delivery_over) fee = 0;
      return fee;
    }
    return 0;
  };

  const calculateOtherFees = () =>
    (profile?.vendor_packaging_fee || 0) +
    (profile?.vendor_other_fees || []).reduce((sum, f) => sum + (f.amount || 0), 0);

  // Shared tax module (mirrors base44/shared/taxCalc.ts): discounted base, so
  // the client and the server engine produce the SAME tax for every order.
  // Sales tax follows the store's tax authority for the chosen payment method
  // (PRA: 8% digital, 16% cash/COD) — the same resolver the server charges with.
  const calculateTax = () =>
    taxAmountFor(calculateSubtotal(), calculateDiscount(), vendorTaxFor(profile, orderForm.payment_method).rate);

  const calculateTotal = () =>
    Math.max(0, calculateSubtotal() - calculateDiscount() + calculateDeliveryFee() + calculateTax() + calculateOtherFees());

  // Coupon validation is server-side (validateCoupon) so the Coupon entity can
  // stay vendor+admin restricted. The returned public-safe fields drive the
  // discount preview; the order total is re-validated in computeOrderTotals.
  const applyCoupon = async () => {
    if (previewMode) { toast.info('Preview mode — coupons are disabled.'); return; }
    if (!couponCode.trim()) {
      setAppliedCoupon(null);
      toast.error('Enter a coupon code');
      return;
    }
    try {
      const res = await base44.functions.invoke('validateCoupon', { vendor_id: vendorId, code: couponCode.trim() });
      // invoke() wraps the reply — the coupon payload lives in res.data.
      const data = res?.data;
      if (!data?.valid) {
        setAppliedCoupon(null);
        toast.error(data?.error || 'Invalid coupon code');
        return;
      }
      setAppliedCoupon(data.coupon);
      toast.success(`Coupon ${data.coupon.code} applied!`);
    } catch {
      setAppliedCoupon(null);
      toast.error('Could not validate coupon. Please try again.');
    }
  };

  // Returns { ok, error? } so CustomerCheckoutDialog toasts the specific reason
  // once. (Previously returned a boolean, but the dialog checks `v.ok` — and
  // `true.ok` is undefined — so it ALWAYS blocked with `toast.error(undefined)`,
  // i.e. a bare red-X toast, and never called placeOrder. This shape matches the
  // dialog's existing `if (!v.ok) { toast.error(v.error); return; }` contract.)
  // Delegates to the pure, tested validateCustomerOrder so the {ok, error}
  // contract is enforced in one place and cannot drift back to a boolean.
  const validateOrder = () => validateCustomerOrder({ cart, orderForm });

  const filteredItems = useMemo(() => {
    return menuItems.filter(item => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || item.category_id === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [menuItems, searchQuery, selectedCategory]);

  const featuredItems = useMemo(() => menuItems.filter(item => item.is_featured), [menuItems]);
  // One definition of "on offer" for every surface (see @/lib/specialOffers):
  // this list feeds the classic mobile offers section AND the Design 1 deals
  // band, and the web strip filters through the same helper.
  const specialOfferItems = useMemo(() => selectSpecialOffers(menuItems), [menuItems]);


  if (!vendorId && !isLoading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md mx-auto text-center">
          <CardHeader>
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <CardTitle>Invalid Menu Link</CardTitle>
            <CardDescription>This menu link is invalid or incomplete. Please contact the restaurant for the correct link.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return <MenuSkeleton columns={2} />;
  }

  if (profileError || !profile) {
    const isSetupIncomplete = profileError?.message === 'Vendor not found';

    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-lg mx-auto">
          <CardHeader className="text-center">
            <AlertCircle className="w-20 h-20 text-orange-500 mx-auto mb-4" />
            <CardTitle className="text-2xl">
              {isSetupIncomplete ? 'Store Setup Incomplete' : 'Menu Not Available'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {isSetupIncomplete ? (
              <>
                <div className="bg-yellow-50 border-2 border-yellow-300 rounded-lg p-6">
                  <p className="text-yellow-900 font-semibold text-lg mb-3">
                    🏪 This restaurant is still setting up their online menu
                  </p>
                  <p className="text-yellow-800 text-sm">
                    The restaurant owner needs to complete their store configuration before the menu can be accessed.
                  </p>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                  <p className="font-bold text-blue-900 mb-3 text-lg">📋 For Restaurant Owner:</p>
                  <ol className="text-blue-800 space-y-3 ml-5 list-decimal">
                    <li className="text-sm">
                      <strong>Log in to your OrderFlow dashboard</strong>
                      <p className="text-xs text-blue-700 mt-1">Visit your admin panel and sign in</p>
                    </li>
                    <li className="text-sm">
                      <strong>Go to "Store Settings"</strong>
                      <p className="text-xs text-blue-700 mt-1">Find it in your dashboard menu</p>
                    </li>
                    <li className="text-sm">
                      <strong>Complete ALL required information:</strong>
                      <ul className="ml-4 mt-1 space-y-1">
                        <li className="text-xs">• Store name & description</li>
                        <li className="text-xs">• WhatsApp & contact details</li>
                        <li className="text-xs">• Location on map</li>
                        <li className="text-xs">• Operating hours</li>
                        <li className="text-xs">• Delivery settings</li>
                      </ul>
                    </li>
                    <li className="text-sm">
                      <strong>Click "Save All Settings"</strong>
                      <p className="text-xs text-blue-700 mt-1">This creates your public menu profile</p>
                    </li>
                    <li className="text-sm">
                      <strong>Add menu items</strong>
                      <p className="text-xs text-blue-700 mt-1">Go to Menu Management and add your products</p>
                    </li>
                    <li className="text-sm">
                      <strong>Test your menu</strong>
                      <p className="text-xs text-blue-700 mt-1">Try accessing this link again</p>
                    </li>
                  </ol>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-xs text-green-800">
                    <strong>💡 Pro Tip:</strong> After saving store settings, also configure your PWA Settings if you want customers to install your menu as a mobile app!
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <p className="text-sm text-red-800">
                    We couldn't load this restaurant's menu. Please contact them directly or try again later.
                  </p>
                </div>

                <Button
                  onClick={() => window.location.reload()}
                  className="w-full"
                >
                  Retry
                </Button>
              </>
            )}

            <details className="bg-gray-100 rounded-lg p-3">
              <summary className="text-xs font-medium cursor-pointer text-gray-700 mb-2">
                🔍 Technical Information
              </summary>
              <div className="bg-white rounded p-2 text-xs font-mono space-y-1">
                <p><strong>Vendor ID:</strong> {vendorId}</p>
                <p><strong>Error:</strong> {profileError?.message || 'Unknown error'}</p>
                <p><strong>Status:</strong> PublicVendorProfile {isSetupIncomplete ? 'not created' : 'not found'}</p>
              </div>
            </details>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!menuItems || menuItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6">
        <AlertCircle className="w-16 h-16 text-orange-500 mb-4" />
        <h1 className="text-xl font-bold mb-2">No Menu Available</h1>
        <p className="text-gray-600 text-center mb-4">This restaurant hasn't added any menu items yet</p>
        <Button onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }

  const design = resolveLayoutConfig(profile.design_config || {});
  // Surface resolution for the app/mobile menu: mobile override → shared
  // layout_variant → 'classic' (resolveLayoutVariant in lib/layoutResolver).
  const mobileLayoutVariant = resolveLayoutVariant(design, 'mobile');
  const currency = profile.vendor_currency || 'PKR';
  // Token config + variant-style flags. Defaults reproduce today's menu, so the
  // default render is pixel-identical by construction (variant branches are
  // opt-in; the default branch is today's code path). Not a hook — computed
  // inline because `design` is only available after the early returns above.
  const { style: menuStyle } = mapCustomerMenuConfig(design);
  // Token theme for the web menu (foundation). Defaults reproduce today's
  // classic menu exactly; layout tokens branch opt-in variants (default = today).
  const theme = mapDesignToTheme(design);
  // Mobile surface: "Mobile Cards per Row" (menu_columns) owns the grid here.
  // The bridge prefers web_columns (correct for WebMenu), so re-resolve it for
  // this surface; vendors who never set a mobile value keep today's behaviour.
  theme.grid_columns = String(design.menu_columns || design.web_columns || '2');
  const heroStyle = theme.hero_style;
  const logoStyle = theme.logo_style;
  const catStyle = theme.category_style;
  const sectionHeader = theme.section_header;
  const itemCardStyle = theme.item_card_style;
  const cartStyle = theme.cart_style;
  const badgeStyle = theme.badge_style;
  // Layout variants can force a vertical (image-top) single-column card that the
  // classic menu_columns>1 check alone can't express (e.g. "large photo").
  const itemVertical = Number(theme.grid_columns) > 1 || design.layout_item_card_style === 'large_photo' || itemCardStyle === 'image_top' || itemCardStyle === 'large_photo';

  // Splash screen — held mounted through the exit animation so the chosen
  // splash_animation (fade / slide-up / zoom) actually plays, then unmounts.
  if ((showSplash || splashLeaving) && splashReady && design.splash_enabled) {
    return (
      <CustomerMenuSplash
        design={design}
        profile={profile}
        exiting={splashLeaving}
        onExitDone={() => { setShowSplash(false); setSplashLeaving(false); }}
      />
    );
  }

  // ── Linked branches (app surface) ────────────────────────────────
  // The same "choose a location" page the web menu shows: separate stores
  // linked by branch_links only — no shared menu, cart, orders or loyalty.
  // Table QR links skip it (a guest at the table is already here), and a
  // sibling store opens with ?b=1 so its own picker doesn't show back.
  const branchBypass = searchParams.get(BRANCH_BYPASS_PARAM) === '1';
  const branchLinks = branchLinksOf(design);
  const branchPicker = !previewMode && !tableId && branchPickerActive(design);
  const branchPicked = branchPickedOverride !== null
    ? branchPickedOverride
    : (branchBypass || isBranchPicked(vendorId));

  if (branchPicker && !branchPicked) {
    return (
      <BranchSelector
        profile={profile}
        design={design}
        links={branchLinks}
        menuPath="/AppMenu"
        onPickThis={() => {
          markBranchPicked(vendorId);
          setBranchPickedOverride(true);
        }}
      />
    );
  }

  const branchSwitch = branchPicker ? (
    <BranchSwitchButton
      design={design}
      onClick={() => {
        clearBranchPicked(vendorId);
        setBranchPickedOverride(false);
      }}
    />
  ) : null;

  const activeBanners = (profile?.vendor_banners || []).filter(b => b.is_active);

  // Always-visible order-type pill, rendered by every menu layout below. It
  // reads the same shared selection as the inline selectors and the cart, so it
  // never disagrees with them. Table-QR dine-in links keep their existing
  // surface (the order type is locked to dine-in), so it is not mounted there.
  // Every layout branch renders the SAME checkout dialog, so its props are
  // bound once here (after every value it reads has been declared).
  const checkoutProps = {
    cart, updateQuantity, removeFromCart, orderForm, setOrderForm, currentUser,
    profile, currency, vendorId, tableId, isWithinDeliveryZone, distanceFromRestaurant,
    customerLocation, handleGetLocation, gettingLocation, isStoreOpen, ordersPaused,
    pauseTimeRemaining, couponCode, setCouponCode, appliedCoupon, setAppliedCoupon,
    applyCoupon, calculateDiscount, calculateSubtotal, calculateDeliveryFee, calculateTax,
    calculateOtherFees, calculateTotal, validate: validateOrder,
    onPlaceOrder: handlePlaceOrder, isPlacingOrder: placeOrderMutation.isPending,
    onCreatePendingOrder: handleCreatePendingOrder, onOrderComplete: handleOrderComplete,
    onOrderCancelled: handleOrderCancelled, orderingDisabled: isUnclaimed,
    offline: isOffline,
    outsideDeliveryArea,
  };

  // The transfer screen, bound once and rendered by every layout branch
  // alongside the checkout dialog (it shows nothing while no order is set).
  const manualPayNode = (
    <ManualTransferPayDialog
      open={!!manualPayOrder}
      order={manualPayOrder}
      profile={profile}
      onClose={() => setManualPayOrder(null)}
    />
  );

  const orderTypeIndicator = !tableId && !isUnclaimed ? (
    <OrderTypeIndicator
      orderTypes={offeredOrderTypes}
      scheduleEnabled={profile?.scheduled_orders_enabled !== false}
      scheduledFor={orderForm.scheduled_for}
    />
  ) : null;

  // Premium "Foodgo" layout — bespoke app-style menu with a product detail page
  // Table QR links always open the streamlined table surface below — the
  // Foodgo / Drill-In app-style variants are full-menu-app experiences.
  if (mobileLayoutVariant === 'foodgo' && !tableId) {
    return (
      <WebMenuThemeProvider theme={theme}>
        <OfflineBanner />
        {isUnclaimed && <UnclaimedBanner />}
        {profile && !isWebSurface && <PWAManifestGenerator vendor={profile} pwaConfig={profile.pwa_config} previewMode={previewMode} />}
        {branchSwitch}
        {orderTypeIndicator}
        <FoodgoMenuLayout
          profile={profile}
          categories={categories}
          menuItems={menuItems}
          currency={currency}
          isStoreOpen={isStoreOpen}
          storeOpenNow={isStoreOpen}
          distance={distanceFromRestaurant}
          deliveryRadius={profile?.vendor_delivery_radius || 5}
          customerHasLocation={!!customerLocation}
          previewMode={previewMode}
          orderingDisabled={isUnclaimed}
          cart={cart}
          onAddToCart={(item, qty) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed. Please come back during our operating hours!'); return; }
            addToCart(item, null, [], qty);
          }}
          onOpenCheckout={() => openCheckout()}
          user={currentUser}
        />
        <CustomerCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          {...checkoutProps}
        />
        {manualPayNode}
        {/* Keeps the last menu item clear of the pinned order-type pill. */}
        {!tableId && <OrderTypeIndicatorSpacer />}
      </WebMenuThemeProvider>
    );
  }

  // Quick-serve "Drill-In" layout — three-screen flow (Home → Categories →
  // Items) with real history entries and deep-linkable categories. Cart,
  // checkout, pricing and order creation are exactly the classic ones.
  if (mobileLayoutVariant === 'drillin' && !tableId) {
    return (
      <WebMenuThemeProvider theme={theme}>
        <OfflineBanner />
        {isUnclaimed && <UnclaimedBanner />}
        {profile && !isWebSurface && <PWAManifestGenerator vendor={profile} pwaConfig={profile.pwa_config} previewMode={previewMode} />}
        {branchSwitch}
        {orderTypeIndicator}
        <DrillInMenuLayout
          profile={profile}
          categories={categories}
          menuItems={menuItems}
          design={design}
          currency={currency}
          isStoreOpen={isStoreOpen}
          nextOpenTime={nextOpenTime}
          tableId={tableId}
          vendorId={vendorId}
          vertical={itemVertical}
          orderTypes={offeredOrderTypes}
          activeOrderType={tableId ? orderForm.delivery_type : sharedOrderType.value}
          onOrderTypeChange={tableId
            ? (t) => setOrderForm((p) => ({ ...p, delivery_type: t }))
            : sharedOrderType.setType}
          scheduleEnabled={profile.scheduled_orders_enabled !== false}
          orderingDisabled={isUnclaimed}
          outsideDeliveryArea={deliveryBlocked}
          tabsStyle={menuStyle.order_type_tabs}
          popularItems={popularItemIds.map((id) => menuItems.find((i) => i.id === id)).filter(Boolean)}
          cart={cart}
          onOpenCheckout={() => openCheckout()}
          onOpenItem={(item) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
            setSelectedItem(item);
            setShowItemDialog(true);
          }}
          previewMode={previewMode}
          user={currentUser}
        />
        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={design}
            onAddToCart={(item, variation, selections) => {
              if (!isStoreOpen) {
                toast.error('⏰ Store is currently closed. Please come back during our operating hours!');
                return;
              }
              addToCart(item, variation, selections);
              setSelectedItem(null);
              setShowItemDialog(false);
            }}
            onClose={() => { setSelectedItem(null); setShowItemDialog(false); }}
            showDialog={showItemDialog}
            isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical}
          />
        )}
        <CustomerCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          {...checkoutProps}
        />
        {manualPayNode}
        {/* Keeps the last menu item clear of the pinned order-type pill. */}
        {!tableId && <OrderTypeIndicatorSpacer />}
      </WebMenuThemeProvider>
    );
  }

  // Classic template — the selected Classic design (mobile / customer-app
  // surface only). Opt-in via design_config.classic_design = 'design1' |
  // 'design2'; the default 'original' falls through to today's classic menu
  // below, unchanged. Web, Foodgo and Drill-In never reach this branch.
  // design1 / design2 render themselves; the eight below are bodies rendered
  // inside the shared ClassicDesignShell (app bar, header media, order types,
  // delivery map, banners, bottom nav), so they all start from the same chrome.
  const ClassicDesignMenu = mobileLayoutVariant === 'classic' && !tableId
    ? {
      design1: ClassicDesign1Menu,
      design2: ClassicDesign2Menu,
      spotlight: ClassicSpotlightMenu,
      compact: ClassicCompactMenu,
      gallery: ClassicGalleryMenu,
      rail: ClassicRailMenu,
      magazine: ClassicMagazineMenu,
      stories: ClassicStoriesMenu,
      menucard: ClassicMenuCardMenu,
      carousel: ClassicCarouselMenu,
    }[resolveClassicDesign(design)] || null
    : null;

  if (ClassicDesignMenu) {
    return (
      <WebMenuThemeProvider theme={theme}>
        <OfflineBanner />
        {isUnclaimed && <UnclaimedBanner />}
        {profile && !isWebSurface && <PWAManifestGenerator vendor={profile} pwaConfig={profile.pwa_config} previewMode={previewMode} />}
        {branchSwitch}
        {orderTypeIndicator}
        <ClassicDesignMenu
          profile={profile}
          categories={categories}
          menuItems={menuItems}
          design={design}
          currency={currency}
          isStoreOpen={isStoreOpen}
          featuredItems={featuredItems}
          offerItems={specialOfferItems}
          cart={cart}
          customerAddress={orderForm.customer_address}
          vendorId={vendorId}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          orderingDisabled={isUnclaimed}
          user={currentUser}
          onAddItem={(item) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed. Please come back during our operating hours!'); return; }
            addToCart(item, null, [], 1);
          }}
          onOpenItem={(item) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
            setSelectedItem(item);
            setShowItemDialog(true);
          }}
          onShowCheckout={() => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed. You cannot place orders at this time.'); return; }
            openCheckout();
          }}
        />
        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={design}
            onAddToCart={(item, variation, selections) => {
              if (!isStoreOpen) {
                toast.error('⏰ Store is currently closed. Please come back during our operating hours!');
                return;
              }
              addToCart(item, variation, selections);
              setSelectedItem(null);
              setShowItemDialog(false);
            }}
            onClose={() => { setSelectedItem(null); setShowItemDialog(false); }}
            showDialog={showItemDialog}
            isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical}
          />
        )}
        <CustomerCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          {...checkoutProps}
        />
        {manualPayNode}
        {/* Keeps the last menu item clear of the pinned order-type pill. */}
        {!tableId && <OrderTypeIndicatorSpacer />}
      </WebMenuThemeProvider>
    );
  }

  return (
    <>
      {/* Always inject PWA manifest so iOS "Add to Home Screen" opens the restaurant menu (app surface only) */}
      {profile && !isWebSurface && (
        <PWAManifestGenerator vendor={profile} pwaConfig={profile.pwa_config} previewMode={previewMode} />
      )}

      {/* The install banner owns the bottom of the screen while it is showing,
          so the pill steps aside rather than sitting on top of it. */}
      {!showInstallPrompt && orderTypeIndicator}

      {/* PWA Install Prompt Banner — hidden on iOS (see isIOSDevice), app surface only */}
      {showInstallPrompt && !isIOSDevice && !previewMode && !tableId && !isWebSurface && profile?.pwa_config?.pwa_enabled && (
        <div className="fixed bottom-0 left-0 right-0 z-[100] p-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-2xl animate-slide-up">
          <div className="max-w-lg mx-auto">
            <div className="flex items-start gap-4">
              {profile.pwa_config?.app_icon_url ? (
                <img 
                  src={profile.pwa_config.app_icon_url} 
                  alt="App Icon" 
                  className="w-14 h-14 rounded-xl shadow-lg flex-shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <Smartphone className="w-7 h-7" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-lg">Install Our App</h3>
                <p className="text-sm text-white/90 mt-1">
                  Add {profile.pwa_config?.app_name || profile.vendor_store_name} to your home screen for quick access!
                </p>
                
                {/* iOS Instructions */}
                {/iPad|iPhone|iPod/.test(navigator.userAgent) && !deferredPrompt ? (
                  <div className="mt-3 bg-white/20 rounded-lg p-3 text-sm">
                    <p className="font-semibold mb-1">📱 To install:</p>
                    <p>Tap <span className="inline-flex items-center px-1 bg-white/30 rounded">
                      <Share2 className="w-3 h-3 mr-1" /> Share
                    </span> then "Add to Home Screen"</p>
                  </div>
                ) : (
                  <div className="flex gap-2 mt-3">
                    <Button
                      onClick={handleInstallClick}
                      className="bg-white text-blue-600 hover:bg-blue-50 font-semibold"
                      size="sm"
                    >
                      Install App
                    </Button>
                    <Button
                      onClick={dismissInstallPrompt}
                      variant="ghost"
                      className="text-white/80 hover:text-white hover:bg-white/20"
                      size="sm"
                    >
                      Not Now
                    </Button>
                  </div>
                )}
              </div>
              <Button
                onClick={dismissInstallPrompt}
                variant="ghost"
                size="sm"
                className="text-white/80 hover:text-white hover:bg-white/20 p-1 h-auto"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Add custom styles for hiding scrollbars and animations */}
      <style>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        body {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        body::-webkit-scrollbar {
          display: none;
        }
        html {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        html::-webkit-scrollbar {
          display: none;
        }
      `}</style>

      <WebMenuThemeProvider theme={theme}>
      <OfflineBanner />
      {isUnclaimed && <UnclaimedBanner />}
      <SeasonalBanner overlay={seasonalOverlay} />
      {branchSwitch}

      {/* Table QR mode — compact header. A table QR opens a focused ordering
          surface: store identity + table tracking + the menu itself. All the
          full-app chrome below (hero, order-type tabs, banners, featured,
          recommendations, install prompts) is gated off for table links. */}
      {tableId && (
        <div style={{ backgroundColor: 'var(--of-color-card)', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
          <div className="max-w-5xl mx-auto flex items-center gap-3" style={{ paddingLeft: 'var(--of-page-padding)', paddingRight: 'var(--of-page-padding)', paddingTop: '12px', paddingBottom: '12px' }}>
            {profile?.vendor_logo_url && (
              <img src={profile.vendor_logo_url} alt={profile.vendor_store_name || 'Logo'} className="w-9 h-9 rounded-lg object-cover flex-shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-bold truncate" style={{ color: 'var(--of-color-text)', fontFamily: 'var(--of-font-heading)' }}>
                {profile?.vendor_store_name || 'Restaurant'}
              </p>
              <p className="text-xs flex items-center gap-1 font-medium" style={{ color: design.primary_color || '#3B82F6' }}>
                <Utensils className="w-3.5 h-3.5" />
                {profile?.tables?.find(t => t.id === tableId)
                  ? `Dine-in · Table ${profile.tables.find(t => t.id === tableId).table_number}`
                  : 'Dine-in'}
              </p>
            </div>
            {cart.length > 0 && (
              <Button
                size="sm"
                className="ml-auto rounded-full flex-shrink-0"
                style={{ backgroundColor: 'var(--of-color-primary)' }}
                onClick={() => openCheckout()}
                disabled={!isStoreOpen}
              >
                <ShoppingCart className="w-4 h-4 mr-1" />
                {cart.length}
              </Button>
            )}
          </div>
        </div>
      )}
      {/* Table-QR session state — a link without a valid table secret can
          only browse; the guest orders with their server. Hidden in Design
          Studio preview, which renders the menu with fake data. */}
      {tableId && !previewMode && tableside.status !== 'ready' && (
        <div style={{ backgroundColor: 'var(--of-color-card)', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
          <div
            className="max-w-5xl mx-auto py-2 text-xs font-medium"
            style={{ color: 'rgba(0,0,0,0.55)', paddingLeft: 'var(--of-page-padding)', paddingRight: 'var(--of-page-padding)' }}
          >
            {tableside.status === 'opening' || tableside.status === 'idle'
              ? 'Connecting to your table…'
              : (tableside.error || 'This QR code is out of date — please order with your server.')}
          </div>
        </div>
      )}
      {tableId && !previewMode && tableside.status === 'ready' && (
        <TablesideCheckPanel
          check={tableside.check}
          sessionId={tableside.sessionId}
          currency={currency}
        />
      )}
      <div
        className="min-h-screen"
        style={{
          backgroundColor: 'var(--of-color-bg)',
          backgroundImage: design.custom_background_enabled === true
            ? (design.custom_background_url
                ? `url(${design.custom_background_url})`
                : (design.custom_background_pattern && PATTERN_BACKGROUNDS[design.custom_background_pattern])
                  ? PATTERN_BACKGROUNDS[design.custom_background_pattern]
                  : 'none')
            : 'none',
          backgroundSize: design.custom_background_url ? 'cover' : 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundAttachment: 'fixed',
          fontFamily: 'var(--of-font-body)',
          fontSize: 'var(--of-text-base)',
          fontWeight: design.font_weight || 400
        }}
      >
        {/* ORDERS PAUSED BANNER */}
        {ordersPaused && pauseTimeRemaining > 0 && (
          <div className="sticky top-0 z-50 bg-gradient-to-r from-orange-500 to-amber-500 text-white py-4 px-6 shadow-lg">
            <div className="container mx-auto">
              <div className="flex flex-col md:flex-row items-center justify-center gap-3 text-center">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
                    <Clock className="w-7 h-7" />
                  </div>
                  <div className="text-left">
                    <p className="text-xl font-bold">⏸️ Online Ordering Paused</p>
                    <p className="text-sm opacity-90">
                      We're busy! Orders resume in:
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="bg-white/20 rounded-lg px-4 py-2 text-center min-w-[80px]">
                    <p className="text-3xl font-bold font-mono">
                      {Math.floor(pauseTimeRemaining / 60).toString().padStart(2, '0')}
                    </p>
                    <p className="text-xs uppercase opacity-80">Minutes</p>
                  </div>
                  <span className="text-2xl font-bold">:</span>
                  <div className="bg-white/20 rounded-lg px-4 py-2 text-center min-w-[80px]">
                    <p className="text-3xl font-bold font-mono">
                      {(pauseTimeRemaining % 60).toString().padStart(2, '0')}
                    </p>
                    <p className="text-xs uppercase opacity-80">Seconds</p>
                  </div>
                </div>
              </div>
              <p className="text-center text-sm mt-2 opacity-90">
                You can browse the menu, but ordering is temporarily unavailable
              </p>
            </div>
          </div>
        )}

        {/* STORE CLOSED BANNER */}
        {!isStoreOpen && !ordersPaused && (
          <div className="sticky top-0 z-50 bg-gradient-to-r from-red-600 to-orange-600 text-white py-4 px-6 shadow-lg">
            <div className="container mx-auto">
              <div className="flex flex-col md:flex-row items-center justify-center gap-3 text-center">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center animate-pulse">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div className="text-left">
                    <p className="text-xl font-bold">🔒 Store is Currently Closed</p>
                    <p className="text-sm opacity-90">
                      {nextOpenTime ? `We'll open ${nextOpenTime}` : 'Check back soon!'}
                    </p>
                  </div>
                </div>
                <div className="md:ml-auto">
                  <Badge className="bg-white text-red-600 text-xs px-3 py-1">
                    Browsing Only - Orders Disabled
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Hero/header — default (photo) renders today's header below; other
            hero_style variants render MenuHero and hide the classic header. */}
        {heroStyle !== 'photo' && !tableId && (
          <MenuHero
            variant={heroStyle}
            profile={profile}
            design={design}
            cart={cart}
            isStoreOpen={isStoreOpen}
            onShowCheckout={() => openCheckout()}
            customerLocation={customerLocation}
            distanceFromRestaurant={distanceFromRestaurant}
            isWithinDeliveryZone={isWithinDeliveryZone}
            onGetLocation={handleGetLocation}
            gettingLocation={gettingLocation}
          />
        )}
        {/* Header with Overlapping Logo - UPDATED WITH LOCATION */}
        <header className="relative mb-16" style={{ display: !tableId && heroStyle === 'photo' ? undefined : 'none' }}>
          {/* Header Background Section - Extended with gradient fade */}
          <div className="relative h-36 md:h-44" style={{ height: design.header_video_enabled && design.header_video_url ? `${design.header_video_height || 220}px` : undefined, backgroundImage: design.header_video_enabled && design.header_video_url ? 'none' : (profile.vendor_header_bg_image ? `url(${profile.vendor_header_bg_image})` : `linear-gradient(to bottom, var(--of-color-header-bg) 0%, var(--of-color-header-bg) 70%, var(--of-color-bg) 100%)`), backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: 'var(--of-color-header-bg)' }}>
            {design.header_video_enabled && design.header_video_url ? (<><video src={design.header_video_url} autoPlay loop muted={design.header_video_muted !== false} playsInline className="absolute inset-0 w-full h-full object-cover" /><div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${(design.header_video_overlay ?? 20)/100}) 0%, rgba(0,0,0,${(design.header_video_overlay ?? 20)/100}) 70%, transparent 100%)` }} /></>) : (profile.vendor_header_bg_image && <div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgba(0,0,0,${(design.image_overlay_opacity ?? 30)/100}) 0%, rgba(0,0,0,0.1) 70%, transparent 100%)` }} />)}

            {/* Top bar with cart and location */}
            <div className="absolute top-0 left-0 right-0 z-20 px-4 py-3 flex items-center justify-between">
              {/* Left: Get Location Button */}
              {!tableId && ( // Hide location button for dine-in
                <Button
                  size="sm"
                  variant="secondary"
                  className="shadow-lg bg-white text-gray-700 hover:bg-gray-100"
                  onClick={handleGetLocation}
                  disabled={gettingLocation}
                >
                  <MapPin className="w-4 h-4 mr-2" />
                  {gettingLocation ? 'Locating...' : customerLocation ? 'Update Location' : 'My Location'}
                </Button>
              )}


              {/* Right: Customer Location Display & Cart */}
              <div className="flex items-center gap-2 ml-auto"> {/* ml-auto pushes to right if location button is hidden */}
                {/* Customer Location Display */}
                {customerLocation && distanceFromRestaurant !== null && (
                  <div 
                    className="px-3 py-2 rounded-full shadow-lg text-xs font-semibold flex items-center gap-2"
                    style={{
                      backgroundColor: isWithinDeliveryZone ? '#10B981' : '#F59E0B',
                      color: '#FFFFFF'
                    }}
                  >
                    <Navigation className="w-4 h-4" />
                    <span>{distanceFromRestaurant.toFixed(1)} km away</span>
                    {!isWithinDeliveryZone && <span className="ml-1">⚠️</span>}
                  </div>
                )}

                {/* Cart Button */}
                {cart.length > 0 && (
                  <Button
                    size="sm"
                    className="flex items-center justify-center rounded-full shadow-lg"
                    onClick={() => openCheckout()}
                    style={{
                      backgroundColor: 'var(--of-color-primary)'
                    }}
                    disabled={!isStoreOpen}
                  >
                    <ShoppingCart className="w-4 h-4 mr-2" />
                    {cart.length}
                  </Button>
                )}
              </div>
            </div>
            {design.show_logo !== false && profile?.vendor_logo_url && logoStyle !== 'none' && (
              logoStyle === 'circle_overlap' ? (
                <div className="absolute z-10" style={{ bottom: 0, left: (design.logo_position||'center')==='left' ? '16px' : (design.logo_position||'center')==='right' ? 'auto' : '50%', right: (design.logo_position||'center')==='right' ? '16px' : 'auto', transform: (design.logo_position||'center')==='center' ? 'translate(-50%, 50%)' : 'translateY(50%)' }}>
                  <div className="shadow-2xl border-4 border-white" style={{ backgroundColor: profile?.vendor_logo_bg_color||'#FFFFFF', borderRadius: design.logo_shape==='circle'?'50%':design.logo_shape==='rounded'?'24px':'16px', padding:'8px' }}>
                    <img src={profile.vendor_logo_url} alt={profile.vendor_store_name||'Store Logo'} className="object-cover" style={{ width:'100px', height:'100px', borderRadius: design.logo_shape==='circle'?'50%':design.logo_shape==='rounded'?'20px':'12px' }} />
                  </div>
                </div>
              ) : logoStyle === 'inline_small' ? (
                <div className="absolute z-10" style={{ top: 12, left: 12 }}>
                  <img src={profile.vendor_logo_url} alt={profile.vendor_store_name||'Store Logo'} className="object-cover" style={{ width: '40px', height: '40px', borderRadius: 'var(--of-radius-image)' }} />
                </div>
              ) : (
                /* square_tile — sits inside the band, square, no overlap */
                <div className="absolute z-10" style={{ bottom: 0, left: '50%', transform: 'translate(-50%, 50%)' }}>
                  <div style={{ backgroundColor: 'var(--of-color-card)', padding: '4px', boxShadow: 'var(--of-shadow-card)' }}>
                    <img src={profile.vendor_logo_url} alt={profile.vendor_store_name||'Store Logo'} className="object-cover" style={{ width: '80px', height: '80px', borderRadius: 0 }} />
                  </div>
                </div>
              )
            )}
          </div>
          {design.show_store_name !== false && (
            <div className="text-center pt-16">
              <h1
                className="font-bold"
                style={{
                  color: 'var(--of-color-header-fg)',
                  fontSize: `${design.header_text_size || 24}px`
                }}
              >
                {profile?.vendor_store_name || 'Restaurant'}
              </h1>
              
              {/* Store Address */}
              {profile?.vendor_location?.address && !tableId && (
                <p className="text-sm text-gray-600 mt-1 flex items-center justify-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {profile.vendor_location.address}
                </p>
              )}
            </div>
          )}

          {/* Store description is web-only (WebMenuHeader). The mobile app's
              classic header stays to name + address + rating + hours, so the
              menu itself arrives higher up the screen. */}
          {design.show_rating_in_header !== false && profile?.review_count > 0 && (
            <div className="flex items-center justify-center gap-1 mt-1">
              {[1, 2, 3, 4, 5].map(i => <Star key={i} className={`w-4 h-4 ${i <= 4 ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />)}
              <span className="text-sm font-semibold text-gray-700 ml-1">4.3</span>
              <span className="text-sm text-gray-400">({(profile.review_count || 0).toLocaleString()})</span>
            </div>
          )}
          {design.show_operating_hours !== false && (
            <div className="flex items-center justify-center mt-1">
              <OperatingWindowBadge profile={profile} />
            </div>
          )}

          {/* Delivery Zone Alert */}
          {customerLocation && !isWithinDeliveryZone && !tableId && (profile.vendor_order_types || ['pickup','delivery']).includes('delivery') && (
            <div className="mt-3 mx-4 flex justify-start">
              <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-300 rounded-full px-3 py-1.5">
                <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0" />
                <span className="text-xs font-medium text-orange-900">
                  Outside delivery zone — Pickup is available! 🛍️
                </span>
              </div>
            </div>
          )}

          {/* Table Info (for dine-in) */}
          {tableId && profile?.tables?.find(t => t.id === tableId) && (
            <div className="text-center mt-3">
              <div
                className="inline-block rounded-lg px-4 py-2"
                style={{
                  backgroundColor: `${design.primary_color || '#3B82F6'}15`,
                  border: `2px solid ${design.primary_color || '#3B82F6'}`
                }}
              >
                <div className="flex items-center gap-2">
                  <Home className="w-5 h-5" style={{ color: design.primary_color || '#3B82F6' }} />
                  <div>
                    <p className="font-semibold" style={{ color: design.primary_color || '#3B82F6' }}>
                      Table {profile.tables.find(t => t.id === tableId)?.table_number}
                    </p>
                    <p className="text-xs opacity-70">{profile.tables.find(t => t.id === tableId)?.capacity} seats</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Order-type tabs — token-driven, hidden by default (Midnight = today).
            Skipped for table QR links: the order type is locked to dine-in. */}
        {!tableId && !isUnclaimed && (
          <OrderTypeSelector
            style={menuStyle.order_type_tabs}
            orderTypes={offeredOrderTypes}
            scheduleEnabled={profile.scheduled_orders_enabled !== false}
            bookATable={menuStyle.book_a_table && profile.online_table_booking_enabled}
            onBookATable={() => toast.info('Table booking will open here soon')}
          />
        )}

        {/* Welcome message + the signed-in customer's own greeting. The greeting
            is personal, so it renders even when the vendor has no welcome message
            (or turned it off); both are suppressed on table-QR links. */}
        {!tableId && (design.show_welcome_message !== false && design.welcome_message ? (
          <div className="py-6 px-4 mb-6" style={{ backgroundColor: design.welcome_bg_color || design.primary_color || '#3B82F6' }}>
            <div className="container mx-auto text-center">
              <h2 className="leading-tight" style={{ color: design.welcome_text_color || '#FFFFFF', fontSize: `${design.welcome_message_size || 20}px`, fontWeight: design.welcome_message_weight || 600, fontFamily: design.welcome_message_font || design.font_family }}>
                {design.welcome_message}
              </h2>
              <CustomerWelcomeLine user={currentUser} vendorId={vendorId} className="mt-2" style={{ color: design.welcome_text_color || '#FFFFFF', opacity: 0.92 }} />
            </div>
          </div>
        ) : (
          <div className="container mx-auto px-4 pt-4">
            <CustomerWelcomeLine user={currentUser} vendorId={vendorId} />
          </div>
        ))}

        {/* Banner Carousel Section */}
        {!tableId && design.show_banner_carousel !== false && activeBanners.length > 0 && (
          <div className="container mx-auto py-4" style={{ paddingLeft: 'var(--of-page-padding)', paddingRight: 'var(--of-page-padding)' }}>
            <div className="relative">
              <div
                className="relative w-full overflow-hidden cursor-pointer"
                style={{
                  borderRadius: activeBanners[currentBannerIndex]?.corner_style === 'rounded' ? '12px' : '0'
                }}
                onClick={() => {
                  if (!isStoreOpen) {
                    toast.error('⏰ Store is currently closed. You can browse the menu, but ordering is not available at this time.');
                    return;
                  }
                  const banner = activeBanners[currentBannerIndex];
                  if (banner?.linked_product_id) {
                    const linkedItem = menuItems.find(item => item.id === banner.linked_product_id);
                    if (linkedItem) {
                      setSelectedItem(linkedItem);
                      setShowItemDialog(true);
                    }
                  }
                }}
              >
                {activeBanners[currentBannerIndex]?.banner_type === 'promo' ? (
                  <div
                    className="w-full"
                    style={{
                      background: activeBanners[currentBannerIndex].promo_config?.bg_gradient || '#EC4899',
                      opacity: (activeBanners[currentBannerIndex].promo_config?.bg_opacity || 100) / 100,
                      borderRadius: `${activeBanners[currentBannerIndex].promo_config?.border_radius || 20}px`,
                      padding: '20px',
                      minHeight: '150px'
                    }}
                  >
                    <div className={`flex items-center gap-4 h-full ${
                      activeBanners[currentBannerIndex].promo_config?.layout === 'image-right' ? 'flex-row-reverse' : ''
                    } ${
                      activeBanners[currentBannerIndex].promo_config?.layout === 'center' ? 'flex-col text-center justify-center' : ''
                    }`}>
                      {activeBanners[currentBannerIndex].promo_config?.image_url && activeBanners[currentBannerIndex].promo_config?.layout !== 'center' && (
                        <div className="flex-shrink-0">
                          <img
                            src={activeBanners[currentBannerIndex].promo_config.image_url}
                            alt="Promo"
                            className="w-32 h-32 md:w-40 md:h-40 object-cover rounded-2xl"
                          />
                        </div>
                      )}

                      <div className={`flex-1 flex flex-col ${activeBanners[currentBannerIndex].promo_config?.text_align === 'center' ? 'text-center items-center' : activeBanners[currentBannerIndex].promo_config?.text_align === 'right' ? 'text-right items-end' : 'text-left items-start'}`}>
                        {(() => { const pc = activeBanners[currentBannerIndex].promo_config; const wm = {normal:'400',medium:'500',semibold:'600',bold:'700'}; const fs = pc?.font_italic ? 'italic' : 'normal'; return (
                          <>
                            {pc?.title && (
                              <p className="mb-2" style={{ color: pc.title_color || '#FFFFFF', fontSize: `${pc.title_size || 16}px`, fontWeight: wm[pc.font_weight] || '600', fontStyle: fs }}>{pc.title}</p>
                            )}
                            {pc?.highlight_text && (
                              <p className="mb-2" style={{ color: pc.highlight_color || '#FFEB3B', fontSize: `${pc.highlight_size || 32}px`, lineHeight: '1.2', fontWeight: wm[pc.font_weight] || '700', fontStyle: fs }}>{pc.highlight_text}</p>
                            )}
                            {pc?.subtitle && (
                              <p className="mb-2" style={{ color: pc.subtitle_color || '#FFFFFF', fontSize: `${pc.subtitle_size || 14}px`, fontWeight: wm[pc.font_weight] || '500', fontStyle: fs }}>{pc.subtitle}</p>
                            )}
                            {pc?.code_text && (
                              <p style={{ color: pc.code_color || '#FFFFFF', fontSize: `${pc.code_size || 18}px`, fontWeight: wm[pc.font_weight] || '700', fontStyle: fs }}>{pc.code_text}</p>
                            )}
                          </>
                        ); })()}
                        {activeBanners[currentBannerIndex].promo_config?.show_countdown && activeBanners[currentBannerIndex].promo_config?.countdown_end_time && (
                          <PromoBannerCountdown endTime={activeBanners[currentBannerIndex].promo_config.countdown_end_time} textColor={activeBanners[currentBannerIndex].promo_config.title_color || '#FFFFFF'} />
                        )}
                      </div>

                      {activeBanners[currentBannerIndex].promo_config?.image_url && activeBanners[currentBannerIndex].promo_config?.layout === 'center' && (
                        <div className="mt-3">
                          <img
                            src={activeBanners[currentBannerIndex].promo_config.image_url}
                            alt="Promo"
                            className="w-28 h-28 md:w-32 md:h-32 object-cover rounded-2xl mx-auto"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <img
                    src={activeBanners[currentBannerIndex]?.image_url}
                    alt={`Banner ${currentBannerIndex + 1}`}
                    className={`w-full ${getBannerSize(activeBanners[currentBannerIndex]).height} object-cover transition-all duration-300`}
                    style={{
                      borderRadius: activeBanners[currentBannerIndex]?.corner_style === 'rounded' ? '12px' : '0'
                    }}
                  />
                )}

                {activeBanners.length > 1 && (
                  <>
                    <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex gap-2 z-20">
                      {activeBanners.map((_, index) => (
                        <button
                          key={index}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentBannerIndex(index);
                          }}
                          className={`w-2 h-2 rounded-full transition-all ${
                            index === currentBannerIndex
                              ? 'w-8 bg-white'
                              : 'bg-white/50 hover:bg-white/75'
                          }`}
                          aria-label={`Go to banner ${index + 1}`}
                        />
                      ))}
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentBannerIndex(prev =>
                          prev === 0 ? activeBanners.length - 1 : prev - 1
                        );
                      }}
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition text-2xl z-20"
                      aria-label="Previous banner"
                    >
                      ‹
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentBannerIndex(prev =>
                          (prev + 1) % activeBanners.length
                        );
                      }}
                      className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center text-white transition text-2xl z-20"
                      aria-label="Next banner"
                    >
                      ›
                    </button>

                    <div className="absolute top-4 right-4 bg-black/60 text-white text-sm px-3 py-1 rounded-full z-20">
                      {currentBannerIndex + 1} / {activeBanners.length}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Sticky category tab bar + search — UberEats style */}
        <div className={design.sticky_categories !== false ? 'sticky top-0 z-30 bg-white border-b border-gray-200 shadow-sm' : 'bg-white border-b border-gray-200 shadow-sm'}>
          <div className="max-w-5xl mx-auto" style={{ paddingLeft: 'var(--of-page-padding)', paddingRight: 'var(--of-page-padding)' }}>
            {/* Search bar row */}
            {design.show_search_bar !== false && (
              <div className="pt-3 pb-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <Input
                    type="text"
                    placeholder={`Search in ${profile.vendor_store_name || 'menu'}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`pl-9 h-9 ${design.search_style === 'square' ? 'rounded-md' : design.search_style === 'minimal' ? 'rounded-sm' : 'rounded-full'} bg-gray-100 border-0 text-sm focus-visible:ring-1`}
                  />
                </div>
              </div>
            )}
            {/* Category tabs — list_rows renders in the main content below
                (a vertical list must not live inside the sticky bar) */}
            {categories.length > 0 && design.show_categories !== false && catStyle !== 'list_rows' && (
              catStyle === 'circle_thumbs' ? (
                <CategoryTabBar
                  categories={categories}
                  selectedCategory={selectedCategory}
                  onSelect={setSelectedCategory}
                  designConfig={design}
                />
              ) : (
                <MenuCategoryNav
                  variant={catStyle}
                  categories={categories}
                  selectedCategory={selectedCategory}
                  onSelect={setSelectedCategory}
                />
              )
            )}
          </div>
        </div>

        {/* Main Content Container — page padding reads the active token
            (SpacingCard Page Padding; default 16px = today's px-4) */}
        <div className="max-w-5xl mx-auto py-6" style={{ paddingLeft: 'var(--of-page-padding)', paddingRight: 'var(--of-page-padding)' }}>

          {!isStoreOpen && (
            <div className="mb-5 bg-orange-50 border-2 border-orange-300 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-6 h-6 text-orange-600 flex-shrink-0 mt-1" />
                <div>
                  <p className="font-bold text-orange-900 text-lg">Store is Closed</p>
                  <p className="text-sm text-orange-800 mt-1">
                    You can browse our menu, but ordering is currently unavailable.
                    {nextOpenTime && <span className="font-semibold"> We'll be back {nextOpenTime}!</span>}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* list_rows categories — QSR-style vertical category list, rendered
              in the main content (not the sticky bar) so it can be any height */}
          {categories.length > 0 && design.show_categories !== false && catStyle === 'list_rows' && (
            <div className="mb-6">
              <MenuCategoryNav
                variant="list_rows"
                categories={categories}
                selectedCategory={selectedCategory}
                onSelect={setSelectedCategory}
              />
            </div>
          )}

          {/* Personalized Recommendations */}
          {orderForm.customer_phone && !tableId && (
            <PersonalizedRecommendations
              vendorId={vendorId}
              customerPhone={orderForm.customer_phone}
              currentCart={cart}
              onItemClick={(item) => {
                if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
                setSelectedItem(item);
                setShowItemDialog(true);
              }}
              designConfig={design}
              currency={currency}
            />
          )}

          {/* Featured section */}
          {!tableId && design.show_featured !== false && featuredItems.length > 0 && selectedCategory === 'all' && (
            <div style={{ marginBottom: 'calc(var(--of-section-gap, 24px) + 8px)' }}>
              <h2
                className="mb-1"
                style={{
                  fontFamily: 'var(--of-font-display)',
                  fontWeight: 'var(--of-font-weight-display)',
                  fontSize: 'calc(var(--of-text-base, 16px) * 1.25)',
                  color: 'var(--of-color-text)',
                }}
              >{design.featured_title || 'Popular Items'}</h2>
              {design.featured_style === 'story' ? (
                <div className="flex flex-col mt-3" style={{ gap: 'calc(var(--of-card-gap, 12px) + 4px)' }}>
                  {featuredItems.slice(0, design.featured_max || 4).map(item => (
                    <FeaturedStoryCard key={item.id} item={item} designConfig={design} currency={currency}
                      onClick={() => { if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; } setSelectedItem(item); setShowItemDialog(true); }} />
                  ))}
                </div>
              ) : (
                <div className="flex overflow-x-auto pb-3 mt-3 hide-scrollbar" style={{ gap: 'var(--of-card-gap, 12px)' }}>
                  {featuredItems.map(item => (
                    <FeaturedItemCard key={item.id} item={item} designConfig={design} currency={currency}
                      onClick={() => { if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; } setSelectedItem(item); setShowItemDialog(true); }}
                      vendorId={vendorId} vendorName={profile.vendor_store_name} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Special Offers */}
          {!tableId && design.show_special_offers !== false && specialOfferItems.length > 0 && selectedCategory === 'all' && (
            <div style={{ marginBottom: 'calc(var(--of-section-gap, 24px) + 8px)' }}>
              <h2
                className="mb-1"
                style={{
                  fontFamily: 'var(--of-font-display)',
                  fontWeight: 'var(--of-font-weight-display)',
                  fontSize: 'calc(var(--of-text-base, 16px) * 1.25)',
                  color: 'var(--of-color-text)',
                }}
              >{design.special_offers_title || 'Special Offers'} 🔥</h2>
              <div className={`grid ${menuGridClass(theme.grid_columns)} mt-3`} style={{ gap: 'var(--of-card-gap, 12px)' }}>
                {specialOfferItems.slice(0, 6).map(item => (
                  <MenuItemCard key={item.id} item={item} designConfig={design} currency={currency}
                    onClick={() => { if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; } setSelectedItem(item); setShowItemDialog(true); }}
                    showDiscount={true} vendorId={vendorId} vendorName={profile.vendor_store_name} isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical} />
                ))}
              </div>
            </div>
          )}

          {/* Menu grouped by category (UberEats style) */}
          {selectedCategory === 'all' ? (
            categories.map(cat => {
              const catItems = filteredItems.filter(item => item.category_id === cat.id);
              if (catItems.length === 0) return null;
              return (
              <div key={cat.id} style={{ marginBottom: 'calc(var(--of-section-gap, 24px) + 8px)' }}>
                  <CategorySectionHeader variant={sectionHeader} name={cat.name} description={cat.description} />
                  <div className={`grid ${menuGridClass(theme.grid_columns)} gap-px bg-gray-100 border border-gray-100 rounded-xl overflow-hidden`}>
                    {catItems.map(item => (
                      <div key={item.id} className="bg-white">
                        <MenuItemCard
                          item={item}
                          designConfig={design}
                          currency={currency}
                          onClick={() => {
                            if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
                            setSelectedItem(item);
                            setShowItemDialog(true);
                          }}
                          vendorId={vendorId}
                          vendorName={profile.vendor_store_name}
                          isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          ) : (
            <div style={{ marginBottom: 'calc(var(--of-section-gap, 24px) + 8px)' }}>
              {(() => {
                const cat = categories.find(c => c.id === selectedCategory);
                return cat ? (
                  <>
                    <CategorySectionHeader variant={sectionHeader} name={cat.name} description={cat.description} />
                  </>
                ) : null;
              })()}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-gray-100 border border-gray-100 rounded-xl overflow-hidden">
                {filteredItems.map(item => (
                  <div key={item.id} className="bg-white">
                    <MenuItemCard
                      item={item}
                      designConfig={design}
                      currency={currency}
                      onClick={() => {
                        if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
                        setSelectedItem(item);
                        setShowItemDialog(true);
                      }}
                      vendorId={vendorId}
                      vendorName={profile.vendor_store_name}
                      isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right rail — token-driven, none by default (Midnight = today). When a
            vendor opts into a sidebar_rail layout this renders alongside the
            menu; it collapses to map-only when the cart is a FAB / bottom bar. */}
        {!tableId && (
          <RightRail
            rightRail={menuStyle.right_rail}
            cartStyle={cartStyle}
            profile={profile}
            customerLocation={customerLocation}
            distanceFromRestaurant={distanceFromRestaurant}
            isWithinDeliveryZone={isWithinDeliveryZone}
          />
        )}

        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={design}
            onAddToCart={(item, variation, selections) => {
              if (!isStoreOpen) {
                toast.error('⏰ Store is currently closed. Please come back during our operating hours!');
                return;
              }
              addToCart(item, variation, selections);
              setSelectedItem(null);
              setShowItemDialog(false);
            }}
            onClose={() => { setSelectedItem(null); setShowItemDialog(false); }}
            showDialog={showItemDialog}
            isStoreClosed={!isStoreOpen} orderingDisabled={isUnclaimed} vertical={itemVertical}
          />
        )}

        {/* Checkout Dialog — table-QR guests send rounds to the kitchen that
            land on the table's check; payment happens at the counter with a
            server, so the full checkout only renders for non-table links. */}
        {tableId ? (
          <TablesideRoundDialog
            open={showCheckout}
            onOpenChange={setShowCheckout}
            cart={cart}
            updateQuantity={updateQuantity}
            removeFromCart={removeFromCart}
            tableId={tableId}
            tableside={tableside}
            currency={currency}
            isStoreOpen={isStoreOpen}
            onSent={() => setCart([])}
          />
        ) : (
          <CustomerCheckoutDialog
            open={showCheckout}
            onOpenChange={setShowCheckout}
            {...checkoutProps}
          />
        )}
        {manualPayNode}

        {/* Fixed Footer Navigation — hidden when the vendor chose the "none" mobile-nav layout */}
        {design.layout_mobile_nav_style !== 'none' && (
          <CustomerMenuFooterNav
            design={design}
            profile={profile}
            vendorId={vendorId}
            cart={cart}
            isStoreOpen={isStoreOpen}
            onShowCheckout={() => openCheckout()}
            onOpenProduct={(id) => { const it = menuItems.find((m) => m.id === id); if (it) { setSelectedItem(it); setShowItemDialog(true); } }}
          />
        )}

        {/* Powered by OrderFlow */}
        <div className="flex items-center justify-center py-4 bg-white border-t border-gray-100">
          <PoweredByOrderFlow />
        </div>

        {/* Bottom padding to prevent content from being hidden by footer */}
        <div className="h-24" />

        {/* Push Notification Prompt */}
        {profile?.pwa_config?.pwa_enabled && !previewMode && !tableId && !isWebSurface && (
          <PushNotificationManager
            vendorId={vendorId}
            vendorName={profile.vendor_store_name}
          />
        )}

        {/* Keeps the last menu item clear of the pinned order-type pill. */}
        {!tableId && <OrderTypeIndicatorSpacer />}

      </div>
      </WebMenuThemeProvider>
    </>
  );
}

// MenuItemCard lives in @/components/menu/MenuItemCard.jsx (extracted).