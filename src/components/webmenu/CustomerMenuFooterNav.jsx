import { toast } from '@/lib/dialogs';
import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import FooterNavIcon from '@/components/webmenu/FooterNavIcon';
import NotchNavBar from '@/components/webmenu/NotchNavBar';
import FoodpandaNotchBar from '@/components/webmenu/FoodpandaNotchBar';
import DoorDashNavBar from '@/components/webmenu/DoorDashNavBar';
import ZomatoNavBar from '@/components/webmenu/ZomatoNavBar';
import PakistanNotchBar from '@/components/webmenu/PakistanNotchBar';
import SkipTheDishesNavBar from '@/components/webmenu/SkipTheDishesNavBar';
import GrubhubNavBar from '@/components/webmenu/GrubhubNavBar';
import DeliverooNavBar from '@/components/webmenu/DeliverooNavBar';
import TalabatNavBar from '@/components/webmenu/TalabatNavBar';
import EatEasyNavBar from '@/components/webmenu/EatEasyNavBar';
import GiftCardBalanceDialog from '@/components/webmenu/GiftCardBalanceDialog';
import TableBookingDialog from '@/components/webmenu/TableBookingDialog';
import { normalizeFooterItems, isItemRenderable } from '@/lib/footerNavItems';
import { resolveFooterNavIcon } from '@/lib/footerNavIcons';
import { isStandardOrHigher, isAllInOneTier } from '@/lib/packageTier';

/**
 * CustomerMenuFooterNav — the fixed footer navigation for the customer mobile
 * menu (PWA / AppMenu). Renders the vendor's configured footer items (v2 item
 * model; legacy slot configs are migrated on read) on EVERY bar style: the
 * brand bars are appearance-only skins, so items, labels and icons follow the
 * vendor's configuration everywhere.
 */
