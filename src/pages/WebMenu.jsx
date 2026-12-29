import { toast } from '@/lib/dialogs';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { claimWhatsAppTab, discardWhatsAppTab, goToWhatsApp, buildWaUrl } from '@/lib/whatsappOrderWindow';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useActiveDeliveryZones } from '@/hooks/useActiveDeliveryZones';
import useDeliveryAreaCheck from '@/hooks/useDeliveryAreaCheck';
import { useSearchParams, Link } from 'react-router-dom';
import MenuSkeleton from '@/components/webmenu/MenuSkeleton';
import ManualTransferPayDialog from '@/components/checkout/ManualTransferPayDialog';
import { isManualTransferMethod } from '@/lib/manualPayments';
import { startPayfastCheckout } from '@/lib/payfastCheckout';
import UnclaimedBanner from '@/components/menu/UnclaimedBanner';
import { UNCLAIMED_ORDERING_MESSAGE } from '@/lib/claimStatus';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { menuGridClassWeb, webMaxWidthClass } from '@/lib/menuGrid';
import { detectWebSource, referringChannelFromURL } from '@/lib/orderSources';
import { invokeErrorMessage, orderErrorMessage } from '@/lib/orderErrorMessage';
import { GOOGLE_FONTS } from '@/lib/googleFonts';
import { taxAmountFor } from '@/lib/taxCalc';
import { vendorTaxFor } from '@/lib/taxAuthority';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Star, MapPin, Clock, Truck, ShoppingBag, Plus, Minus, X, Search,
  ChevronLeft, ChevronRight, AlertCircle, Check, Navigation, Heart,
  MoreHorizontal, Copy, Share2, ShoppingCart, CalendarDays, Eye
} from 'lucide-react';
import TableBookingDialog from '../components/webmenu/TableBookingDialog';
import GiftCardCheckout from '../components/giftcard/GiftCardCheckout';
import ItemDetailDialog from '../components/menu/ItemDetailDialog';
import ScheduledOrderPicker from '../components/checkout/ScheduledOrderPicker';
import { getSubdomainFromHostname, getCustomDomain } from '@/lib/subdomain-config';
import { rememberCheckoutCustomer } from '@/lib/customerAddresses';
import { useCheckoutPrefill, usePendingReorder } from '@/hooks/useCustomerCheckout';
import { useVendorRobotsMeta } from '@/hooks/useVendorRobotsMeta';
import { useVendorHeadMeta } from '@/hooks/useVendorHeadMeta';
import { PATTERN_BACKGROUNDS, isPointInPolygon } from '@/lib/menuUtils';
import PoweredByOrderFlow from '../components/webmenu/PoweredByOrderFlow';
import StoreHoursFooter from '../components/webmenu/StoreHoursFooter';
import WebMenuCheckoutDialog from '../components/webmenu/WebMenuCheckoutDialog';
import WebMenuHeader from '../components/webmenu/WebMenuHeader';
import FoodgoMenuLayout from '@/components/foodgo/FoodgoMenuLayout';
import DrillInMenuLayout from '@/components/drillin/DrillInMenuLayout';
import ShowcaseMenu from '@/components/webmenu/variants/ShowcaseMenu';
import ShowcaseDeliveryMap from '@/components/showcase/ShowcaseDeliveryMap';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';
import GiftCardBalanceDialog from '@/components/webmenu/GiftCardBalanceDialog';