export default function CustomerMenuFooterNav({
  design, profile, cart, isStoreOpen, onShowCheckout, onTabNavigate, onDestination, onOpenProduct, vendorId,
}) {
  const navigate = useNavigate();
  const [pressed, setPressed] = useState(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);

  // Feature context — an item pointing at a disabled feature never renders.
  const ctx = useMemo(() => ({
    whatsappNumber: (profile?.vendor_whatsapp || '').replace(/\D/g, ''),
    messagingEnabled: profile?.customer_messaging_enabled !== false,
    phone: profile?.vendor_phone,
    bookingEnabled: profile?.online_table_booking_enabled === true && isStandardOrHigher(profile?.subscription_package),
    rewardsEnabled: isStandardOrHigher(profile?.subscription_package),
    giftCardsEnabled: isStandardOrHigher(profile?.subscription_package),
  }), [
    profile?.vendor_whatsapp, profile?.customer_messaging_enabled, profile?.vendor_phone,
    profile?.online_table_booking_enabled, profile?.subscription_package,
  ]);

  const items = useMemo(
    () => normalizeFooterItems(design?.footer_menu_items)
      .items.filter((it) => isItemRenderable(it, ctx)),
    [design?.footer_menu_items, ctx],
  );

  const resolvedVendorId = vendorId || profile?.vendor_id;
  const vendorQs = resolvedVendorId ? `?vendor=${resolvedVendorId}` : '';

  const runItem = (item) => {
    if (!item) return;
    const d = item.destination || {};
    switch (d.type) {
      case 'cart':
        if (!isStoreOpen) { toast.error('⏰ Store is currently closed. You cannot place orders at this time.'); return; }
        if (cart.length > 0) onShowCheckout();
        return;
      case 'menu':
        if (onDestination) onDestination({ type: 'menu' });
        else if (onTabNavigate) onTabNavigate('menu');
        else window.scrollTo({ top: 400, behavior: 'smooth' });
        return;
      case 'category':
        if (onDestination) onDestination({ type: 'category', value: d.value });
        else window.scrollTo({ top: 400, behavior: 'smooth' });
        return;
      case 'product':
        onOpenProduct?.(d.value);
        return;
      case 'orders':
        navigate('/CustomerOrderHistory' + vendorQs);
        return;
      case 'profile':
        navigate('/CustomerProfile' + vendorQs);
        return;
      case 'rewards':
        navigate('/CustomerLoyalty' + vendorQs);
        return;
      case 'table_booking':
        setBookingOpen(true);
        return;
      case 'gift_cards':
        setGiftOpen(true);
        return;
      case 'whatsapp': {
        const w = (d.value ? String(d.value) : (profile?.vendor_whatsapp || '')).replace(/\D/g, '');
        if (w) window.open(`https://wa.me/${w}`, '_blank', 'noopener,noreferrer');
        return;
      }
      case 'phone': {
        const p = String(d.value || '').replace(/[^\d+]/g, '');
        if (p) window.location.href = `tel:${p}`;
        return;
      }
      case 'url': {
        const raw = String(d.value || '').trim();
        if (raw) window.open(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`, '_blank', 'noopener,noreferrer');
        return;
      }
      default:
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // What the brand bars draw: key + label + icon object (+ the bar's legacy
  // lucide fallback for library icons).
  const barItems = items.map((it) => ({
    key: it.id,
    label: it.label,
    icon: it.icon,
    Icon: it.icon?.type === 'lucide' ? (resolveFooterNavIcon(it.icon.name)?.Icon || undefined) : undefined,
  }));
  const cartIdx = Math.max(0, items.findIndex((it) => it.system === 'cart'));
  const barProps = {
    items: barItems,
    defaultActive: Math.min(cartIdx, barItems.length - 1),
    onNavigate: (key) => runItem(items.find((it) => it.id === key)),
  };

  // ── Default (themeable) bar appearance fields ──
  const solid = design?.icon_style === 'solid';
  const iconFill = solid ? 'fill-current' : '';
  const activeColor = design?.footer_active_color || design?.primary_color || '#EC4899';
  const navBg = design?.footer_bg_color || 'var(--of-color-card)';
  const showLabels = design?.footer_show_labels !== false;
  const barStyle = design?.footer_menu_style;
  const isDetached = barStyle === 'floating' || barStyle === 'pill';
  const barShape = barStyle === 'pill'
    ? { background: navBg, borderRadius: '9999px', margin: '0 auto', maxWidth: '440px' }
    : barStyle === 'floating'
      ? { background: navBg, borderRadius: '24px' }
      : barStyle === 'flat'
        ? { background: navBg }
        : { background: navBg, borderTopLeftRadius: '24px', borderTopRightRadius: '24px' };

  // 390px with five items ≈ 71px per slot: labels drop a size step and clamp
  // to one line (ellipsis) so long Urdu labels never wrap or shift the layout.
  const labelClass = items.length > 4 ? 'text-[10px]' : 'text-xs';

  const restingColor = (item) => (item.id === 'chat' && item.destination?.type === 'whatsapp'
    ? 'var(--of-color-success)'
    : 'var(--of-color-text-muted)');

  // ── Festive ornate bar (occasion designs) ──────────────────────────────────
  // A green-glass panel with gold filigree corners and a centre notch cradling
  // an ornate cart medallion. Reuses the same items + runItem routing + cart
  // badge as every other style; colours come from footer_bg_color (panel) and
  // footer_active_color (gold). Icons are the items' own uploaded images.
  let festiveBar = null;
  if (barStyle === 'festive') {
    const fbg = design?.footer_bg_color || '#103026';
    const fgold = design?.footer_active_color || '#e3c069';
    const festiveChips = design?.festive_chips === true;   // backing disc behind side icons (for full-colour art)
    const festiveClip = design?.festive_clip_cart === true; // clip the centre cart image to a clean circle
    const labelFont = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    const iconUrl = (it) => (it && it.icon && it.icon.type === 'upload' && it.icon.url ? it.icon.url : null);
    const cartItem = items.find((it) => it.system === 'cart');
    const sideItems = items.filter((it) => it.system !== 'cart').slice(0, 4);
    const sideX = sideItems.length === 4
      ? [55, 140, 300, 385]
      : sideItems.map((_, i) => (sideItems.length <= 1 ? 110 : 40 + (360 / (sideItems.length - 1)) * i));
    const flourishes = ['translate(22 72)', 'translate(418 72) scale(-1 1)', 'translate(22 148) scale(1 -1)', 'translate(418 148) scale(-1 -1)'];
    const activate = (item) => (e) => {
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.preventDefault) e.preventDefault();
      runItem(item);
    };
    const frame = design?.festive_frame || 'notch';
    const labelColor = design?.festive_label_color || fgold;
    if (frame === 'image') {
      // Pixel-exact frame: the whole bar is a supplied image; invisible tap
      // zones over the five slots drive the same runItem routing.
      const barImg = design?.festive_bar_image;
      festiveBar = (
        <div className="fixed bottom-0 left-0 right-0 z-50" style={{ pointerEvents: 'none', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
          <div style={{ position: 'relative', maxWidth: 480, margin: '0 auto' }}>
            {barImg && <img src={barImg} alt="" style={{ display: 'block', width: '100%', pointerEvents: 'none' }} />}
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%', display: 'flex', pointerEvents: 'none' }}>
              {items.slice(0, 5).map((item) => (
                <button key={item.id} aria-label={item.label} onClick={() => runItem(item)} style={{ flex: 1, background: 'transparent', border: 0, padding: 0, cursor: 'pointer', pointerEvents: 'auto' }} />
              ))}
            </div>
            {cart.length > 0 && (
              <div style={{ position: 'absolute', left: '56.5%', top: '7%', minWidth: 20, height: 20, padding: '0 6px', borderRadius: 10, background: fgold, color: '#13321f', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                {cart.length}
              </div>
            )}
          </div>
        </div>
      );
    } else if (frame === 'arch') {
      // Onion-dome (mihrab) frame: a frosted panel with a glowing gold arch
      // cradling the cart at the centre (Eid-ul-Fitr style).
      const ARCH = 'M180 72 C170 58 170 44 184 32 C196 22 210 18 220 6 C230 18 244 22 256 32 C270 44 270 58 260 72 Z';
      festiveBar = (
        <div className="fixed bottom-0 left-0 right-0 z-50" style={{ pointerEvents: 'none', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
          <svg viewBox="0 0 440 158" width="100%" preserveAspectRatio="xMidYMax meet" style={{ display: 'block', maxWidth: 480, margin: '0 auto' }}>
            <defs>
              <radialGradient id="festiveGlow" cx="50%" cy="46%" r="55%">
                <stop offset="0" stopColor={fgold} stopOpacity="0.8" />
                <stop offset="55%" stopColor={fgold} stopOpacity="0.25" />
                <stop offset="100%" stopColor={fgold} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="festiveArchFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fbeec0" stopOpacity="0.25" />
                <stop offset="1" stopColor={fgold} stopOpacity="0.55" />
              </linearGradient>
              <clipPath id="festiveArchClip"><path d={ARCH} /></clipPath>
            </defs>
            <rect x="10" y="70" width="420" height="80" rx="24" fill={fbg} fillOpacity="0.95" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" style={{ pointerEvents: 'auto' }} />
            <ellipse cx="220" cy="46" rx="78" ry="60" fill="url(#festiveGlow)" style={{ pointerEvents: 'none' }} />
            <path d={ARCH} fill="url(#festiveArchFill)" style={{ pointerEvents: 'none' }} />
            {sideItems.map((item, i) => {
              const url = iconUrl(item);
              const x = sideX[i];
              return (
                <g key={item.id} role="button" tabIndex={0} aria-label={item.label} style={{ cursor: 'pointer', pointerEvents: 'auto' }} onClick={activate(item)} onKeyDown={activate(item)}>
                  <rect x={x - 28} y="74" width="56" height="64" fill="transparent" />
                  {festiveChips && <circle cx={x} cy="103" r="21" fill="rgba(255,255,255,0.12)" stroke={fgold} strokeWidth="1" strokeOpacity="0.5" />}
                  {url && <image href={url} x={x - 17} y="86" width="34" height="34" />}
                  {showLabels && <text x={x} y="138" textAnchor="middle" fill={labelColor} fontFamily={labelFont} fontSize="12" fontWeight="600">{item.label}</text>}
                </g>
              );
            })}
            {cartItem && (
              <g role="button" tabIndex={0} aria-label={cartItem.label} style={{ cursor: 'pointer', pointerEvents: 'auto' }} onClick={activate(cartItem)} onKeyDown={activate(cartItem)}>
                {iconUrl(cartItem) && <image href={iconUrl(cartItem)} x="184" y="14" width="72" height="72" clipPath="url(#festiveArchClip)" />}
                <path d={ARCH} fill="none" stroke={fgold} strokeWidth="2.5" style={{ pointerEvents: 'none' }} />
                {showLabels && <text x="220" y="138" textAnchor="middle" fill={labelColor} fontFamily={labelFont} fontSize="12" fontWeight="800">{cartItem.label}</text>}
                {cart.length > 0 && (
                  <g>
                    <circle cx="250" cy="20" r="10" fill={fgold} />
                    <text x="250" y="24" textAnchor="middle" fontFamily={labelFont} fontSize="12" fontWeight="700" fill="#13321f">{cart.length}</text>
                  </g>
                )}
              </g>
            )}
          </svg>
        </div>
      );
    } else {
    festiveBar = (
      <div className="fixed bottom-0 left-0 right-0 z-50" style={{ pointerEvents: 'none', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <svg viewBox="0 0 440 168" width="100%" preserveAspectRatio="xMidYMax meet" style={{ display: 'block', maxWidth: 480, margin: '0 auto' }}>
          {festiveClip && (<defs><clipPath id="festiveCartClip"><circle cx="220" cy="54" r="33" /></clipPath></defs>)}
          <path
            d="M34 60 L172 60 C196 60 196 94 220 94 C244 94 244 60 268 60 L406 60 Q430 60 430 84 L430 132 Q430 156 406 156 L34 156 Q10 156 10 132 L10 84 Q10 60 34 60 Z"
            fill={fbg} stroke={fgold} strokeWidth="1.4" strokeOpacity="0.7" style={{ pointerEvents: 'auto' }}
          />
          {flourishes.map((t, i) => (
            <g key={i} transform={t} style={{ pointerEvents: 'none' }}>
              <path d="M2 24 C2 11 11 2 24 2" fill="none" stroke={fgold} strokeWidth="1.3" />
              <path d="M8 24 C8 16 16 8 24 8" fill="none" stroke={fgold} strokeWidth="0.8" opacity="0.6" />
              <circle cx="24" cy="2" r="1.4" fill={fgold} />
              <path d="M8.5 9 c4.5 -1.3 7 1 6 5 c-2.8 -3 -4.4 -3 -6 -5Z" fill={fgold} opacity="0.85" />
            </g>
          ))}
          {sideItems.map((item, i) => {
            const url = iconUrl(item);
            const x = sideX[i];
            return (
              <g key={item.id} role="button" tabIndex={0} aria-label={item.label}
                 style={{ cursor: 'pointer', pointerEvents: 'auto' }}
                 onClick={activate(item)} onKeyDown={activate(item)}>
                <rect x={x - 28} y="62" width="56" height="66" fill="transparent" />
                {festiveChips && <circle cx={x} cy="92" r="20" fill="rgba(255,255,255,0.10)" stroke={fgold} strokeWidth="1" strokeOpacity="0.5" />}
                {url && <image href={url} x={x - 16} y="76" width="32" height="32" />}
                {showLabels && <text x={x} y="130" textAnchor="middle" fill={fgold} fontFamily={labelFont} fontSize="12" fontWeight="600">{item.label}</text>}
              </g>
            );
          })}
          {cartItem && (
            <g role="button" tabIndex={0} aria-label={cartItem.label}
               style={{ cursor: 'pointer', pointerEvents: 'auto' }}
               onClick={activate(cartItem)} onKeyDown={activate(cartItem)}>
              <circle cx="220" cy="54" r="34" fill="rgba(0,0,0,0.28)" />
              {iconUrl(cartItem) && (
                <image href={iconUrl(cartItem)} x="182" y="16" width="76" height="76" clipPath={festiveClip ? 'url(#festiveCartClip)' : undefined} />
              )}
              {festiveClip && <circle cx="220" cy="54" r="33" fill="none" stroke={fgold} strokeWidth="2" />}
              {showLabels && <text x="220" y="130" textAnchor="middle" fill={fgold} fontFamily={labelFont} fontSize="12" fontWeight="800">{cartItem.label}</text>}
              {cart.length > 0 && (
                <g>
                  <circle cx="246" cy="26" r="10" fill={fgold} />
                  <text x="246" y="30" textAnchor="middle" fontFamily={labelFont} fontSize="12" fontWeight="700" fill="#13321f">{cart.length}</text>
                </g>
              )}
            </g>
          )}
        </svg>
      </div>
    );
    }
  }

  return (
    <>
      {/* Destination dialogs — booking and gift-card balance, opened by items pointed at them */}
      <TableBookingDialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        vendorId={profile?.vendor_id}
        vendorWhatsapp={profile?.vendor_whatsapp}
        storeName={profile?.vendor_store_name}
      />
      <GiftCardBalanceDialog open={giftOpen} onOpenChange={setGiftOpen} vendorId={profile?.vendor_id} />

      {/* Brand bar styles — appearance-only skins over the vendor's items */}
      {['notch-dark', 'notch-pink'].includes(barStyle) ? (
        <div
          className="fixed bottom-0 left-0 right-0 z-50 flex justify-center px-4"
          style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        >
          {barStyle === 'notch-pink' ? <FoodpandaNotchBar {...barProps} /> : <NotchNavBar {...barProps} />}
        </div>
      ) : barStyle === 'bold-red-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><DoorDashNavBar {...barProps} /></div>
      ) : barStyle === 'cherry-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><ZomatoNavBar {...barProps} /></div>
      ) : barStyle === 'pakistan-notch' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><PakistanNotchBar {...barProps} /></div>
      ) : barStyle === 'orange-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><SkipTheDishesNavBar {...barProps} /></div>
      ) : barStyle === 'crimson-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><GrubhubNavBar {...barProps} /></div>
      ) : barStyle === 'teal-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><DeliverooNavBar {...barProps} /></div>
      ) : barStyle === 'coral-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><TalabatNavBar {...barProps} /></div>
      ) : barStyle === 'amber-bar' ? (
        <div className="fixed bottom-0 left-0 right-0 z-50"><EatEasyNavBar {...barProps} /></div>
      ) : barStyle === 'festive' ? (
        festiveBar
      ) : (
        /* Themeable branch (curved / flat / floating / pill) — the vendor's
           items in order; the cart item keeps its elevated bump + badge. */
        <div className={`fixed bottom-0 left-0 right-0 z-50 ${isDetached ? 'px-4' : ''}`}>
          <div
            className={`relative pt-3 px-6 ${isDetached ? 'shadow-[0_12px_32px_rgba(0,0,0,0.16)]' : 'shadow-[0_-4px_20px_rgba(0,0,0,0.1)]'}`}
            style={{ ...barShape, paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-end justify-between relative">
              {items.map((item) => {
                if (item.system === 'cart') {
                  return (
                    <button
                      key={item.id}
                      className="flex flex-col items-center relative shrink-0"
                      style={{ marginTop: '-32px' }}
                      onClick={() => runItem(item)}
                    >
                      <div
                        className="w-16 h-16 rounded-full flex items-center justify-center shadow-lg relative"
                        style={{ background: `linear-gradient(135deg, ${design.primary_color || '#EC4899'}, ${design.accent_color || '#F43F5E'})`, border: '4px solid white' }}
                      >
                        <FooterNavIcon icon={item.icon} color="#FFFFFF" size={28} fallback={ShoppingCart} className={iconFill} />
                        {cart.length > 0 && (
                          <div
                            className="absolute -top-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-md"
                            style={{ backgroundColor: activeColor }}
                          >
                            {cart.length}
                          </div>
                        )}
                      </div>
                      {showLabels && (
                        <span className={`${labelClass} mt-1 font-semibold truncate max-w-[76px]`} style={{ color: activeColor }}>{item.label}</span>
                      )}
                    </button>
                  );
                }
                return (
                  <button
                    key={item.id}
                    className="flex flex-col items-center flex-1 min-w-0 px-0.5"
                    onPointerDown={() => setPressed(item.id)}
                    onPointerUp={() => setPressed(null)}
                    onPointerLeave={() => setPressed(null)}
                    onPointerCancel={() => setPressed(null)}
                    onClick={() => runItem(item)}
                  >
                    <FooterNavIcon
                      icon={item.icon}
                      color={pressed === item.id ? activeColor : restingColor(item)}
                      size={24}
                      fallback={resolveFooterNavIcon(item.icon?.name)?.Icon}
                      className={iconFill}
                    />
                    {showLabels && (
                      <span
                        className={`${labelClass} mt-1 truncate max-w-full`}
                        style={{ color: pressed === item.id ? activeColor : restingColor(item) }}
                      >
                        {item.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}