import {
  StarRating, LocationMap, FeaturedItemsRow, CategorySidebar,
  MenuItemRow, CartPanel, calculateDistance,
} from '@/components/webmenu/WebMenuParts';
import { createPageUrl } from '@/utils';
import { WebMenuThemeProvider } from '@/components/theme/WebMenuThemeProvider';
import { mapDesignToTheme } from '@/lib/themeBridge';
import { resolveLayoutConfig, resolveLayoutVariant } from '@/lib/layoutResolver';
import { evaluateAvailability } from '@/lib/availability';
import { dayWindows, isWithinWindows } from '@/lib/hoursWindows';
import WebWelcomeBanner from '@/components/webmenu/WebWelcomeBanner';
import WebBannerCarousel from '@/components/webmenu/WebBannerCarousel';
import WebSpecialOffers from '@/components/webmenu/WebSpecialOffers';
import CustomerMenu from '@/pages/CustomerMenu';
import BranchSelector from '@/components/branches/BranchSelector';
import {
  BRANCH_BYPASS_PARAM, branchLinksOf, branchPickerActive,
  isBranchPicked, markBranchPicked, clearBranchPicked,
} from '@/lib/branchLinks';

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Decide whether to treat the visitor as a phone. Width alone is unreliable in
// an iOS Home-Screen (standalone) PWA, which reports a desktop-ish viewport at
// first paint — so a phone there would wrongly get the desktop web layout.
// Combine the width check with a phone user-agent test (iPad reports as desktop
// Safari on iOS 13+, so it keeps the web layout, which is intended).
function detectPhoneViewport(previewMode) {
  if (previewMode || typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|BB10|Opera Mini|IEMobile/i.test(ua);
}

// Storefront web layout — a full-width DESKTOP layout. Self-contained: it ships
// its OWN scoped CSS (class names all prefixed `sfm-` so they never collide
// with the app's global styles, and nothing here depends on Tailwind compiling
// arbitrary values). Cart, item detail and checkout stay the parent's own
// (onOpenItem / onOpenCheckout / the cart prop), so pricing/ordering are
// unchanged. Kept inline in this file — Base44 can't add new source files.
// ---------------------------------------------------------------------------
const SFM_CSS = `
.sfm{
  --sf-surface:#FFFFFF; --sf-surface2:#F3ECE2; --sf-ink:#201A15; --sf-muted:#766A5E;
  --sf-line:#E7DDCF; --sf-brand-soft:color-mix(in srgb, var(--sf-brand) 13%, #fff);
  --sf-brand-strong:color-mix(in srgb, var(--sf-brand) 78%, #000);
  --sf-ok:#2E7D53; --sf-gold:#E8A33D;
  --sf-shadow:0 18px 44px -24px rgba(32,26,21,.4);
  background:var(--sf-bg); color:var(--sf-ink);
  font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; line-height:1.5;
  -webkit-font-smoothing:antialiased; min-height:100%; width:100%; overflow-x:clip;
}
.sfm *{box-sizing:border-box}
.sfm h1,.sfm h2,.sfm h3,.sfm h4{font-family:"Space Grotesk",Inter,sans-serif;margin:0;line-height:1.12;letter-spacing:-.01em}
.sfm p{margin:0}
.sfm .sfm-wrap{max-width:1140px;margin:0 auto;padding-left:24px;padding-right:24px}

.sfm .sfm-hero{position:relative;width:100vw;margin-left:calc(50% - 50vw);height:340px;overflow:hidden}
@media(max-width:720px){.sfm .sfm-hero{height:220px}}
.sfm .sfm-hero .sfm-media,.sfm .sfm-hero video,.sfm .sfm-hero .sfm-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sfm .sfm-hero .sfm-grad{position:absolute;inset:0;background:linear-gradient(160deg, var(--sf-brand), #7c2d12)}
.sfm .sfm-hero .sfm-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.12),rgba(0,0,0,.02) 45%,rgba(0,0,0,.5))}

.sfm .sfm-head{position:relative;z-index:5;margin-top:-66px;background:var(--sf-surface);border:1px solid var(--sf-line);
  border-radius:22px;box-shadow:var(--sf-shadow);padding:20px 24px;display:flex;align-items:center;gap:20px}
@media(max-width:620px){.sfm .sfm-head{flex-direction:column;align-items:flex-start;gap:14px;margin-top:-46px;padding:18px}}
.sfm .sfm-logo{width:96px;height:96px;border-radius:24px;flex:none;border:3px solid var(--sf-surface);box-shadow:var(--sf-shadow);overflow:hidden;background:var(--sf-surface);display:grid;place-items:center}
.sfm .sfm-logo img{width:100%;height:100%;object-fit:cover}
.sfm .sfm-logo .sfm-mono{font-family:"Space Grotesk";font-weight:700;font-size:34px;color:var(--sf-brand)}
.sfm .sfm-who{flex:1;min-width:0}
.sfm .sfm-who h1{font-size:30px}
@media(max-width:620px){.sfm .sfm-who h1{font-size:24px}}
.sfm .sfm-tags{color:var(--sf-muted);font-size:14px;margin-top:5px}
.sfm .sfm-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.sfm .sfm-chip{display:inline-flex;align-items:center;gap:6px;background:var(--sf-surface2);border:1px solid var(--sf-line);
  border-radius:999px;padding:6px 12px;font-size:13px;font-weight:550;color:var(--sf-ink)}
.sfm .sfm-chip.sfm-open{background:color-mix(in srgb,var(--sf-ok) 15%,var(--sf-surface));border-color:transparent;color:var(--sf-ok);font-weight:700}
.sfm .sfm-chip.sfm-closed{background:rgba(180,35,24,.12);border-color:transparent;color:#B42318;font-weight:700}

.sfm .sfm-layout{display:grid;grid-template-columns:minmax(0,1fr) 350px;gap:30px;align-items:start;margin-top:26px;padding-bottom:40px}
@media(max-width:920px){.sfm .sfm-layout{grid-template-columns:1fr}}

.sfm .sfm-pillslot{margin-bottom:14px}
.sfm .sfm-catnav{position:sticky;top:0;z-index:10;background:color-mix(in srgb,var(--sf-bg) 88%,transparent);backdrop-filter:blur(10px);
  display:flex;gap:18px;overflow-x:auto;padding:10px 0;border-bottom:1px solid var(--sf-line);margin-bottom:8px}
.sfm .sfm-catnav::-webkit-scrollbar{display:none}
.sfm .sfm-catnav button{flex:none;border:none;cursor:pointer;background:transparent;color:var(--sf-muted);font:600 14.5px Inter;padding:6px 2px;border-bottom:2px solid transparent}
.sfm .sfm-catnav button.sfm-on{color:var(--sf-brand);border-bottom-color:var(--sf-brand)}

.sfm .sfm-sec{padding-top:22px;scroll-margin-top:72px}
.sfm .sfm-sec h3{font-size:20px;margin-bottom:14px;display:flex;align-items:center;gap:9px}
.sfm .sfm-sec h3 .sfm-count{font:600 12px Inter;color:var(--sf-muted);background:var(--sf-surface2);border-radius:999px;padding:3px 9px}
.sfm .sfm-items{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:620px){.sfm .sfm-items{grid-template-columns:1fr}}
.sfm .sfm-item{display:flex;gap:14px;background:var(--sf-surface);border:1px solid var(--sf-line);border-radius:18px;padding:14px;cursor:pointer;transition:border-color .15s,transform .15s}
.sfm .sfm-item:hover{border-color:var(--sf-brand);transform:translateY(-2px)}
.sfm .sfm-thumb{width:84px;height:84px;border-radius:14px;flex:none;display:grid;place-items:center;font-size:36px;background:var(--sf-surface2);overflow:hidden}
.sfm .sfm-thumb img{width:100%;height:100%;object-fit:cover}
.sfm .sfm-item .sfm-body{flex:1;min-width:0;display:flex;flex-direction:column}
.sfm .sfm-item h4{font-family:Inter;font-weight:680;font-size:15.5px}
.sfm .sfm-item .sfm-desc{color:var(--sf-muted);font-size:12.5px;margin-top:4px;flex:1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sfm .sfm-item .sfm-foot{display:flex;align-items:center;justify-content:space-between;margin-top:10px;gap:8px}
.sfm .sfm-item .sfm-price{font-family:"Space Grotesk";font-weight:700;font-size:16px;white-space:nowrap}
.sfm .sfm-item .sfm-price small{color:var(--sf-muted);font-weight:600;font-size:11.5px;text-decoration:line-through;margin-left:5px}
.sfm .sfm-add{border:none;cursor:pointer;height:36px;padding:0 15px;border-radius:11px;background:var(--sf-brand-soft);color:var(--sf-brand-strong);font:700 13.5px Inter;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sfm .sfm-add:hover{background:var(--sf-brand);color:#fff}
.sfm .sfm-disc{background:var(--sf-brand);color:#fff;font:700 10px Inter;border-radius:6px;padding:2px 6px;margin-left:6px;vertical-align:middle}

.sfm .sfm-aside{position:sticky;top:20px;display:flex;flex-direction:column;gap:16px}
@media(max-width:920px){.sfm .sfm-aside{position:static}}
.sfm .sfm-card{background:var(--sf-surface);border:1px solid var(--sf-line);border-radius:20px;box-shadow:var(--sf-shadow);overflow:hidden}
.sfm .sfm-mapwrap{position:relative;height:200px;overflow:hidden}
.sfm .sfm-mapwrap > *{width:100%;height:100%}
.sfm .sfm-distbar{display:flex;align-items:center;gap:10px;padding:14px 16px;border-top:1px solid var(--sf-line)}
.sfm .sfm-distbar .sfm-d{flex:1;min-width:0}
.sfm .sfm-distbar .sfm-big{font-family:"Space Grotesk";font-weight:700;font-size:16px}
.sfm .sfm-distbar .sfm-sub{color:var(--sf-muted);font-size:11.5px;margin-top:2px}
.sfm .sfm-locbtn{flex:none;border:none;cursor:pointer;background:var(--sf-brand);color:#fff;border-radius:999px;padding:9px 14px;font:600 13px Inter;display:inline-flex;gap:6px;align-items:center}
.sfm .sfm-addr{display:flex;gap:9px;align-items:flex-start;padding:14px 16px;color:var(--sf-muted);font-size:12.5px;border-top:1px solid var(--sf-line)}
.sfm .sfm-addr .sfm-ic{color:var(--sf-brand);flex:none}
.sfm .sfm-hours{padding:14px 16px;border-top:1px solid var(--sf-line);display:flex;align-items:center;gap:9px;font-size:13px}
.sfm .sfm-hours .sfm-ok{color:var(--sf-ok);font-weight:700}

.sfm .sfm-cart{padding:18px}
.sfm .sfm-cart h3{font-size:17px;margin-bottom:12px}
.sfm .sfm-cart .sfm-empty{color:var(--sf-muted);font-size:13px;text-align:center;padding:18px 0}
.sfm .sfm-rows{display:flex;flex-direction:column;gap:9px;margin-bottom:12px}
.sfm .sfm-crow{display:flex;justify-content:space-between;font-size:13.5px;gap:10px}
.sfm .sfm-crow .sfm-q{color:var(--sf-muted)}
.sfm .sfm-sum{display:flex;justify-content:space-between;align-items:center;border-top:1px dashed var(--sf-line);padding-top:12px;margin-bottom:12px}
.sfm .sfm-sum .sfm-t{font-family:"Space Grotesk";font-weight:700;font-size:19px}
.sfm .sfm-checkout{width:100%;border:none;cursor:pointer;border-radius:12px;padding:13px;font:650 14.5px Inter;background:var(--sf-brand);color:#fff}
.sfm .sfm-checkout:disabled{opacity:.5;cursor:default}

.sfm .sfm-footer{width:100vw;margin-left:calc(50% - 50vw);margin-top:20px;background:var(--sf-ink);color:#EBE3D8}
.sfm .sfm-footer .sfm-fwrap{max-width:1140px;margin:0 auto;padding:40px 24px 20px;display:grid;grid-template-columns:1.4fr 1fr 1.2fr;gap:32px}
@media(max-width:720px){.sfm .sfm-footer .sfm-fwrap{grid-template-columns:1fr;gap:24px}}
.sfm .sfm-footer h4{font-family:"Space Grotesk",Inter,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#B5A693;margin:0 0 12px}
.sfm .sfm-fbrand{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.sfm .sfm-flogo{width:48px;height:48px;border-radius:12px;overflow:hidden;flex:none;background:#2A221B;display:grid;place-items:center;font-family:"Space Grotesk";font-weight:700;color:var(--sf-brand)}
.sfm .sfm-flogo img{width:100%;height:100%;object-fit:cover}
.sfm .sfm-fname{font-family:"Space Grotesk";font-weight:700;font-size:18px;color:#fff}
.sfm .sfm-fdesc{color:#B5A693;font-size:13px;line-height:1.6;max-width:34ch}
.sfm .sfm-flinks{display:flex;flex-direction:column;gap:8px}
.sfm .sfm-flinks button{background:none;border:none;color:#EBE3D8;font:400 14px Inter;cursor:pointer;text-align:left;padding:0}
.sfm .sfm-flinks button:hover{color:var(--sf-brand)}
.sfm .sfm-finfo{display:flex;flex-direction:column;gap:10px;font-size:13.5px;color:#D8CFC2}
.sfm .sfm-finfo a{color:#D8CFC2;text-decoration:none}
.sfm .sfm-finfo a:hover{color:#fff}
.sfm .sfm-frow{display:flex;gap:9px;align-items:flex-start}
.sfm .sfm-fic{flex:none}
.sfm .sfm-fbar{border-top:1px solid #342A21}
.sfm .sfm-fbin{max-width:1140px;margin:0 auto;padding:16px 24px;display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;font-size:12.5px;color:#9A8C7B}

.sfm .sfm-acct{flex:none;position:relative}
.sfm .sfm-signin{border:none;cursor:pointer;background:var(--sf-brand);color:#fff;border-radius:12px;padding:11px 20px;font:650 14px Inter;display:inline-flex;align-items:center;gap:8px;white-space:nowrap}
.sfm .sfm-acctbtn{border:1px solid var(--sf-line);cursor:pointer;background:var(--sf-surface);color:var(--sf-ink);border-radius:999px;padding:7px 14px 7px 7px;font:600 14px Inter;display:inline-flex;align-items:center;gap:9px}
.sfm .sfm-avatar{width:30px;height:30px;border-radius:50%;background:var(--sf-brand);color:#fff;display:grid;place-items:center;font:700 13px Inter;flex:none}
.sfm .sfm-acctname{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sfm .sfm-caret{color:var(--sf-muted);font-size:11px}
.sfm .sfm-acctback{position:fixed;inset:0;z-index:40}
.sfm .sfm-acctmenu{position:absolute;right:0;top:calc(100% + 8px);z-index:41;background:var(--sf-surface);border:1px solid var(--sf-line);border-radius:14px;box-shadow:var(--sf-shadow);padding:6px;min-width:214px;display:flex;flex-direction:column}
.sfm .sfm-acctmenu a,.sfm .sfm-acctmenu button{display:flex;align-items:center;gap:10px;text-decoration:none;border:none;background:none;cursor:pointer;color:var(--sf-ink);font:550 14px Inter;text-align:left;padding:10px 12px;border-radius:9px;width:100%}
.sfm .sfm-acctmenu a:hover,.sfm .sfm-acctmenu button:hover{background:var(--sf-surface2)}
.sfm .sfm-acctmenu .sfm-signout{border-top:1px solid var(--sf-line);margin-top:4px;color:var(--sf-muted);font-weight:600}
`;

function StorefrontMenu({
  profile,
  categories = [],
  menuItems = [],
  design = {},
  currency = '',
  isStoreOpen = true,
  hoursText = '',
  cart = [],
  deliveryZones = [],
  onOpenItem,
  onOpenCheckout,
  previewMode = false,
  user,
  vendorId = '',
}) {
  const brand = design.primary_color || '#C2410C';
  const [sfDistance, setSfDistance] = useState(null);
  const [sfLocating, setSfLocating] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const vendorQs = vendorId ? `?vendor=${vendorId}` : '';
  const acctName = user?.full_name || user?.customer_name || user?.name || user?.email || 'My account';
  const acctInitial = (acctName || 'A').trim().charAt(0).toUpperCase();
  const signIn = () => { if (!previewMode) base44.auth.redirectToLogin(`${window.location.pathname}${window.location.search}`); };
  const signOut = () => { if (!previewMode) base44.auth.logout(`${window.location.pathname}${window.location.search}`); };

  const headerVideo = design.header_video_enabled && design.header_video_url ? design.header_video_url : '';
  const headerImage = design.header_video_poster || profile?.vendor_header_bg_image || '';
  const logo = profile?.vendor_logo_url || '';
  const storeName = profile?.vendor_store_name || 'Our Menu';
  const address = profile?.vendor_location?.address || '';
  const orderTypes = Array.isArray(profile?.vendor_order_types) ? profile.vendor_order_types : [];
  const phone = profile?.customer_phone || profile?.vendor_phone || profile?.vendor_whatsapp || '';

  const sfFmt = (n) => `${currency ? currency + ' ' : ''}${(Math.round(Number(n) || 0)).toLocaleString()}`;
  const sfUnitPrice = (item) => {
    let b = Number(item.base_price) || 0;
    if (item.has_discount && Number(item.discount_value) > 0) {
      b = item.discount_type === 'percentage' ? b - (b * item.discount_value) / 100 : b - item.discount_value;
      b = Math.max(0, b);
    }
    return b;
  };
  const sfHasSizes = (item) => Array.isArray(item.size_variations) && item.size_variations.some((s) => s && s.name);

  const sfSections = useMemo(() => {
    const visible = (menuItems || []).filter((i) => i && i.is_available !== false);
    const list = (categories || [])
      .map((c) => ({ id: c.id, name: c.name, items: visible.filter((i) => i.category_id === c.id) }))
      .filter((s) => s.items.length);
    const loose = visible.filter((i) => !categories.some((c) => c.id === i.category_id));
    if (loose.length) list.push({ id: 'more', name: 'More', items: loose });
    return list;
  }, [categories, menuItems]);

  const sfCartCount = cart.reduce((s, l) => s + (l.quantity || 0), 0);
  const sfCartTotal = cart.reduce((s, l) => s + (l.total || 0), 0);

  const sfJump = (id, btn) => {
    try {
      const nav = btn && btn.parentNode;
      if (nav) nav.querySelectorAll('button').forEach((b) => b.classList.remove('sfm-on'));
      if (btn) btn.classList.add('sfm-on');
    } catch (e) { /* noop */ }
    const el = document.getElementById(`sfm-cat-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const sfLocate = () => {
    const loc = profile?.vendor_location || {};
    if (typeof loc.lat !== 'number' || typeof loc.lng !== 'number' || !navigator.geolocation) return;
    setSfLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const km = calculateDistance(loc.lat, loc.lng, pos.coords.latitude, pos.coords.longitude);
        setSfDistance(km);
        setSfLocating(false);
      },
      () => setSfLocating(false),
      { timeout: 8000 },
    );
  };

  const sfEtaMin = sfDistance != null ? Math.max(4, Math.round((sfDistance * 1.3) / 0.42)) : 0;

  return (
    <div className="sfm" style={{ '--sf-brand': brand, '--sf-bg': design.background_color || '#F6F1EA' }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&display=swap" />
      <style>{SFM_CSS}</style>

      {/* HERO */}
      <div className="sfm-hero">
        {headerVideo ? (
          <video src={headerVideo} autoPlay loop muted playsInline poster={headerImage || undefined} />
        ) : headerImage ? (
          <div className="sfm-img" style={{ backgroundImage: `url(${headerImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
        ) : (
          <div className="sfm-grad" />
        )}
        <div className="sfm-scrim" />
      </div>

      <div className="sfm-wrap">
        {/* STORE HEAD */}
        <div className="sfm-head">
          <div className="sfm-logo">
            {logo ? <img src={logo} alt={storeName} /> : <span className="sfm-mono">{storeName.slice(0, 2).toUpperCase()}</span>}
          </div>
          <div className="sfm-who">
            <h1>{storeName}</h1>
            {profile?.vendor_description ? <div className="sfm-tags">{profile.vendor_description}</div> : null}
            <div className="sfm-chips">
              <span className={isStoreOpen ? 'sfm-chip sfm-open' : 'sfm-chip sfm-closed'}>{isStoreOpen ? '🟢 Open now' : '🔴 Closed'}</span>
              {hoursText ? <span className="sfm-chip">🕑 {hoursText}</span> : null}
              {orderTypes.length ? <span className="sfm-chip">🛵 {orderTypes.map((t) => (t === 'pickup' ? 'Pickup' : t === 'delivery' ? 'Delivery' : t)).join(' & ')}</span> : null}
            </div>
          </div>
          <div className="sfm-acct">
            {user ? (
              <>
                <button type="button" className="sfm-acctbtn" onClick={() => setAcctOpen((o) => !o)}>
                  <span className="sfm-avatar">{acctInitial}</span>
                  <span className="sfm-acctname">{acctName}</span>
                  <span className="sfm-caret">▾</span>
                </button>
                {acctOpen ? (
                  <>
                    <div className="sfm-acctback" onClick={() => setAcctOpen(false)} />
                    <div className="sfm-acctmenu">
                      <Link to={`/CustomerLoyalty${vendorQs}`} onClick={() => setAcctOpen(false)}>⭐ Rewards &amp; points</Link>
                      <Link to={`/CustomerOrderHistory${vendorQs}`} onClick={() => setAcctOpen(false)}>🧾 My orders</Link>
                      <button type="button" onClick={() => { setGiftOpen(true); setAcctOpen(false); }}>🎁 Gift cards</button>
                      <Link to={`/CustomerProfile${vendorQs}`} onClick={() => setAcctOpen(false)}>👤 My profile</Link>
                      <button type="button" className="sfm-signout" onClick={signOut}>Sign out</button>
                    </div>
                  </>
                ) : null}
              </>
            ) : (
              <button type="button" className="sfm-signin" onClick={signIn}>Sign in</button>
            )}
          </div>
        </div>

        {/* MAIN + ASIDE */}
        <div className="sfm-layout">
          <main>
            <div className="sfm-pillslot">
              <OrderTypeSelector orderTypes={profile?.vendor_order_types} scheduleEnabled={profile?.scheduled_orders_enabled !== false} size="md" />
            </div>

            <div className="sfm-catnav">
              {sfSections.map((s, i) => (
                <button key={s.id} type="button" className={i === 0 ? 'sfm-on' : ''} onClick={(e) => sfJump(s.id, e.currentTarget)}>{s.name}</button>
              ))}
            </div>

            {sfSections.map((section) => (
              <section key={section.id} id={`sfm-cat-${section.id}`} className="sfm-sec">
                <h3>{section.name} <span className="sfm-count">{section.items.length}</span></h3>
                <div className="sfm-items">
                  {section.items.map((item) => {
                    const price = sfUnitPrice(item);
                    const discounted = item.has_discount && price < (Number(item.base_price) || 0);
                    return (
                      <div key={item.id} className="sfm-item" onClick={() => onOpenItem && onOpenItem(item)}>
                        <div className="sfm-thumb">{item.image_url ? <img src={item.image_url} alt={item.name} /> : '🍽️'}</div>
                        <div className="sfm-body">
                          <h4>{item.name}{discounted ? <span className="sfm-disc">OFF</span> : null}</h4>
                          {item.description ? <p className="sfm-desc">{item.description}</p> : null}
                          <div className="sfm-foot">
                            <div className="sfm-price">{sfHasSizes(item) ? 'from ' : ''}{sfFmt(price)}{discounted ? <small>{sfFmt(item.base_price)}</small> : null}</div>
                            <button type="button" className="sfm-add" onClick={(e) => { e.stopPropagation(); onOpenItem && onOpenItem(item); }}>＋ Add</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {sfSections.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '60px 0', color: 'var(--sf-muted)' }}>The menu is being updated — please check back soon.</p>
            ) : null}
          </main>

          {/* SIDEBAR */}
          <aside className="sfm-aside">
            <div className="sfm-card">
              <div className="sfm-mapwrap">
                <ShowcaseDeliveryMap profile={profile} zones={deliveryZones} />
              </div>
              <div className="sfm-distbar">
                <div className="sfm-d">
                  <div className="sfm-big">{sfDistance != null ? `${sfDistance.toFixed(1)} km away · ~${sfEtaMin} min` : 'See your distance'}</div>
                  <div className="sfm-sub">Road ETA via OpenStreetMap</div>
                </div>
                <button type="button" className="sfm-locbtn" onClick={sfLocate}>📍 {sfLocating ? 'Locating…' : 'Locate me'}</button>
              </div>
              {address ? <div className="sfm-addr"><span className="sfm-ic">📍</span><span>{address}</span></div> : null}
              {hoursText ? <div className="sfm-hours"><span>🕑</span><span><span className={isStoreOpen ? 'sfm-ok' : ''}>{isStoreOpen ? 'Open' : 'Closed'}</span> · {hoursText}</span></div> : null}
            </div>

            <div className="sfm-card sfm-cart">
              <h3>Your order</h3>
              {sfCartCount === 0 ? (
                <div className="sfm-empty">Your cart is empty — add something tasty.</div>
              ) : (
                <>
                  <div className="sfm-rows">
                    {cart.map((line, idx) => (
                      <div key={idx} className="sfm-crow"><span><span className="sfm-q">{line.quantity}× </span>{line.name}</span><span>{sfFmt(line.total)}</span></div>
                    ))}
                  </div>
                  <div className="sfm-sum"><span style={{ color: 'var(--sf-muted)' }}>Subtotal</span><span className="sfm-t">{sfFmt(sfCartTotal)}</span></div>
                </>
              )}
              <button type="button" className="sfm-checkout" disabled={sfCartCount === 0} onClick={() => onOpenCheckout && onOpenCheckout()}>
                Go to checkout{sfCartCount > 0 ? ` · ${sfCartCount}` : ''}
              </button>
            </div>
          </aside>
        </div>
      </div>

      <footer className="sfm-footer">
        <div className="sfm-fwrap">
          <div>
            <div className="sfm-fbrand">
              <div className="sfm-flogo">{logo ? <img src={logo} alt={storeName} /> : storeName.slice(0, 2).toUpperCase()}</div>
              <div className="sfm-fname">{storeName}</div>
            </div>
            <p className="sfm-fdesc">{profile?.vendor_description || 'Order online for pickup or delivery — fresh and fast.'}</p>
          </div>
          {sfSections.length ? (
            <div>
              <h4>Menu</h4>
              <div className="sfm-flinks">
                {sfSections.slice(0, 6).map((s) => (
                  <button key={s.id} type="button" onClick={() => sfJump(s.id)}>{s.name}</button>
                ))}
              </div>
            </div>
          ) : null}
          <div>
            <h4>Visit &amp; contact</h4>
            <div className="sfm-finfo">
              {address ? <div className="sfm-frow"><span className="sfm-fic">📍</span><span>{address}</span></div> : null}
              {phone ? <div className="sfm-frow"><span className="sfm-fic">📞</span><a href={`tel:${phone}`}>{phone}</a></div> : null}
              {hoursText ? <div className="sfm-frow"><span className="sfm-fic">🕑</span><span>{hoursText}</span></div> : null}
              {orderTypes.length ? <div className="sfm-frow"><span className="sfm-fic">🛵</span><span>{orderTypes.map((t) => (t === 'pickup' ? 'Pickup' : t === 'delivery' ? 'Delivery' : t)).join(' · ')}</span></div> : null}
            </div>
          </div>
        </div>
        <div className="sfm-fbar">
          <div className="sfm-fbin">
            <span>© {new Date().getFullYear()} {storeName}. All rights reserved.</span>
            <span>Powered by OrderFlow</span>
          </div>
        </div>
      </footer>

      <GiftCardBalanceDialog open={giftOpen} onOpenChange={setGiftOpen} vendorId={vendorId} />
    </div>
  );
}

export default function WebMenu({ previewMode, previewData } = {}) {
  const [searchParams] = useSearchParams();
  const vendorIdFromQuery = searchParams.get('vendor');
  const slugFromQuery = searchParams.get('slug');
  const subdomain = useMemo(() => getSubdomainFromHostname(), []);
  const customDomain = useMemo(() => getCustomDomain(), []);

  const [cart, setCart] = useState([]);
  // Phone-width detection: the Drill-In layout variant is a mobile-only flow,
  // so the live web menu switches to it only on phone viewports (< 768px — the
  // same threshold as the shared use-mobile hook and Tailwind's md). Desktop
  // and tablet visitors keep the classic single-page web menu.
  // In previewMode the web surface is always the standard layout: the Design
  // Studio mounts WebMenu only for its tablet/desktop previews (the mobile
  // preview uses CustomerMenu), so the drill-in flow is previewed on the
  // Mobile device toggle regardless of the builder's window width.
  const [isMobileViewport, setIsMobileViewport] = useState(() => detectPhoneViewport(previewMode));
  useEffect(() => {
    if (previewMode) return undefined;
    const onResize = () => setIsMobileViewport(detectPhoneViewport(previewMode));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [previewMode]);
  const [orderType, setOrderType] = useState('pickup');
  const [advanceMode, setAdvanceMode] = useState(false);
  const [activeCategory, setActiveCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCheckout, setShowCheckout] = useState(false);
  // A manual pay-by-transfer order is not paid when it is placed — the customer
  // gets the transfer screen (vendor details, exact amount, copyable order
  // number) and the restaurant verifies the money in Pending Payments.
  const [manualPayOrder, setManualPayOrder] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showTableBooking, setShowTableBooking] = useState(false);
  const [customerLocation, setCustomerLocation] = useState(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [distance, setDistance] = useState(null);
  const [orderForm, setOrderForm] = useState({ customer_name: '', customer_phone: '', customer_address: '', notes: '', payment_method: 'cash', is_scheduled: false, scheduled_for: null, pickup_time: null, delivery_location: null });
  // The signed-in customer (null for guests). Only ever used to pre-fill the
  // checkout form and to save their own details after an order — ordering
  // itself is unchanged and guests still type everything in.
  const customerUser = useCheckoutPrefill(setOrderForm);
  const [appliedGiftCard, setAppliedGiftCard] = useState(null);
  const [deliveryZones, setDeliveryZones] = useState([]);

  // A ?vendor= value may be a real vendor id (24-char Mongo ObjectId OR a UUID)
  // or a vendor slug. Distinguish so a slug isn't sent as a vendor_id (which
  // would 404 in getPublicMenu).
  const ID_PATTERN = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  const vendorParamIsId = vendorIdFromQuery && ID_PATTERN.test(vendorIdFromQuery);
  const vendorSlugFromParam = vendorIdFromQuery && !vendorParamIsId ? vendorIdFromQuery : null;

  // Resolve custom domain → vendor_id (cached, only fires when a custom domain is detected)
  const { data: domainResolution } = useQuery({
    queryKey: ['domain-resolution', customDomain],
    queryFn: async () => {
      const res = await base44.functions.invoke('resolveVendorDomain', { domain: customDomain });
      return res.data;
    },
    enabled: !previewMode && !!customDomain && !vendorIdFromQuery,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const resolvedVendorId = (vendorIdFromQuery && vendorParamIsId) ? vendorIdFromQuery : (domainResolution?.vendor_id || null);
  const effectiveSlug = subdomain || slugFromQuery || vendorSlugFromParam || null;

  // Single server-cached request — bundles profile + categories + menu items
  // Backend caches for 2 min, so 500 simultaneous visitors = 1 DB read per cache window
  const { data: menuData, isLoading: menuLoading } = useQuery({
    queryKey: ['public-menu', resolvedVendorId || effectiveSlug],
    queryFn: async () => {
      const payload = resolvedVendorId
        ? { vendor_id: resolvedVendorId }
        : { vendor_slug: effectiveSlug };
      const res = await base44.functions.invoke('getPublicMenu', payload);
      return res.data;
    },
    enabled: !previewMode && (!!resolvedVendorId || !!effectiveSlug),
    staleTime: 2 * 60 * 1000,
  });

  const profile = previewMode ? (previewData?.profile || null) : (menuData?.profile || null);
  const categories = previewMode ? (previewData?.categories || []) : (menuData?.categories || []);
  const menuItems = previewMode ? (previewData?.menuItems || []) : (menuData?.menuItems || []);
  // Popular Items ids for the Drill-In home (server-side aggregation).
  const popularItemIds = previewMode ? (previewData?.popular_item_ids || []) : (menuData?.popular_item_ids || []);
  // Banner carousel data (parity with mobile CustomerMenu). Declared here,
  // before the early returns below, so the useMemo is an unconditional hook.
  const activeBanners = useMemo(() => (profile?.vendor_banners || []).filter(b => b.is_active), [profile]);
  const vendorId = profile?.vendor_id || resolvedVendorId || null;
  // A "Reorder" from the customer's profile hands its lines over here once.
  usePendingReorder(vendorId, setCart);
  // Linked-branch selection state. Declared with the other hooks, above the
  // loading / not-found early returns below, so the hook order never changes
  // between renders (the picker itself is gated further down, where design
  // config is resolved).
  const branchBypass = searchParams.get(BRANCH_BYPASS_PARAM) === '1';
  const [branchPicked, setBranchPicked] = useState(() => branchBypass || isBranchPicked(vendorId));
  useEffect(() => {
    if (branchBypass && vendorId) markBranchPicked(vendorId);
  }, [branchBypass, vendorId]);
  const isPreviewMode = profile?.is_preview_mode === true;
  const isUnclaimed = profile?.claim_status === 'unclaimed';
  const orderingDisabled = isPreviewMode || isUnclaimed;

  // Live delivery-area check for the address in the form: known coordinates are
  // used directly, a typed address is forward-geocoded. Out of area, delivery is
  // impossible and pickup / scheduled orders must be prepaid.
  const deliveryArea = useDeliveryAreaCheck({
    profile,
    zones: deliveryZones,
    address: orderForm.customer_address,
    location: orderForm.delivery_location || customerLocation,
  });
  const outsideDeliveryArea = deliveryArea.outsideArea;
  // Delivery disappears from every order-type control for this address.
  const offeredOrderTypes = (profile?.vendor_order_types || [])
    .filter((t) => t !== 'delivery' || !outsideDeliveryArea);
  useEffect(() => {
    if (outsideDeliveryArea && orderType === 'delivery') setOrderType('pickup');
  }, [outsideDeliveryArea, orderType]);

  // ── Availability scheduling ──
  // Live re-evaluation: a 60s ticker so an item goes unavailable at 11:00 for a
  // customer who loaded the page at 10:55, without a reload. When a scheduled
  // time is chosen, availability is evaluated against that time instead.
  const schedules = previewMode ? (previewData?.schedules || []) : (menuData?.schedules || []);
  const schedById = useMemo(() => {
    const m = new Map();
    for (const s of schedules) m.set(s.id, s);
    return m;
  }, [schedules]);
  const catById = useMemo(() => {
    const m = new Map();
    for (const c of categories) m.set(c.id, c);
    return m;
  }, [categories]);
  const pausedUntilMs = profile?.orders_paused_until ? new Date(profile.orders_paused_until).getTime() : null;
  const scheduledForMs = orderForm.scheduled_for ? new Date(orderForm.scheduled_for).getTime() : null;
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const availMap = useMemo(() => {
    const tz = profile?.vendor_timezone || 'UTC';
    const operatingHours = profile?.vendor_operating_hours;
    const m = new Map();
    for (const item of menuItems) {
      const category = catById.get(item.category_id) || null;
      const scheduleItem = item.schedule_id ? schedById.get(item.schedule_id) : null;
      const scheduleCat = category?.schedule_id ? schedById.get(category.schedule_id) : null;
      m.set(item.id, evaluateAvailability({ item, category, scheduleItem, scheduleCat, tz, operatingHours, pausedUntilMs, nowMs: nowTick, scheduledForMs }));
    }
    return m;
  }, [menuItems, catById, schedById, profile, pausedUntilMs, nowTick, scheduledForMs]);

  // Items hidden by a 'hide' schedule are removed entirely; others stay (greyed).
  const displayMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      const r = availMap.get(item.id);
      if (!r) return true;
      if (!r.available && r.behavior === 'hide') return false;
      return true;
    });
  }, [menuItems, availMap]);

  const isItemOrderable = useCallback((item) => {
    const r = availMap.get(item.id);
    return r ? r.orderable : true;
  }, [availMap]);

  // SEO: only claimed, published vendors on their own custom domain are indexable.
  useVendorRobotsMeta({ profile, vendorId, enabled: !previewMode });
  // Per-vendor head metadata (title, description, OG/Twitter, canonical,
  // apple-mobile-web-app-title) so each restaurant's menu carries its own name.
  useVendorHeadMeta({ profile, vendorId, enabled: !previewMode });

  useEffect(() => {
    if (categories.length > 0 && !activeCategory) setActiveCategory(categories[0].id);
  }, [categories]);

  useEffect(() => {
    if (previewMode) return;
    let resolved = false;
    const applyCoords = (lat, lng) => { if (!resolved) { resolved = true; setCustomerLocation({ lat, lng }); } };
    const fallbackIPLocation = async () => {
      try {
        const res = await fetch('https://ipapi.co/json/');
        const data = await res.json();
        if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          applyCoords(data.latitude, data.longitude);
        }
      } catch { /* IP fallback is best-effort */ }
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => applyCoords(pos.coords.latitude, pos.coords.longitude),
        () => { if (!resolved) fallbackIPLocation(); },
        { timeout: 8000, enableHighAccuracy: false }
      );
    } else {
      fallbackIPLocation();
    }
  }, []);

  // Multi-zone delivery: fetch the vendor's active named zones. When any exist
  // they replace the legacy delivery fee (mirrors the server pricing engine and
  // the CustomerMenu preview).
  // Shared react-query hook — dedupes with CustomerMenu's identical fetch when
  // CustomerMenu is mounted inside this page (phone-width web visitors).
  const { data: fetchedZones } = useActiveDeliveryZones(vendorId, !!vendorId);
  useEffect(() => {
    setDeliveryZones(fetchedZones || []);
  }, [fetchedZones]);

  useEffect(() => {
    if (profile?.vendor_location?.lat && customerLocation) {
      const d = calculateDistance(profile.vendor_location.lat, profile.vendor_location.lng, customerLocation.lat, customerLocation.lng);
      setDistance(d);
    }
  }, [profile, customerLocation]);

  const handleGetLocation = () => {
    if (!navigator.geolocation) return;
    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(pos => {
      setCustomerLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setGettingLocation(false);
    }, () => setGettingLocation(false));
  };

  const estimatedTime = distance ? Math.round(distance * 4 + 10) : 17;

  const currency = profile?.vendor_currency || 'USD';

  const addToCart = (item, variation = null, customizations = [], qty = 1) => {
    // An unclaimed listing can be browsed, never ordered from.
    if (isUnclaimed) { toast.info(UNCLAIMED_ORDERING_MESSAGE); return; }
    // Availability: never let an unorderable item into the cart. A pre-order
    // item is only orderable when a scheduled time inside its window is chosen.
    const avail = availMap.get(item.id);
    if (avail && !avail.orderable && !(avail.behavior === 'preorder' && orderForm.is_scheduled)) {
      toast.info(`${item.name} — ${avail.reason}.`);
      return;
    }
    // Compute base price with discount applied
    let unitPrice = item.base_price;
    if (item.has_discount && item.discount_value > 0) {
      if (item.discount_type === 'percentage') {
        unitPrice = unitPrice * (1 - item.discount_value / 100);
      } else {
        unitPrice = unitPrice - item.discount_value;
      }
      unitPrice = Math.max(0, unitPrice);
    }
    // Add variation price adjustment
    const variationPrice = variation?.price_adjustment !== undefined ? variation.price_adjustment : (variation?.price || 0);
    unitPrice += variationPrice;
    // Add customization / add-on price adjustments
    const customizationPrice = customizations.reduce((sum, c) => sum + (c.price_adjustment || c.price || 0), 0);
    unitPrice += customizationPrice;
    unitPrice = Math.max(0, unitPrice);

    const cartId = `${item.id}-${variation?.name || ''}-${customizations.map(c => c.name).join(',')}`;
    setCart(prev => {
      const existing = prev.find(c => c.id === cartId);
      if (existing) {
        return prev.map(c => c.id === cartId ? { ...c, quantity: c.quantity + qty, total: unitPrice * (c.quantity + qty) } : c);
      }
      return [...prev, {
        id: cartId,
        item_id: item.id,
        name: item.name,
        base_price: unitPrice,
        quantity: qty,
        total: unitPrice * qty,
        variation: variation?.name || null,
        addons: customizations.filter(c => c.price !== undefined),
        customizations
      }];
    });
    setSelectedItem(null);
    toast.success(`${item.name} added to cart`);
  };

  const updateQuantity = (cartId, change) => {
    setCart(prev => prev.map(c => {
      if (c.id !== cartId) return c;
      const qty = Math.max(0, c.quantity + change);
      return qty === 0 ? null : { ...c, quantity: qty, total: c.base_price * qty };
    }).filter(Boolean));
  };

  const removeFromCart = (cartId) => setCart(prev => prev.filter(c => c.id !== cartId));

  const calculateSubtotal = () => cart.reduce((s, i) => s + i.total, 0);
  const calculateDeliveryFee = useCallback(() => {
    if (orderType !== 'delivery') return 0;
    const subtotal = calculateSubtotal();
    // Multi-zone: cheapest matching zone fee wins (mirrors the server engine).
    const activeZones = deliveryZones.filter((z) => z && z.is_active !== false);
    if (activeZones.length > 0 && customerLocation) {
      const matched = activeZones.filter((z) => {
        if (z.zone_type === 'polygon') {
          return (z.polygon?.length || 0) >= 3 && isPointInPolygon([customerLocation.lat, customerLocation.lng], z.polygon);
        }
        const cLat = typeof z.center_lat === 'number' ? z.center_lat : profile?.vendor_location?.lat;
        const cLng = typeof z.center_lng === 'number' ? z.center_lng : profile?.vendor_location?.lng;
        return calculateDistance(cLat, cLng, customerLocation.lat, customerLocation.lng) <= (z.radius_km || 5);
      });
      if (matched.length > 0) {
        const zoneFee = (z) => {
          let fee = (z.base_fee || 0) + (z.per_km_rate || 0) * (distance || 0);
          if (typeof z.min_fee === 'number') fee = Math.max(fee, z.min_fee);
          if (typeof z.max_fee === 'number') fee = Math.min(fee, z.max_fee);
          if (typeof z.free_delivery_over === 'number' && subtotal >= z.free_delivery_over) fee = 0;
          return Math.max(0, fee);
        };
        return Math.min(...matched.map(zoneFee));
      }
    }
    const cfg = profile?.vendor_delivery_config;
    if (!cfg || cfg.type === 'none') return 0;
    if (cfg.type === 'fixed') return cfg.fixed_amount || 0;
    if (cfg.type === 'free_on_minimum') return subtotal >= (cfg.minimum_order || 0) ? 0 : (cfg.fixed_amount || 0);
    return 0;
  }, [orderType, profile, cart, deliveryZones, customerLocation, distance]);
  // WEB DISCOUNT: none — item discounts are already inside the subtotal and web checkout has no coupon; the gift card is applied AFTER tax as a payment, never through this discount argument.
  // Sales tax follows the store's tax authority for the chosen payment method
  // (PRA: 8% digital, 16% cash/COD) — the same resolver the server charges with,
  // so the cart, the checkout and the printed bill always agree.
  const calculateTax = useCallback(() => taxAmountFor(calculateSubtotal(), 0, vendorTaxFor(profile, orderForm.payment_method).rate), [profile, cart, orderForm.payment_method]);
  const calculateTotal = useCallback(() => {
    const raw = calculateSubtotal() + calculateDeliveryFee() + calculateTax() + (profile?.vendor_packaging_fee || 0);
    return raw;
  }, [cart, profile, orderType, orderForm.payment_method]);
  const calculateGiftCardDiscount = useCallback(() => {
    if (!appliedGiftCard) return 0;
    return Math.min(appliedGiftCard.amount, calculateTotal());
  }, [appliedGiftCard, cart, profile, orderType]);
  const calculateFinalTotal = useCallback(() => Math.max(0, calculateTotal() - calculateGiftCardDiscount()), [calculateTotal, calculateGiftCardDiscount]);

  // Get customer FCM token silently for order status notifications
  const getCustomerFCMToken = async () => {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) return null;
      // Request permission (non-blocking — if denied, we just skip)
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return null;

      const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
      const { getMessaging, getToken, isSupported } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js');

      const supported = await isSupported();
      if (!supported) return null;

      const configRes = await base44.functions.invoke('getFirebaseConfig', {});
      const firebaseConfig = configRes.data;

      // Narrow scope keeps the FCM worker from racing the install worker at "/".
      const FCM_SW_PATH = '/firebase-messaging-sw.js';
      const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
      let swReg = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
      if (!swReg) swReg = await navigator.serviceWorker.register(FCM_SW_PATH, { scope: FCM_SW_SCOPE });

      await new Promise((resolve) => {
        if (swReg.active) { resolve(); return; }
        const sw = swReg.installing || swReg.waiting;
        if (sw) {
          sw.addEventListener('statechange', function handler() {
            if (sw.state === 'activated') { sw.removeEventListener('statechange', handler); resolve(); }
          });
        } else { resolve(); }
      });

      if (swReg.active) swReg.active.postMessage({ type: 'FIREBASE_CONFIG', config: firebaseConfig });

      const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      const messaging = getMessaging(app);
      const token = await getToken(messaging, { vapidKey: firebaseConfig.vapidKey, serviceWorkerRegistration: swReg });
      return token || null;
    } catch {
      return null;
    }
  };

  // The blank tab claimed by the tap, waiting for the order to be saved.
  const waTabRef = useRef(null);

  const realPlaceOrderMutation = useMutation({
    mutationFn: async (data) => {
      // NOTE: the FCM push-token request is intentionally NOT awaited here. It
      // used to run before createOrder with no timeout and could hang forever
      // (a service worker that never reached 'activated'), leaving "Placing…"
      // stuck with no feedback. It is now fired in the background AFTER the
      // order succeeds (see onSuccess) — ordering never waits on FCM.

      // Server-side source of truth: reject any item outside its window before
      // the order is ever created. Money never moves for an unorderable item.
      try {
        const vr = await base44.functions.invoke('validateOrderAvailability', {
          vendor_id: vendorId,
          items: cart.map(i => ({ menu_item_id: i.item_id, name: i.name })),
          scheduled_for: orderForm.scheduled_for || null,
        });
        const v = vr.data;
        if (v && !v.valid && Array.isArray(v.blocked) && v.blocked.length) {
          const names = v.blocked.map(b => b.name).join(', ');
          toast.error(`No longer available: ${names}. Removed from your cart — please review and retry.`);
          const blockedIds = new Set(v.blocked.map(b => b.menu_item_id));
          setCart(prev => prev.filter(ci => !blockedIds.has(ci.item_id)));
          throw new Error('Cart contains unavailable items');
        }
      } catch (e) {
        if (String(e?.message || e).includes('unavailable items')) throw e;
        // If the validation call itself failed (network etc.), don't block the order.
      }

      // Choices only — totals are recomputed server-side from stored menu prices.
      const payload = {
        vendor_id: vendorId,
        source: detectWebSource(),
        referring_channel: referringChannelFromURL(),
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        customer_address: data.customer_address,
        delivery_location: data.delivery_location || customerLocation || null,
        order_type: orderType,
        is_scheduled: advanceMode || orderForm.is_scheduled,
        scheduled_for: orderForm.scheduled_for || null,
        pickup_time: orderForm.pickup_time || null,
        items: cart.map(i => ({
          menu_item_id: i.item_id,
          name: i.name,
          quantity: i.quantity,
          variation: i.variation || '',
          addons: (i.addons || []).map(a => a.name),
          customizations: (i.customizations || []).map(c => ({
            group: c.group || '',
            option: c.name,
            price_adjustment: c.price_adjustment || c.price || 0
          }))
        })),
        payment_method: data.payment_method,
        // Tip CHOICE only — the server recomputes the amount from the vendor's settings.
        tip_type: data.tip_type || 'none',
        tip_percent: data.tip_percent ?? null,
        tip_fixed: data.tip_fixed === '' ? null : (data.tip_fixed ?? null),
        notes: data.notes || ''
      };
      const res = await base44.functions.invoke('createOrder', payload);
      const createdOrder = res.data?.order;
      if (!createdOrder) throw new Error(orderErrorMessage(res));

      // Redeem gift card if applied. A failed redemption must NEVER pass
      // silently — the vendor would lose the money. Throwing here surfaces
      // the failure via the mutation's onError; the order was already placed,
      // so the message must say so explicitly (card not charged, balance due).
      if (appliedGiftCard && appliedGiftCard.amount > 0) {
        const gcRes = await base44.functions.invoke('redeemGiftCard', {
          code: appliedGiftCard.code,
          amount: appliedGiftCard.amount,
          order_id: createdOrder.id,
          order_number: createdOrder.order_number,
          customer_name: data.customer_name,
          notes: `Online order ${createdOrder.order_number}`,
          pin: appliedGiftCard.pin || undefined
        });
        if (gcRes?.data?.error) {
          throw new Error(
            `Order #${createdOrder.order_number} was placed, but the gift card could NOT be applied: ${gcRes.data.error} ` +
            `The card was not charged — please pay the balance directly with the restaurant.`
          );
        }
      }

      return createdOrder;
    },
    onSuccess: (order) => {
      setCart([]);
      setShowCheckout(false);
      setAppliedGiftCard(null);

      // Best-effort: request push-notification permission AFTER the order
      // succeeds. Never awaited, never blocks, failures swallowed — ordering
      // must never wait on FCM.
      getCustomerFCMToken().catch(() => {});

      // Keep the signed-in customer's own record current from the order they
      // just placed (name, phone, the address used). Best-effort: a failure
      // here must never read as a failed order.
      rememberCheckoutCustomer({
        name: order.customer_name,
        phone: order.customer_phone,
        address: order.customer_address,
        lat: order.delivery_location?.lat,
        lng: order.delivery_location?.lng,
      }).catch(() => {});

      // Manual transfer: no gateway confirms this money, so show the transfer
      // screen instead of the WhatsApp hand-off.
      if (isManualTransferMethod(order?.payment_method)) {
        discardWhatsAppTab(waTabRef.current);
        waTabRef.current = null;
        setManualPayOrder(order);
        return;
      }

      // PayFast: hand the browser straight to PayFast's hosted page. Only its
      // verified server callback can mark the order paid.
      if (String(order?.payment_method || '').toLowerCase() === 'payfast') {
        discardWhatsAppTab(waTabRef.current);
        waTabRef.current = null;
        startPayfastCheckout(order.id, order.customer_phone).catch((e) => {
          toast.error(invokeErrorMessage(e, 'Could not open the PayFast payment page. Please try again.'));
        });
        return;
      }

      // If vendor disabled WhatsApp ordering, just confirm the order was placed
      if (profile?.whatsapp_ordering_enabled === false) {
        discardWhatsAppTab(waTabRef.current);
        waTabRef.current = null;
        toast.success(`Order #${order.order_number} placed successfully! The restaurant will confirm your order shortly.`);
        return;
      }

      const currency = profile?.vendor_currency || 'USD';
      let msg = `*New Order!*\n📋 Order #${order.order_number}\n👤 ${order.customer_name}\n📞 ${order.customer_phone}\n`;
      if (order.customer_address) msg += `🏠 ${order.customer_address}\n`;
      if (order.delivery_location) {
        msg += `📍 Location: https://www.google.com/maps/search/?api=1&query=${order.delivery_location.lat},${order.delivery_location.lng}\n`;
      }
      msg += `\n*Items:*\n`;
      cart.forEach(i => { msg += `• ${i.quantity}x ${i.name} - ${currency} ${i.total.toFixed(2)}\n`; });
      msg += `\n*Total: ${currency} ${order.total_amount?.toFixed(2)}*\n💳 ${order.payment_method}\n✅ Please confirm!`;
      goToWhatsApp(waTabRef.current, buildWaUrl(profile?.vendor_whatsapp, msg));
      waTabRef.current = null;
      toast.success(`Order #${order.order_number} placed! Redirecting to WhatsApp...`);
    },
    onError: (error) => {
      console.error('❌ Order failed:', error);
      // The tap claimed a blank tab for WhatsApp — release it on failure.
      discardWhatsAppTab(waTabRef.current);
      waTabRef.current = null;
      toast.error(invokeErrorMessage(error));
    }
  });
  // In Design Studio preview, never place an order, open WhatsApp, or register
  // an FCM token — the stub toasts instead. Rendering is unchanged.
  const placeOrderMutation = previewMode
    ? { mutate: () => toast.info('Preview mode — ordering is disabled.'), isPending: false, mutateAsync: async () => {} }
    : {
        ...realPlaceOrderMutation,
        // Claim the WhatsApp tab synchronously inside the tap (iOS blocks a
        // window opened after the order-save await), then aim it on success.
        mutate: (vars, opts) => {
          waTabRef.current = claimWhatsAppTab();
          return realPlaceOrderMutation.mutate(vars, opts);
        },
      };

  // The transfer screen, rendered by every layout branch alongside the
  // checkout dialog (it shows nothing while no order is set).
  const manualPayNode = (
    <ManualTransferPayDialog
      open={!!manualPayOrder}
      order={manualPayOrder}
      profile={profile}
      onClose={() => setManualPayOrder(null)}
    />
  );

  const filteredItems = useMemo(() => {
    return displayMenuItems.filter(item => {
      const matchSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase()) || item.description?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchSearch;
    });
  }, [displayMenuItems, searchQuery]);

  const itemsByCategory = useMemo(() => {
    const map = {};
    categories.forEach(cat => {
      map[cat.id] = filteredItems.filter(i => i.category_id === cat.id);
    });
    return map;
  }, [filteredItems, categories]);

  // Real-time store open/closed based on vendor operating hours in the vendor's own timezone.
  // A vendor-initiated ordering pause (PublicVendorProfile.orders_paused_until) takes
  // precedence over operating hours — while paused, ordering is blocked even if the
  // store is otherwise open, so the Pause Ordering control on the dashboard/Order
  // Management is reflected on the customer-facing web menu.
  const storeStatus = (() => {
    const now = new Date();
    const pausedUntil = profile?.orders_paused_until ? new Date(profile.orders_paused_until) : null;
    if (pausedUntil && pausedUntil > now) {
      return { openNow: false, hoursText: 'Ordering paused' };
    }
    const tz = profile?.vendor_timezone || 'UTC';
    let dayName, hour, minute;
    try {
      const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
      const p = Object.fromEntries(fmt.formatToParts(now).map(x => [x.type, x.value]));
      dayName = (p.weekday || '').toLowerCase();
      hour = parseInt(p.hour, 10); if (hour === 24) hour = 0;
      minute = parseInt(p.minute, 10);
    } catch {
      dayName = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][now.getDay()];
      hour = now.getHours(); minute = now.getMinutes();
    }
    // A day may hold several blocks (lunch, then dinner).
    const windows = dayWindows(profile?.vendor_operating_hours?.[dayName]);
    if (!windows.length) return { openNow: false, hoursText: 'Closed today' };
    const cur = hour * 60 + (minute || 0);
    const openNow = isWithinWindows(windows, cur);
    const hoursText = `Open ${windows.map((w) => `${w.open} - ${w.close}`).join(', ')}`;
    return { openNow, hoursText };
  })();
  const isStoreOpen = storeStatus.openNow;

  // Load the vendor's chosen Google Font for the live web menu (no-op if unset
  // or not a known Google font). Must run before the early returns below.
  useEffect(() => {
    const ff = profile?.design_config?.font_family;
    if (!ff || !GOOGLE_FONTS.includes(ff)) return;
    const id = 'webmenu-gfont';
    const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(ff)}:wght@400;500;600;700;800&display=swap`;
    let link = document.getElementById(id);
    if (link && link.href === href) return;
    if (link) link.remove();
    link = document.createElement('link');
    link.id = id; link.rel = 'stylesheet'; link.href = href;
    document.head.appendChild(link);
  }, [profile?.design_config?.font_family]);

  if (!previewMode && menuLoading) return <MenuSkeleton columns={4} />;
  if (!previewMode && !subdomain && !vendorIdFromQuery && !slugFromQuery) return <div className="flex items-center justify-center min-h-screen"><p className="text-gray-500">No vendor specified.</p></div>;
  if (!profile) return <div className="flex items-center justify-center min-h-screen"><p className="text-gray-500">Vendor not found.</p></div>;

  const operatingHoursText = storeStatus.hoursText;
  const storeOpenNow = storeStatus.openNow;
  // Route through the layout resolver so the Layout Variants section
  // (layout_hero_style, layout_logo_style, layout_action_bar_style,
  // layout_card_style, layout_category_style, layout_item_card_style,
  // layout_cart_style, section_header) takes effect on the web surface —
  // exactly as CustomerMenu already does. "classic"/undefined never overrides,
  // so a vendor who never opens that section sees today's menu unchanged.
  const dconf = resolveLayoutConfig(profile.design_config || {});
  // Surface resolution for the web menu: web override → shared layout_variant
  // → 'classic' (resolveLayoutVariant in lib/layoutResolver). A phone-width
  // visitor is on the mobile surface (mobile override → shared), so the
  // mobile variant is resolved too and the Drill-In gate below consults it.
  const webLayoutVariant = resolveLayoutVariant(dconf, 'web');
  const mobileLayoutVariant = resolveLayoutVariant(dconf, 'mobile');
  // Web-surface tokens. Defaults reproduce the previous hardcoded web menu:
  // mxw = max-w-6xl, webNav = top-bar, webHover = true. Existing vendors see
  // no change until they deliberately edit a web-only setting.
  const mxw = webMaxWidthClass(dconf.web_max_width);
  const webNav = dconf.web_nav_style || 'top-bar';
  const webHover = dconf.web_hover_effects !== false;
  // Cart placement — layout_cart_style (via resolver). Default/right_rail =
  // today's right panel (xl:block) + mobile FAB. floating_fab = FAB on all
  // sizes; bottom_bar = a full-width bottom cart bar. Pixel-identical default.
  const cartStyle = dconf.cart_style;
  const showRightRail = !cartStyle || cartStyle === 'header_button';
  const showCartFab = !cartStyle || cartStyle === 'header_button' || cartStyle === 'floating_fab';
  const showCartBottomBar = cartStyle === 'bottom_bar';
  // Shared design tokens (migration-safe: fallbacks reproduce the previous
  // hardcoded web look — gray-900 active states, system font, gray-50 page bg).
  const primaryColor = dconf.primary_color || '#111827';
  const fontFam = dconf.font_family || null;
  const pageBg = dconf.background_color || null;
  // Web-menu theme tokens (foundation). Defaults reproduce today's web menu:
  // WebMenu still consumes `--brand` + Tailwind utilities, so the `--of-*` vars
  // are inert until the picker migrates WebMenu to read them. Wrapping now means
  // every web-menu render path carries the same provider + registry defaults.
  const theme = mapDesignToTheme(dconf);
  const searchPlacement = dconf.web_search_placement || 'above-menu';
  const showSearchInMainRow = searchPlacement !== 'in-header' && searchPlacement !== 'sticky';

  // ── Linked branches ──────────────────────────────────────────────────
  // Separate stores linked by a "choose a location" page only: no shared menu,
  // cart, orders or loyalty. A sibling opens with ?b=1 so this store goes
  // straight to its menu instead of showing its own picker back. Skipped in
  // preview mode, where the Design Studio must keep showing the menu itself.
  const branchLinks = branchLinksOf(dconf);
  const branchPicker = !previewMode && branchPickerActive(dconf);

  if (branchPicker && !branchPicked) {
    return (
      <BranchSelector
        profile={profile}
        design={dconf}
        links={branchLinks}
        onPickThis={() => {
          markBranchPicked(vendorId);
          setBranchPicked(true);
        }}
      />
    );
  }

  // Storefront — full-width DESKTOP web layout (hero, store-head card, menu
  // grid + sticky sidebar). DESKTOP WEB ONLY: a phone-width visitor is guarded
  // out here and falls through to the phone-dispatch below, which hands the
  // mobile/PWA surface back to CustomerMenu (its own classic_design, etc.), so
  // this never leaks onto the phone app menu.
  if (webLayoutVariant === 'storefront' && !isMobileViewport) {
    return (
      <WebMenuThemeProvider theme={theme}>
        <StorefrontMenu
          vendorId={vendorId}
          profile={profile}
          categories={categories}
          menuItems={displayMenuItems}
          design={dconf}
          currency={currency}
          isStoreOpen={isStoreOpen}
          hoursText={operatingHoursText}
          cart={cart}
          deliveryZones={deliveryZones}
          onOpenItem={(item) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
            setSelectedItem(item);
          }}
          onOpenCheckout={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
          previewMode={previewMode}
          user={customerUser}
        />
        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={dconf}
            onAddToCart={addToCart}
            onClose={() => setSelectedItem(null)}
            showDialog={!!selectedItem}
            isStoreClosed={!isStoreOpen}
            orderingDisabled={orderingDisabled}
          />
        )}
        <WebMenuCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          cart={cart}
          updateQuantity={updateQuantity}
          currency={currency}
          calculateSubtotal={calculateSubtotal}
          calculateDeliveryFee={calculateDeliveryFee}
          calculateTax={calculateTax}
          calculateTotal={calculateTotal}
          calculateGiftCardDiscount={calculateGiftCardDiscount}
          calculateFinalTotal={calculateFinalTotal}
          appliedGiftCard={appliedGiftCard}
          setAppliedGiftCard={setAppliedGiftCard}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          orderType={orderType}
          advanceMode={advanceMode}
          profile={profile}
          vendorId={vendorId}
          placeOrderMutation={placeOrderMutation}
          orderingDisabled={orderingDisabled}
          customerUser={customerUser}
          outsideDeliveryArea={outsideDeliveryArea}
          isStoreOpen={isStoreOpen}
        />
        {manualPayNode}
      </WebMenuThemeProvider>
    );
  }

  if (webLayoutVariant === 'showcase') {
    return (
      <WebMenuThemeProvider theme={theme}>
        <ShowcaseMenu
          profile={profile}
          categories={categories}
          menuItems={displayMenuItems}
          design={dconf}
          currency={currency}
          isStoreOpen={isStoreOpen}
          hoursText={operatingHoursText}
          cart={cart}
          deliveryZones={deliveryZones}
          onOpenItem={(item) => {
            if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
            setSelectedItem(item);
          }}
          onOpenCheckout={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
          previewMode={previewMode}
          user={customerUser}
        />
        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={dconf}
            onAddToCart={addToCart}
            onClose={() => setSelectedItem(null)}
            showDialog={!!selectedItem}
            isStoreClosed={!isStoreOpen}
            orderingDisabled={orderingDisabled}
          />
        )}
        <WebMenuCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          cart={cart}
          updateQuantity={updateQuantity}
          currency={currency}
          calculateSubtotal={calculateSubtotal}
          calculateDeliveryFee={calculateDeliveryFee}
          calculateTax={calculateTax}
          calculateTotal={calculateTotal}
          calculateGiftCardDiscount={calculateGiftCardDiscount}
          calculateFinalTotal={calculateFinalTotal}
          appliedGiftCard={appliedGiftCard}
          setAppliedGiftCard={setAppliedGiftCard}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          orderType={orderType}
          advanceMode={advanceMode}
          profile={profile}
          vendorId={vendorId}
          placeOrderMutation={placeOrderMutation}
          orderingDisabled={orderingDisabled}
          customerUser={customerUser}
          outsideDeliveryArea={outsideDeliveryArea}
          isStoreOpen={isStoreOpen}
        />
        {manualPayNode}
      </WebMenuThemeProvider>
    );
  }

  // Premium "Foodgo" layout — app-style menu with a product detail page.
  // Honours the resolved web variant (override → shared → 'classic').
  if (webLayoutVariant === 'foodgo') {
    return (
      <WebMenuThemeProvider theme={theme}>
        <FoodgoMenuLayout
          profile={profile}
          categories={categories}
          menuItems={displayMenuItems}
          currency={currency}
          isStoreOpen={isStoreOpen}
          cart={cart}
          onAddToCart={(item, qty) => { addToCart(item, null, [], qty); }}
          onOpenCheckout={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
          orderingDisabled={orderingDisabled}
          previewMode={previewMode}
          storeOpenNow={storeOpenNow}
          distance={distance}
          deliveryRadius={profile?.vendor_delivery_radius || 5}
          customerHasLocation={!!customerLocation}
          user={customerUser}
        />
        <WebMenuCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          cart={cart}
          updateQuantity={updateQuantity}
          currency={currency}
          calculateSubtotal={calculateSubtotal}
          calculateDeliveryFee={calculateDeliveryFee}
          calculateTax={calculateTax}
          calculateTotal={calculateTotal}
          calculateGiftCardDiscount={calculateGiftCardDiscount}
          calculateFinalTotal={calculateFinalTotal}
          appliedGiftCard={appliedGiftCard}
          setAppliedGiftCard={setAppliedGiftCard}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          orderType={orderType}
          advanceMode={advanceMode}
          profile={profile}
          vendorId={vendorId}
          placeOrderMutation={placeOrderMutation}
          orderingDisabled={orderingDisabled}
          customerUser={customerUser}
          outsideDeliveryArea={outsideDeliveryArea}
          isStoreOpen={isStoreOpen}
        />
        {manualPayNode}
      </WebMenuThemeProvider>
    );
  }

  // Quick-serve "Drill-In" layout — three-screen flow (Home → Categories →
  // Items) with real history entries. Cart, checkout and pricing stay the
  // classic ones. Three ways in:
  //  • An explicit web_layout_variant = 'drillin' is the vendor's deliberate
  //    choice and is honoured at any viewport width.
  //  • Drill-In inherited only from the shared layout_variant keeps the
  //    phone-width safety net — three screens of navigation where a 1280px
  //    desktop would show one page is worse than the classic single-page menu.
  //  • A mobile_layout_variant = 'drillin' (the mobile surface override, the
  //    same one CustomerMenu honours) applies to phone-width web visitors —
  //    so Mobile = Drill-In / Web = Classic shows the Drill-In flow on phones.
  if (webLayoutVariant === 'drillin' || (isMobileViewport && mobileLayoutVariant === 'drillin')) {
    const openCheckout = () => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true);
    return (
      <WebMenuThemeProvider theme={theme}>
        {isUnclaimed && <UnclaimedBanner />}
        <DrillInMenuLayout
          profile={profile}
          categories={categories}
          menuItems={displayMenuItems}
          design={dconf}
          currency={currency}
          isStoreOpen={isStoreOpen}
          nextOpenTime={operatingHoursText}
          vendorId={vendorId}
          vertical={['image_top', 'large_photo'].includes(dconf.layout_item_card_style) || dconf.menu_layout === 'grid'}
          orderTypes={offeredOrderTypes}
          activeOrderType={orderType}
          onOrderTypeChange={setOrderType}
          tabsStyle={dconf.order_type_tabs}
          popularItems={popularItemIds.map((id) => displayMenuItems.find((i) => i.id === id)).filter(Boolean)}
          cart={cart}
          onOpenCheckout={openCheckout}
          onOpenItem={(item) => { if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; } setSelectedItem(item); }}
          previewMode={previewMode}
          orderingDisabled={orderingDisabled}
          outsideDeliveryArea={outsideDeliveryArea}
          user={customerUser}
        />
        {selectedItem && (
          <ItemDetailDialog
            item={selectedItem}
            currency={currency}
            designConfig={dconf}
            onAddToCart={addToCart}
            onClose={() => setSelectedItem(null)}
            showDialog={!!selectedItem}
            isStoreClosed={!isStoreOpen}
            orderingDisabled={orderingDisabled}
          />
        )}
        <WebMenuCheckoutDialog
          open={showCheckout}
          onOpenChange={setShowCheckout}
          cart={cart}
          updateQuantity={updateQuantity}
          currency={currency}
          calculateSubtotal={calculateSubtotal}
          calculateDeliveryFee={calculateDeliveryFee}
          calculateTax={calculateTax}
          calculateTotal={calculateTotal}
          calculateGiftCardDiscount={calculateGiftCardDiscount}
          calculateFinalTotal={calculateFinalTotal}
          appliedGiftCard={appliedGiftCard}
          setAppliedGiftCard={setAppliedGiftCard}
          orderForm={orderForm}
          setOrderForm={setOrderForm}
          orderType={orderType}
          advanceMode={advanceMode}
          profile={profile}
          vendorId={vendorId}
          placeOrderMutation={placeOrderMutation}
          orderingDisabled={orderingDisabled}
          customerUser={customerUser}
          outsideDeliveryArea={outsideDeliveryArea}
          isStoreOpen={isStoreOpen}
        />
        {manualPayNode}
      </WebMenuThemeProvider>
    );
  }

  // Phone-width dispatch for the classic fallback. When the vendor has made no
  // deliberate web-surface variant choice (web override unset AND shared
  // layout_variant unset — both resolve to 'classic'), a phone-width visitor
  // gets the MOBILE surface's layout instead of this desktop return: the
  // desktop web menu (category rail, multi-column grid, no bottom nav) is a
  // broken phone experience. CustomerMenu's own dispatch resolves the mobile
  // variant (foodgo / drill-in / classic), so this single rule covers every
  // mobile surface choice with no per-variant special-casing. Vendors who DID
  // choose foodgo or drill-in for the web surface are handled by the branches
  // above at any viewport width. Preview mode is unaffected: isMobileViewport
  // is never true while previewing.
  // 'storefront' is a desktop-web-only variant, so a phone gets the mobile
  // surface here too (its branch above is guarded by !isMobileViewport).
  if (isMobileViewport && (webLayoutVariant === 'classic' || webLayoutVariant === 'storefront')) {
    return <CustomerMenu surface="web" />;
  }

  return (
    <WebMenuThemeProvider theme={theme}>
    <div className="min-h-screen bg-gray-50" style={{
      '--brand': primaryColor,
      fontFamily: fontFam || undefined,
      fontSize: dconf.font_size ? `${dconf.font_size}px` : undefined,
      fontWeight: dconf.font_weight || undefined,
      backgroundColor: pageBg || undefined,
      backgroundImage: dconf.custom_background_enabled === true
        ? (dconf.custom_background_url
            ? `url(${dconf.custom_background_url})`
            : dconf.custom_background_pattern && PATTERN_BACKGROUNDS[dconf.custom_background_pattern]
              ? PATTERN_BACKGROUNDS[dconf.custom_background_pattern]
              : undefined)
        : undefined,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    }}>
      {/* ── Preview Only Banner ───────────────────────────────────── */}
      {isPreviewMode && !isUnclaimed && (
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-4 py-2.5 sticky top-0 z-[100] shadow-md">
          <div className={`${mxw} mx-auto flex items-center justify-center gap-2 text-sm font-medium`}>
            <Eye className="w-4 h-4 flex-shrink-0" />
            <span>Preview Only — Payment &amp; Ordering is Disabled</span>
          </div>
        </div>
      )}
      {/* ── Unclaimed Listing Banner ─────────────────────────────── */}
      {isUnclaimed && <UnclaimedBanner />}
      {/* ── Header ─────────────────────────────────────────────────── */}
      <WebMenuHeader
        profile={profile}
        dconf={dconf}
        mxw={mxw}
        operatingHoursText={operatingHoursText}
        storeOpenNow={storeOpenNow}
        searchPlacement={searchPlacement}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onOpenProfile={() => window.location.assign(`/CustomerProfile?vendor=${vendorId || ''}`)}
        onSwitchLocation={branchPicker ? () => { clearBranchPicked(vendorId); setBranchPicked(false); } : null}
      />

      {/* ── Main Layout ────────────────────────────────────────────── */}
      <div id="of-web-menu" className={`${mxw} mx-auto px-4 sm:px-6 py-6`} style={dconf.page_padding != null ? { paddingLeft: `${dconf.page_padding}px`, paddingRight: `${dconf.page_padding}px` } : undefined}>
        <div className="flex gap-6">
          {/* Left sidebar nav (web only, when web_nav_style === 'sidebar') */}
          {webNav === 'sidebar' && (
            <nav className="w-44 shrink-0 hidden md:block">
              <div className="sticky top-24 space-y-1">
                {categories.map(cat => (
                  <button key={cat.id} onClick={() => { setActiveCategory(cat.id); const el = document.getElementById(`cat-${cat.id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeCategory === cat.id ? 'bg-[var(--brand)] text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{cat.name}</button>
                ))}
              </div>
            </nav>
          )}
          {/* Left: Menu */}
          <div className="flex-1 min-w-0">
            {/* Welcome message — web opt-in (show_welcome_message === true) so
                existing live sites stay unchanged until a preset enables it. */}
            {dconf.show_welcome_message === true && (
              <WebWelcomeBanner designConfig={dconf} user={customerUser} vendorId={vendorId} />
            )}
            {/* Banner carousel — web opt-in; reads the same vendor_banners the
                mobile carousel uses. carousel_interval (s) drives autoplay on
                both surfaces. */}
            {dconf.show_banner_carousel === true && (
              <WebBannerCarousel
                banners={activeBanners}
                menuItems={menuItems}
                onItemClick={setSelectedItem}
                storeOpen={isStoreOpen}
                carouselInterval={dconf.carousel_interval}
              />
            )}
            {/* Delivery/Pickup + Table Booking + Search row */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              {dconf.order_type_tabs === 'pills' ? (
                <div className="flex gap-2 text-sm font-medium">
                  <button onClick={() => setOrderType('pickup')} className={`px-5 py-2 rounded-full transition-colors ${orderType === 'pickup' ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}>Pickup</button>
                  {profile?.scheduled_orders_enabled !== false && (
                    <button onClick={() => { setAdvanceMode(m => !m); setOrderForm(p => ({ ...p, is_scheduled: !advanceMode })); }} className={`px-5 py-2 rounded-full transition-colors ${advanceMode ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}>Advance</button>
                  )}
                  <button onClick={() => setOrderType('delivery')} className={`px-5 py-2 rounded-full transition-colors ${orderType === 'delivery' ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}>Delivery</button>
                </div>
              ) : (
                <div className="flex rounded-full border border-gray-300 overflow-hidden text-sm font-medium">
                  <button
                    onClick={() => setOrderType('pickup')}
                    className={`px-5 py-2 transition-colors ${orderType === 'pickup' ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    Pickup
                  </button>
                  {profile?.scheduled_orders_enabled !== false && (
                    <button
                      onClick={() => {
                        setAdvanceMode(m => !m);
                        setOrderForm(p => ({ ...p, is_scheduled: !advanceMode }));
                      }}
                      className={`px-5 py-2 transition-colors ${advanceMode ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                    >
                      Advance
                    </button>
                  )}
                  <button
                    onClick={() => setOrderType('delivery')}
                    className={`px-5 py-2 transition-colors ${orderType === 'delivery' ? 'bg-[var(--brand)] text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    Delivery
                  </button>
                </div>
              )}
              {advanceMode && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
                  <CalendarDays className="w-3.5 h-3.5" /> Advance Order Mode
                </span>
              )}
              {profile?.online_table_booking_enabled && (
                <button
                  onClick={() => setShowTableBooking(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-full border border-gray-800 bg-[var(--brand)] text-white text-sm font-medium hover:bg-gray-800 transition"
                >
                  <CalendarDays className="w-4 h-4" />
                  Book a Table
                </button>
              )}
              {showSearchInMainRow && dconf.show_search_bar !== false && (
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    placeholder={`Search in ${profile.vendor_store_name}`}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-9 rounded-full bg-white border-gray-200"
                  />
                </div>
              )}
            </div>

            {/* Featured Items */}
            {dconf.show_featured !== false && (
              <FeaturedItemsRow items={menuItems} currency={currency} onItemClick={setSelectedItem} designConfig={dconf} />
            )}
            {/* Special Offers — web opt-in (show_special_offers === true).
                Same discounted-item data as the mobile section, as a web-width
                horizontal strip. */}
            {dconf.show_special_offers === true && (
              <WebSpecialOffers items={menuItems} currency={currency} onItemClick={setSelectedItem} designConfig={dconf} storeOpen={isStoreOpen} />
            )}

            {/* Category label + hours */}
            <div className={`mb-3 ${dconf.section_header === 'centered' ? 'text-center' : ''} ${dconf.section_header === 'underlined' ? 'border-b border-gray-200 pb-2' : ''}`}>
              <h2 className="text-lg font-bold text-gray-900">{dconf.show_store_name !== false ? `${profile.vendor_store_name} Menu` : 'Menu'}</h2>
              <p className={`text-sm font-medium ${isStoreOpen ? 'text-green-600' : 'text-red-600'}`}>{operatingHoursText}</p>
            </div>

            {/* Category tabs (top, all screen sizes) — hidden when web sidebar nav is used */}
            {webNav !== 'sidebar' && dconf.show_categories !== false && (() => {
              const catStyle = dconf.category_style || 'circular';
              // list_rows is a tall vertical list — it must never be sticky.
              const catSticky = dconf.sticky_categories !== false && catStyle !== 'list_rows' ? 'sticky top-0 z-20 bg-white' : '';
              const handleCatSelect = (catId) => {
                setActiveCategory(catId);
                const el = document.getElementById(`cat-${catId}`);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              };

              // Card-based styles: circular, square, rounded
              if (catStyle === 'circular' || catStyle === 'square' || catStyle === 'rounded') {
                const radius = catStyle === 'circular' ? 'rounded-full' : catStyle === 'rounded' ? 'rounded-2xl' : 'rounded-lg';
                const sizeMap = { small: 'w-10 h-10', medium: 'w-14 h-14', large: 'w-16 h-16' };
                const cardSize = sizeMap[dconf.category_card_size] || sizeMap.medium;
                return (
                  <div className={`flex gap-3 overflow-x-auto pb-2 mb-5 ${catSticky}`}>
                    {categories.map(cat => (
                      <button key={cat.id} onClick={() => handleCatSelect(cat.id)} className="flex flex-col items-center flex-shrink-0 gap-1">
                        <div className={`${cardSize} ${radius} overflow-hidden border-2 transition-all ${activeCategory === cat.id ? 'border-[var(--brand)]' : 'border-transparent'}`}>
                          {cat.image_url ? (
                            <img src={cat.image_url} alt={cat.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                              <span className="text-lg font-bold text-gray-400">{cat.name.charAt(0)}</span>
                            </div>
                          )}
                        </div>
                        <span className={`text-xs font-medium text-center max-w-[60px] truncate ${activeCategory === cat.id ? 'text-gray-900' : 'text-gray-500'}`}>
                          {cat.name}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              }

              // Pills style
              if (catStyle === 'pills') {
                return (
                  <div className={`flex gap-2 overflow-x-auto pb-2 mb-5 ${catSticky}`}>
                    {categories.map(cat => (
                      <button key={cat.id} onClick={() => handleCatSelect(cat.id)} className={`flex-shrink-0 px-4 py-2 text-sm font-medium rounded-full transition-colors whitespace-nowrap ${activeCategory === cat.id ? 'bg-[var(--brand)] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                        {cat.name}
                      </button>
                    ))}
                  </div>
                );
              }

              // list_rows — QSR-style vertical list of full-width rows: small
              // square thumbnail left, large bold name, chevron right.
              if (catStyle === 'list_rows') {
                return (
                  <div className="mb-5 bg-white border border-gray-100 rounded-lg overflow-hidden">
                    {categories.map(cat => (
                      <button
                        key={cat.id}
                        onClick={() => handleCatSelect(cat.id)}
                        className={`w-full flex items-center gap-3 px-3 py-3 text-left border-b border-gray-100 last:border-b-0 transition-colors ${activeCategory === cat.id ? 'bg-gray-50' : 'hover:bg-gray-50'}`}
                      >
                        {cat.image_url ? (
                          <img src={cat.image_url} alt={cat.name} className="w-11 h-11 object-cover shrink-0 rounded-md" />
                        ) : (
                          <span className="w-11 h-11 bg-gray-100 text-gray-500 font-bold flex items-center justify-center shrink-0 rounded-md text-lg">{cat.name.charAt(0)}</span>
                        )}
                        <span className="flex-1 min-w-0 truncate font-bold" style={{ fontSize: '17px', color: activeCategory === cat.id ? 'var(--brand)' : '#111827' }}>
                          {cat.name}
                        </span>
                        {activeCategory === cat.id && <span className="w-2 h-2 rounded-full bg-[var(--brand)] shrink-0" />}
                        <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                );
              }

              // Default: tab bar with underline
              return (
            <div className={`flex gap-2 overflow-x-auto pb-2 mb-5 border-b border-gray-200${webNav === 'centered' ? ' justify-center' : ''} ${catSticky}`}>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => handleCatSelect(cat.id)}
                  className={`flex-shrink-0 flex flex-col items-center gap-1 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeCategory === cat.id ? 'border-[var(--brand)] text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
                >
                  {cat.image_url && (
                    <img src={cat.image_url} alt={cat.name} className="w-8 h-8 rounded-full object-cover" />
                  )}
                  {cat.name}
                </button>
              ))}
            </div>
              );
            })()}

            {/* Menu items for active category */}
            {(() => {
              const activeCat = categories.find(c => c.id === activeCategory);
              const items = activeCategory ? (itemsByCategory[activeCategory] || []) : [];
              // Flat single-column lists (layout_card_style 'flat' + 1 column)
              // render as one continuous, hairline-divided list instead of
              // separated cards — the QSR row-menu treatment.
              const cols = dconf.menu_layout === 'list' ? 1 : (dconf.web_columns ?? dconf.menu_columns);
              const flatRows = dconf.card_shadow === false && dconf.card_border_style === 'none'
                && cols <= 1 && dconf.layout_item_card_style !== 'image_top' && dconf.layout_item_card_style !== 'large_photo';
              return (
                <div>
                  {activeCat && (
                    <div className="mb-2">
                      {activeCat.description && <p className="text-sm text-gray-500 mb-3">{activeCat.description}</p>}
                    </div>
                  )}
                  {items.length === 0 ? (
                    <p className="text-gray-400 text-sm py-8 text-center">No items in this category.</p>
                  ) : (
                    <div className={`grid ${menuGridClassWeb(cols)} ${flatRows ? 'gap-0 bg-white border border-gray-100 rounded-lg overflow-hidden divide-y divide-gray-100' : 'gap-3'}`}>
                      {items.map(item => (
                        <MenuItemRow key={item.id} item={item} currency={currency} onAdd={setSelectedItem} hover={webHover} designConfig={dconf} availability={availMap.get(item.id)} flat={flatRows} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Right: Order panel + Map — layout_cart_style right_rail (default) */}
          {showRightRail && (
          <div className="w-80 shrink-0 hidden xl:block">
            {/* Delivery info */}
            <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                {orderType === 'delivery' && calculateDeliveryFee() === 0 ? (
                  <div className="flex items-center gap-1 text-green-600 font-semibold">
                    <Check className="w-4 h-4" />
                    <span>Free delivery</span>
                  </div>
                ) : (
                  <div className="text-gray-600">
                    {orderType === 'delivery' ? `Delivery: ${currency} ${calculateDeliveryFee().toFixed(2)}` : 'Pickup order'}
                  </div>
                )}
                <div className="text-right">
                  <p className="font-bold text-gray-900">{estimatedTime} min</p>
                  <p className="text-xs text-gray-500">Earliest arrival</p>
                </div>
              </div>

              <LocationMap
                restaurantLoc={profile.vendor_location}
                customerLoc={orderType === 'delivery' ? customerLocation : null}
                restaurantName={profile.vendor_store_name}
              />

              <div className="flex items-center gap-2 text-sm text-gray-600">
                <MapPin className="w-4 h-4 text-gray-400" />
                <div className="flex-1">
                  <p className="font-medium text-gray-800">{profile.vendor_location?.address || 'Address not set'}</p>
                </div>
                <button onClick={() => { const addr = profile.vendor_location?.address; if(addr) navigator.clipboard.writeText(addr); }} className="text-gray-400 hover:text-gray-600">
                  <Copy className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-sm">
                <Clock className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="font-medium text-gray-800">{isStoreOpen ? 'Open' : 'Closed'}</p>
                  <p className="text-xs text-gray-500">{operatingHoursText}</p>
                </div>
              </div>

              {orderType === 'delivery' && (
                <button onClick={handleGetLocation} disabled={gettingLocation} className="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-700 font-medium">
                  <Navigation className="w-3.5 h-3.5" />
                  {gettingLocation ? 'Getting location...' : customerLocation ? `${distance?.toFixed(1)} km away — Update location` : 'Use my location'}
                </button>
              )}
            </div>

            {/* Cart */}
            <CartPanel
              cart={cart}
              currency={currency}
              onUpdate={updateQuantity}
              onRemove={removeFromCart}
              onCheckout={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
              calculateTotal={calculateTotal}
              calculateDeliveryFee={calculateDeliveryFee}
              calculateTax={calculateTax}
              isStoreOpen={isStoreOpen}
            />
          </div>
          )}
        </div>
      </div>

      {/* Cart FAB — layout_cart_style: default (mobile-only) / floating_fab (all sizes) */}
      {cart.length > 0 && showCartFab && (
        <div className={`fixed bottom-6 left-4 right-4 z-50 ${cartStyle === 'floating_fab' ? 'max-w-md mx-auto' : 'xl:hidden'}`}>
          <button
            onClick={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
            className="w-full bg-[var(--brand)] text-white rounded-2xl py-4 flex items-center justify-between px-5 shadow-xl"
          >
            <span className="bg-white/20 text-white text-sm font-bold px-2.5 py-1 rounded-lg">{cart.length}</span>
            <span className="font-semibold">View cart</span>
            <span className="font-bold">{currency} {calculateTotal().toFixed(2)}</span>
          </button>
        </div>
      )}
      {cart.length > 0 && showCartBottomBar && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 px-4 py-3 flex items-center justify-between shadow-lg">
          <span className="text-sm font-medium text-gray-700">{cart.length} item{cart.length > 1 ? 's' : ''} · {currency} {calculateTotal().toFixed(2)}</span>
          <button
            onClick={() => orderingDisabled ? toast.info('🔒 Ordering is disabled for this menu.') : setShowCheckout(true)}
            className="bg-[var(--brand)] text-white rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            View cart
          </button>
        </div>
      )}

      {/* ── Table Booking Dialog ────────────────────────────────────── */}
      <TableBookingDialog
        open={showTableBooking}
        onClose={() => setShowTableBooking(false)}
        vendorId={vendorId}
        vendorWhatsapp={profile?.vendor_whatsapp}
        storeName={profile?.vendor_store_name}
      />

      {/* ── Item Detail / Customization Dialog ────────────────────── */}
      {selectedItem && (
        <ItemDetailDialog
          item={selectedItem}
          currency={currency}
          designConfig={dconf}
          onAddToCart={addToCart}
          onClose={() => setSelectedItem(null)}
          showDialog={!!selectedItem}
          isStoreClosed={!isStoreOpen}
          orderingDisabled={orderingDisabled}
        />
      )}

      {/* ── Checkout Dialog ─────────────────────────────────────────── */}
      <WebMenuCheckoutDialog
        open={showCheckout}
        onOpenChange={setShowCheckout}
        cart={cart}
        updateQuantity={updateQuantity}
        currency={currency}
        calculateSubtotal={calculateSubtotal}
        calculateDeliveryFee={calculateDeliveryFee}
        calculateTax={calculateTax}
        calculateTotal={calculateTotal}
        calculateGiftCardDiscount={calculateGiftCardDiscount}
        calculateFinalTotal={calculateFinalTotal}
        appliedGiftCard={appliedGiftCard}
        setAppliedGiftCard={setAppliedGiftCard}
        orderForm={orderForm}
        setOrderForm={setOrderForm}
        orderType={orderType}
        advanceMode={advanceMode}
        profile={profile}
        vendorId={vendorId}
        placeOrderMutation={placeOrderMutation}
        orderingDisabled={orderingDisabled}
          customerUser={customerUser}
          outsideDeliveryArea={outsideDeliveryArea}
      />
      {manualPayNode}

      {/* ── Footer ───────────────────────────────────────────────────── */}
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className={`${mxw} mx-auto px-4 sm:px-6 py-8`}>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left">
              {dconf.show_store_name !== false && <p className="font-bold text-gray-900">{profile.vendor_store_name}</p>}
              <p className="text-xs text-gray-500">© {new Date().getFullYear()} {profile.vendor_store_name}. All rights reserved.</p>
            </div>
            <StoreHoursFooter operatingHours={profile.vendor_operating_hours} />
            <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-gray-600">
              <Link to={`/VendorTerms${(() => { const p = new URLSearchParams(); if (vendorIdFromQuery) p.set('vendor', vendorIdFromQuery); if (slugFromQuery) p.set('slug', slugFromQuery); const s = p.toString(); return s ? `?${s}` : ''; })()}`} className="hover:text-gray-900 underline-offset-2 hover:underline">Terms &amp; Conditions</Link>
              <Link to={`/VendorPrivacy${(() => { const p = new URLSearchParams(); if (vendorIdFromQuery) p.set('vendor', vendorIdFromQuery); if (slugFromQuery) p.set('slug', slugFromQuery); const s = p.toString(); return s ? `?${s}` : ''; })()}`} className="hover:text-gray-900 underline-offset-2 hover:underline">Privacy Policy</Link>
              <Link to={`/VendorAccountDeletion${(() => { const p = new URLSearchParams(); if (vendorIdFromQuery) p.set('vendor', vendorIdFromQuery); if (slugFromQuery) p.set('slug', slugFromQuery); const s = p.toString(); return s ? `?${s}` : ''; })()}`} className="hover:text-gray-900 underline-offset-2 hover:underline">Account Deletion</Link>
            </nav>
          </div>
          <div className="mt-6 pt-6 border-t border-gray-100 flex items-center justify-center">
            <PoweredByOrderFlow />
          </div>
        </div>
      </footer>
    </div>
    </WebMenuThemeProvider>
  );
}