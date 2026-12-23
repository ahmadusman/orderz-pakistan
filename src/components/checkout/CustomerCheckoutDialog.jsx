import { toast } from '@/lib/dialogs';
import { resolveSubmitDecision } from '@/lib/checkoutSubmit';
import { invokeErrorMessage, orderErrorMessage } from '@/lib/orderErrorMessage';
import { base44 } from '@/api/base44Client';
import FailedPaymentPanel from './FailedPaymentPanel';
import React, { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ScheduledOrderPicker from '@/components/checkout/ScheduledOrderPicker';
import DeliveryMap from '@/components/checkout/DeliveryMap';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import VendorSquareCheckout from './VendorSquareCheckout';
import BankTransferDetails from './BankTransferDetails';
import ManualTransferDetails from './ManualTransferDetails';
import TipSelector from './TipSelector';
import { resolveTip, tipSettingsOf, toCents } from '@/lib/tipMath';
import { vendorTaxFor } from '@/lib/taxAuthority';
import { Minus, Plus, X, Check, AlertCircle, Truck, ShoppingCart, Home, MapPin, Navigation, LocateFixed, Tag, CalendarDays, Star, Gift } from 'lucide-react';
import LoyaltyRedemptionDialog from './LoyaltyRedemptionDialog';
import { releaseLoyaltyReservation } from '@/lib/loyaltyReservation';
import GiftCardCheckout from '@/components/giftcard/GiftCardCheckout';
import { rememberCheckoutCustomer } from '@/lib/customerAddresses';
import UnclaimedBanner from '@/components/menu/UnclaimedBanner';
import { UNCLAIMED_ORDERING_MESSAGE } from '@/lib/claimStatus';
import {
  OUT_OF_AREA_MESSAGE, PREPAID_REQUIRED_MESSAGE, NO_PREPAY_MESSAGE, isPrepaidMethod,
} from '@/lib/deliveryArea';

// Extracted from CustomerMenu so the customer checkout (cart review, contact,
// delivery, payment, coupon, summary) lives in its own focused component and
// CustomerMenu stays under the platform's file-size limit. The Square card
// payment is wired in here.
// Leaflet's default marker icons break under bundlers — point them at a CDN once.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const PICKER_FALLBACK_CENTER = { lat: 24.8607, lng: 67.0011 }; // Karachi — last resort only.

// Turn a pinned point into one short readable address line (OpenStreetMap).
async function pickerReverseGeocode(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
    );
    if (!res.ok) return '';
    const data = await res.json();
    const a = data?.address || {};
    const line1 = [a.house_number, a.road || a.pedestrian].filter(Boolean).join(' ');
    const line2 = a.neighbourhood || a.suburb || a.city_district
      || a.city || a.town || a.village || a.municipality || '';
    const parts = [line1, line2].filter(Boolean);
    if (parts.length) return parts.join(', ');
    return (data?.display_name || '').split(',').slice(0, 3).map((s) => s.trim()).filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

function PickerPinClick({ onSet }) {
  useMapEvents({ click: (e) => onSet({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// Re-measure the Leaflet canvas after the dialog appears (it mounts mid-animation
// so Leaflet first sizes it wrong and renders blank), and recenter on the pin.
function PickerMapController({ center }) {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const timers = [60, 250, 500, 900].map((ms) => setTimeout(fix, ms));
    return () => timers.forEach(clearTimeout);
  }, [map]);
  useEffect(() => {
    if (center && Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      map.setView([center.lat, center.lng], map.getZoom() || 15, { animate: true });
    }
  }, [center?.lat, center?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// Tap-the-map delivery-location picker for the customer app checkout.
function MapLocationPicker({ open, onOpenChange, initial, defaultCenter, onConfirm }) {
  const [pos, setPos] = useState(initial || null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setPos(initial && Number.isFinite(initial.lat) ? initial : null);
  }, [open, initial?.lat, initial?.lng]);

  const useMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false); },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const confirm = async () => {
    if (!pos) return;
    setSaving(true);
    const address = await pickerReverseGeocode(pos.lat, pos.lng);
    setSaving(false);
    onConfirm?.({ lat: pos.lat, lng: pos.lng, address });
    onOpenChange(false);
  };

  const startCenter = pos
    || (defaultCenter && Number.isFinite(defaultCenter.lat) ? defaultCenter : PICKER_FALLBACK_CENTER);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-emerald-600" />Pin your delivery location
        </DialogTitle>
        <DialogDescription>
          Tap the map to drop a pin on your exact spot, or use your current location.
        </DialogDescription>
        <div className="space-y-3">
          <Button type="button" variant="outline" onClick={useMyLocation} disabled={locating} className="w-full">
            <LocateFixed className="mr-1.5 h-4 w-4" />
            {locating ? 'Finding you…' : 'Use my current location'}
          </Button>
          {open && (
            <div className="overflow-hidden rounded-lg border" style={{ height: 300 }}>
              <MapContainer
                center={[startCenter.lat, startCenter.lng]}
                zoom={15}
                scrollWheelZoom
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution="&copy; OpenStreetMap contributors"
                />
                {pos && Number.isFinite(pos.lat) && <Marker position={[pos.lat, pos.lng]} />}
                <PickerPinClick onSet={setPos} />
                <PickerMapController center={pos} />
              </MapContainer>
            </div>
          )}
          <p className="text-xs text-gray-500">
            {pos
              ? `Pinned: ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`
              : 'No location pinned yet — tap the map to set it.'}
          </p>
          <Button
            type="button"
            onClick={confirm}
            disabled={!pos || saving}
            className="w-full bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
          >
            {saving ? 'Saving…' : 'Confirm this location'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function CustomerCheckoutDialog({
  open, onOpenChange,
  cart, updateQuantity, removeFromCart,
  orderForm, setOrderForm,
  currentUser, profile, currency, vendorId,
  tableId, isWithinDeliveryZone, distanceFromRestaurant, customerLocation,
  handleGetLocation, gettingLocation,
  isStoreOpen, ordersPaused, pauseTimeRemaining,
  couponCode, setCouponCode, appliedCoupon, setAppliedCoupon, applyCoupon,
  calculateDiscount, calculateSubtotal, calculateDeliveryFee, calculateTax,
  calculateOtherFees, calculateTotal,
  validate, onPlaceOrder, isPlacingOrder,
  // Unclaimed listing (deep link / stale session): the cart stays viewable but
  // nothing can be submitted.
  orderingDisabled = false,
  // Device is offline: checkout is blocked (nothing is queued for later).
  offline = false,
  // The address the customer entered sits outside the vendor's delivery area
  // (checked live by the parent). Delivery is then impossible and pickup /
  // scheduled orders must be prepaid.
  outsideDeliveryArea = false,
  onCreatePendingOrder, onOrderComplete, onOrderCancelled
}) {
  const squareCheckoutRef = useRef(null);
  const [paying, setPaying] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  // Tip: previewed here with the SAME integer-cent math the server uses; the
  // server recomputes from the choice on createOrder, so this is display only.
  const tipSettings = tipSettingsOf(profile);
  const tipPreview = resolveTip({
    request: orderForm, settings: tipSettings,
    subtotal: calculateSubtotal(), discountAmount: calculateDiscount(), taxAmount: calculateTax(),
  });
  const tipAmount = tipPreview.tip_amount || 0;
  // ── Loyalty reward redemption — customer can spend points for a discount ──
  // Declared before loyaltyDiscount/totalWithTip, which read appliedLoyalty —
  // a const used before its declaration is a TDZ ReferenceError at render.
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const [appliedLoyalty, setAppliedLoyalty] = useState(null); // { discount_amount, reward, reservation_id }
  // A grant reward (free item / free delivery) is not a discount: the server adds
  // the item at zero, or zeroes the delivery fee. `discount_amount` carries only
  // what actually comes off the total (the waived fee), so the chip and summary
  // stay honest for all three reward shapes.
  const loyaltyGrant = appliedLoyalty?.grant || null;
  const loyaltyDiscount = appliedLoyalty?.discount_amount || 0;
  // The hold must be released when the checkout goes away without an order —
  // closing the sheet, or removing the reward from the × chip. A placed order
  // has already committed the hold, and a release is a no-op on a committed one.
  const loyaltyReservationRef = useRef(null);
  useEffect(() => {
    loyaltyReservationRef.current = appliedLoyalty?.reservation_id || null;
  }, [appliedLoyalty]);
  const releaseLoyaltyHold = (reason) => {
    const reservationId = loyaltyReservationRef.current;
    loyaltyReservationRef.current = null;
    if (reservationId) releaseLoyaltyReservation(vendorId, reservationId, reason);
  };
  const handleRemoveLoyalty = () => {
    releaseLoyaltyHold('customer_removed');
    setAppliedLoyalty(null);
  };
  useEffect(() => {
    if (open) return;
    // Checkout closed: free the hold (no deduction) and forget the reward so a
    // reopened checkout starts clean.
    releaseLoyaltyHold('checkout_closed');
    setAppliedLoyalty(null);
  }, [open]);
  const totalWithTip = Math.max(0, (toCents(calculateTotal()) + toCents(tipAmount) - toCents(loyaltyDiscount)) / 100);
  // ── Gift card tender — the customer's card pays the bill, fully or partly ──
  const [appliedGiftCard, setAppliedGiftCard] = useState(null); // { code, amount, card_id }
  const giftCardApplied = appliedGiftCard ? Math.min(appliedGiftCard.amount || 0, totalWithTip) : 0;
  const amountDue = Math.max(0, (toCents(totalWithTip) - toCents(giftCardApplied)) / 100);
  const giftCardCoversAll = totalWithTip > 0 && amountDue < 0.01;
  // A fully covered order still has to be created with a method the server
  // accepts (cash/COD/bank/square) — the card is charged against it right
  // after, and the order ends up recorded as paid by gift card.
  const pm = profile?.vendor_payment_methods || {};
  const firstEnabledMethod = pm.cash_on_delivery?.enabled ? 'cash'
    : pm.bank_transfer?.enabled ? 'bank_transfer'
    : pm.card_on_delivery?.enabled ? 'card_on_delivery'
    : pm.square?.enabled ? 'square' : 'cash';

  // ── Delivery area ────────────────────────────────────────────────────────
  // Out of area: delivery is impossible for this address, and pickup /
  // scheduled orders are prepaid only — never cash or card at the door. The
  // server refuses both, so this only mirrors (and explains) its rules.
  const deliveryBlocked = !isWithinDeliveryZone || outsideDeliveryArea;
  const prepaidOnly = outsideDeliveryArea && !tableId;
  const paymentOptions = [
    pm.payfast?.enabled && { value: 'payfast', label: 'Pay online — Card / Wallet / Raast (PayFast)' },
    pm.square?.enabled && { value: 'square', label: 'Credit / Debit Card (Square)' },
    pm.stripe?.enabled && { value: 'stripe', label: 'Credit / Debit Card (Stripe)' },
    pm.paypal?.enabled && { value: 'paypal', label: 'PayPal' },
    pm.bank_transfer?.enabled && { value: 'bank_transfer', label: 'Interac e-Transfer' },
    pm.raast?.enabled && { value: 'raast', label: 'Raast' },
    pm.jazzcash?.enabled && { value: 'jazzcash', label: 'JazzCash' },
    pm.easypaisa?.enabled && { value: 'easypaisa', label: 'EasyPaisa' },
    pm.cash_on_delivery?.enabled && { value: 'cash', label: 'Cash on Delivery' },
    pm.card_on_delivery?.enabled && { value: 'card_on_delivery', label: 'Card on Delivery' },
  ].filter(Boolean);
  const allowedPaymentOptions = prepaidOnly
    ? paymentOptions.filter((o) => isPrepaidMethod(o.value))
    : paymentOptions;
  // No prepaid method at all = pickup/scheduled is not possible from here.
  const prepaidAvailable = allowedPaymentOptions.length > 0;
  // A pay-at-store method selected before the address moved out of area is
  // replaced by the first prepaid one the store offers.
  useEffect(() => {
    if (!prepaidOnly) return;
    if (allowedPaymentOptions.some((o) => o.value === orderForm.payment_method)) return;
    if (allowedPaymentOptions[0]) {
      setOrderForm((f) => ({ ...f, payment_method: allowedPaymentOptions[0].value }));
    }
  }, [prepaidOnly, orderForm.payment_method]);
  // An online card charge always takes the FULL order total, so it cannot be
  // combined with a partial gift card — never charge a card for money the
  // customer already covered with the gift card.
  useEffect(() => {
    if (!appliedGiftCard || giftCardCoversAll) return;
    if (!['square', 'payfast'].includes(orderForm.payment_method)) return;
    setOrderForm((f) => ({
      ...f,
      payment_method: pm.cash_on_delivery?.enabled ? 'cash'
        : pm.bank_transfer?.enabled ? 'bank_transfer'
        : pm.card_on_delivery?.enabled ? 'card_on_delivery' : 'cash',
    }));
  }, [appliedGiftCard, giftCardCoversAll, orderForm.payment_method]);
  // Square card form readiness — Place Order is disabled while the card form
  // is loading or failed, so nobody submits an order that cannot be paid.
  const [squareReady, setSquareReady] = useState(false);
  useEffect(() => { setSquareReady(false); }, [orderForm.payment_method]);

  // ── Failed card payment — persistent panel (replaces the failure toast) ──
  const [failedPayment, setFailedPayment] = useState(null); // { kind, orderId, detail }
  const [switching, setSwitching] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  // A stale panel or an uneaten gift card never survives the dialog closing.
  useEffect(() => { if (!open) { setFailedPayment(null); setAppliedGiftCard(null); } }, [open]);
  // Only methods the vendor enables AND that settle outside a capture flow —
  // Square itself is excluded (Try Again covers a fresh card charge).
  const switchMethods = [
    profile?.vendor_payment_methods?.cash_on_delivery?.enabled && { value: 'cash', label: 'Cash on Delivery' },
    profile?.vendor_payment_methods?.card_on_delivery?.enabled && { value: 'card_on_delivery', label: 'Card on Delivery' },
    profile?.vendor_payment_methods?.bank_transfer?.enabled && { value: 'bank_transfer', label: 'Interac e-Transfer' },
  ].filter(Boolean);

  const handleRetryPayment = async () => {
    if (!failedPayment || !squareCheckoutRef.current) return;
    setPaying(true);
    try {
      // Same order, same server-side idempotency guard — a retry can never
      // double-charge, even if the first charge quietly completed.
      const result = await squareCheckoutRef.current.confirmPayment(failedPayment.orderId);
      if (result.success) {
        setFailedPayment(null);
        onOrderComplete(result.order);
      } else {
        setFailedPayment({ kind: result.failure_kind || 'declined', orderId: failedPayment.orderId, detail: result.error });
      }
    } catch (e) {
      toast.error(invokeErrorMessage(e, 'Card payment failed. Please try again.'));
    } finally {
      setPaying(false);
    }
  };

  const handleSwitchMethod = async (method) => {
    if (!failedPayment) return;
    setSwitching(true);
    try {
      const res = await base44.functions.invoke('updateOrderStatus', {
        action: 'switch_payment_method',
        order_id: failedPayment.orderId,
        payment_method: method,
      });
      const order = res.data?.order;
      if (res.data?.ok && order) {
        setFailedPayment(null);
        onOrderComplete(order);
      } else {
        toast.error(orderErrorMessage(res, 'Could not switch payment method. Please try again.'));
      }
    } catch (e) {
      toast.error(invokeErrorMessage(e, 'Could not switch payment method. Please try again.'));
    } finally {
      setSwitching(false);
    }
  };

  const handleCancelFailedOrder = async () => {
    if (!failedPayment) return;
    setCancelling(true);
    try {
      const res = await base44.functions.invoke('updateOrderStatus', {
        action: 'customer_cancel',
        order_id: failedPayment.orderId,
      });
      if (res.data?.ok) {
        setFailedPayment(null);
        onOrderCancelled?.();
      } else {
        toast.error(orderErrorMessage(res, 'Could not cancel this order. Please try again.'));
      }
    } catch (e) {
      toast.error(invokeErrorMessage(e, 'Could not cancel this order. Please try again.'));
    } finally {
      setCancelling(false);
    }
  };

  // Theme tokens — read from the vendor's design_config so the checkout matches
  // the menu. Defaults reproduce today's hardcoded checkout EXACTLY (blue-600
  // price/total, green-600 success, red-600 remove, slate-900 CTA, rounded-lg
  // dialog). A vendor who never themed sees no change; a themed vendor sees
  // their colours. The dialog renders in a Radix portal (outside the menu's
  // theme wrapper), so tokens are applied as inline styles, not CSS vars.
  const dconf = profile?.design_config || {};
  const ckPrimary = dconf.primary_color || '#2563EB';   // text-blue-600
  const ckSuccess = dconf.color_success || '#16A34A';    // text-green-600
  const ckDanger = dconf.color_danger || '#DC2626';      // text-red-600
  const ckWarning = dconf.color_warning || '#EA580C';   // orange-600 (delivery-zone / no-slots)
  const ckInfo = dconf.color_info || '#4F46E5';        // indigo-600 (advance-order mode)
  const ckFont = dconf.font_family || null;
  const hasPrimary = !!dconf.primary_color;
  // No separate success/danger BG token exists in the registry, so the
  // positive/negative boxes derive a tint from the semantic colour
  // (deterministic, tracks the vendor's palette). Defaults land on today's
  // green-50/200/900 surfaces.
  const ckSuccessBg = `color-mix(in srgb, ${ckSuccess} 12%, #FFFFFF)`;
  const ckSuccessBorder = `color-mix(in srgb, ${ckSuccess} 30%, #FFFFFF)`;
  const ckSuccessText = `color-mix(in srgb, ${ckSuccess} 60%, #000000)`;
  // Warning + info tints — same deterministic derivation as success so the
  // "Outside Delivery Zone" (orange) and "Advance Order" (indigo) boxes track
  // the vendor's palette instead of staying hardcoded Tailwind colours.
  const ckWarningBg = `color-mix(in srgb, ${ckWarning} 12%, #FFFFFF)`;
  const ckWarningBorder = `color-mix(in srgb, ${ckWarning} 30%, #FFFFFF)`;
  const ckWarningText = `color-mix(in srgb, ${ckWarning} 60%, #000000)`;
  const ckInfoBg = `color-mix(in srgb, ${ckInfo} 12%, #FFFFFF)`;
  const ckInfoBorder = `color-mix(in srgb, ${ckInfo} 30%, #FFFFFF)`;
  const ckInfoText = `color-mix(in srgb, ${ckInfo} 60%, #000000)`;
  const ckRadius = dconf.card_border_radius != null ? Number(dconf.card_border_radius) : null;
  // Readable foreground for a primary-coloured button (only used when themed).
  const ckPrimaryFg = (() => {
    const h = ckPrimary.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#FFFFFF';
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#FFFFFF';
  })();
  const btnShape = dconf.button_shape; // pill | rounded | square
  const btnRadius = btnShape === 'pill' ? 999 : btnShape === 'square' ? 0 : btnShape === 'rounded' ? 8 : null;
  const dialogStyle = {
    ...(ckFont ? { fontFamily: `'${ckFont}', ui-sans-serif, system-ui, sans-serif` } : {}),
    ...(ckRadius != null ? { borderRadius: `${ckRadius}px` } : {}),
  };
  const placeOrderStyle = {
    ...(hasPrimary ? { background: ckPrimary, color: ckPrimaryFg } : {}),
    ...(btnRadius != null ? { borderRadius: `${btnRadius}px` } : {}),
  };

  const handlePlaceOrder = async () => {
    // An unclaimed listing can never accept an order — say why, submit nothing.
    if (orderingDisabled) { toast.info(UNCLAIMED_ORDERING_MESSAGE); return; }
    // Delivery area: an out-of-area address can never be delivered to, and a
    // pickup/scheduled order from there must be prepaid.
    if (orderForm.delivery_type === 'delivery' && deliveryBlocked) { toast.error(OUT_OF_AREA_MESSAGE); return; }
    if (prepaidOnly && !giftCardCoversAll && !isPrepaidMethod(orderForm.payment_method)) {
      toast.error(prepaidAvailable ? PREPAID_REQUIRED_MESSAGE : NO_PREPAY_MESSAGE);
      return;
    }
    // resolveSubmitDecision enforces the { ok, error } contract and catches a
    // raw boolean validate() return (the original bug) instead of silently
    // skipping — so a contract drift surfaces a real message, not a bare icon.
    const decision = resolveSubmitDecision(validate(orderForm));
    if (decision.action !== 'place') { toast.error(decision.error); return; }

    // Keep the signed-in customer's own record current — the SAME write-back the
    // web checkout runs (rememberCheckoutCustomer): name, phone, and the
    // delivery address actually used (newest first, five max, de-duped). This is
    // what the next checkout pre-fills from. Best-effort and never awaited: a
    // failure here must never block or delay the order.
    if (currentUser) {
      rememberCheckoutCustomer({
        name: orderForm.customer_name,
        phone: orderForm.customer_phone,
        address: orderForm.delivery_type === 'delivery' ? orderForm.customer_address : '',
        lat: orderForm.delivery_location?.lat,
        lng: orderForm.delivery_location?.lng,
      }).catch(() => {});
    }

    // Attach the loyalty reward HOLD (if any) to the order data. The server
    // claims that reservation and deducts the points as part of placing the
    // order — nothing has been deducted while the customer was checking out.
    const orderDataWithLoyalty = {
      ...orderForm,
      // A fully gift-card-covered order is created under a server-accepted
      // method, then the card is charged against it (see CustomerMenu) — no
      // card gateway is ever charged for money the gift card already covered.
      payment_method: giftCardCoversAll ? firstEnabledMethod : orderForm.payment_method,
      loyalty_discount_amount: loyaltyDiscount || undefined,
      loyalty_reward_id: appliedLoyalty?.reward?.id || undefined,
      loyalty_reservation_id: appliedLoyalty?.reservation_id || undefined,
      gift_card_code: appliedGiftCard?.code || null,
      gift_card_amount: giftCardApplied || 0,
    };

    // Square: create-pending-order-then-charge pattern. The
    // widget tokenises the card in the browser; the server-side charge reads
    // the amount from the stored order, never from the client.
    if (orderDataWithLoyalty.payment_method === 'square' && !appliedGiftCard) {
      if (!squareCheckoutRef.current) {
        toast.info('Secure payment is still loading. Please wait a moment and try again.');
        return;
      }
      setPaying(true);
      try {
        const order = await onCreatePendingOrder(orderDataWithLoyalty);
        if (!order?.id) { toast.error('Could not start your order. Please try again.'); return; }
        const result = await squareCheckoutRef.current.confirmPayment(order.id);
        if (!result.success) {
          // Persistent full-takeover panel, not a toast — the customer sees
          // exactly why nothing was confirmed, with a way forward on the
          // SAME order (retry / switch method / cancel).
          setFailedPayment({ kind: result.failure_kind || 'declined', orderId: order.id, detail: result.error });
          return;
        }
        onOrderComplete(result.order || order);
      } catch (e) {
        toast.error(invokeErrorMessage(e, 'Card payment failed. Please try again.'));
      } finally {
        setPaying(false);
      }
      return;
    }

    onPlaceOrder(orderDataWithLoyalty);
  };

  const placeDisabled = offline || orderingDisabled || isPlacingOrder || paying || cart.length === 0 || !isStoreOpen
    || (ordersPaused && pauseTimeRemaining > 0)
    || (orderForm.delivery_type === 'delivery' && deliveryBlocked)
    || (prepaidOnly && !prepaidAvailable && !giftCardCoversAll)
    || (orderForm.payment_method === 'square' && !squareReady && !appliedGiftCard);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="fixed max-w-none w-full p-0 gap-0 border-0 rounded-none sm:rounded-none bg-white text-gray-900"
        style={{
          ...dialogStyle,
          // Full-screen surface: explicit inset + opaque background so the
          // checkout can never fall back to the dimmed overlay (transparent
          // black) or an un-finished slide/fade animation.
          position: 'fixed', inset: 0, left: 0, top: 0, right: 0, bottom: 0,
          transform: 'none', translate: 'none', animation: 'none', opacity: 1,
          zIndex: 60, background: '#ffffff', color: '#111827',
          width: '100vw', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh',
          borderRadius: 0, padding: 0, gap: 0, border: 0,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        {/* Unclaimed listing: the same warning the menu shows, on the cart too. */}
        {orderingDisabled && <UnclaimedBanner />}

        {/* Full-screen checkout: the header stays put and carries the close
            control, the body scrolls, so nothing ends up cut off off-screen. */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-gray-200 bg-white">
          <div className="min-w-0">
            <DialogTitle className="text-lg sm:text-xl font-bold leading-tight">Checkout</DialogTitle>
            <DialogDescription className="text-xs text-gray-500 mt-0.5">Review your order and complete checkout</DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange?.(false)}
            aria-label="Close checkout"
            className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-6 w-full max-w-2xl mx-auto">
          {/* Cart Items */}
          <div>
            <h3 className="font-semibold text-lg mb-3">Your Order</h3>
            <div className="space-y-2">
              {cart.length === 0 ? (
                <p className="text-center text-gray-500">Your cart is empty.</p>
              ) : (
                cart.map((item) => (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex-1">
                      <p className="font-medium">{item.name}</p>
                      {item.variation && (
                        <p className="text-xs text-gray-600">Size: {item.variation.name}</p>
                      )}
                      {(item.customizations && item.customizations.length > 0) && (
                        <p className="text-xs text-gray-500">
                          {item.customizations.map(c => `${c.group}: ${c.name}`).join(', ')}
                        </p>
                      )}
                      {(item.preferences && item.preferences.length > 0) && (
                        <p className="text-xs text-gray-500">
                          Preferences: {item.preferences.map(p => p.name).join(', ')}
                        </p>
                      )}
                      {(item.addons && item.addons.length > 0) && (
                        <p className="text-xs text-gray-500">Addons: {item.addons.map(a => a.name).join(', ')}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateQuantity(item.id, -1)}
                          className="h-6 w-6 p-0"
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="text-sm font-medium">{item.quantity}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateQuantity(item.id, 1)}
                          className="h-6 w-6 p-0"
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold" style={{ color: ckPrimary }}>
                        {currency} {item.total.toFixed(2)}
                      </p>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => removeFromCart(item.id)}
                        className="mt-1 hover:opacity-80 h-6 px-2"
                        style={{ color: ckDanger }}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Customer Information */}
          <div className="space-y-4">
            <h3 className="font-semibold text-lg">Contact Information</h3>

            {currentUser && (
              <div className="border rounded-lg p-3" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5" style={{ color: ckSuccess }} />
                  <span className="font-semibold" style={{ color: ckSuccessText }}>Logged in as {currentUser.full_name}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Your Name *</Label>
                <Input
                  value={orderForm.customer_name}
                  onChange={(e) => setOrderForm({ ...orderForm, customer_name: e.target.value })}
                  placeholder="John Doe"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone Number *</Label>
                <Input
                  value={orderForm.customer_phone}
                  onChange={(e) => setOrderForm({ ...orderForm, customer_phone: e.target.value })}
                  placeholder="+92 300 1234567"
                />
              </div>
            </div>
          </div>

          {/* Delivery Type */}
          <div className="space-y-3">
            <h3 className="font-semibold text-lg">Order Type</h3>

            {orderForm.is_scheduled && (
              <div className="rounded-lg p-2 flex items-center gap-2" style={{ background: ckInfoBg, border: `1px solid ${ckInfoBorder}` }}>
                <CalendarDays className="w-4 h-4" style={{ color: ckInfo }} />
                <span className="text-xs font-semibold" style={{ color: ckInfoText }}>Advance Order Mode — pick a date &amp; time below</span>
              </div>
            )}

            {/* Out of area: pickup and scheduled orders still work, but only
                prepaid — say so where the customer chooses the order type. */}
            {prepaidOnly && (
              <div className="rounded-lg p-3 mb-3" style={{ background: ckWarningBg, border: `1px solid ${ckWarningBorder}` }}>
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5" style={{ color: ckWarning }} />
                  <p className="text-xs font-semibold" style={{ color: ckWarningText }}>
                    {prepaidAvailable ? PREPAID_REQUIRED_MESSAGE : NO_PREPAY_MESSAGE}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {!tableId && (profile.vendor_order_types || ['pickup','delivery']).includes('pickup') && (
                <Button variant={orderForm.delivery_type === 'pickup' ? 'default' : 'outline'} onClick={() => setOrderForm({ ...orderForm, delivery_type: 'pickup' })} className="flex-1 min-w-[120px] flex flex-col items-center gap-2 h-auto py-4">
                  <ShoppingCart className="w-5 h-5" /><span>Pickup</span>
                  {customerLocation && distanceFromRestaurant && (<span className="text-xs opacity-80">{distanceFromRestaurant.toFixed(1)} km</span>)}
                </Button>
              )}
              {!tableId && profile?.scheduled_orders_enabled !== false && (
                <Button variant={orderForm.is_scheduled ? 'default' : 'outline'} onClick={() => setOrderForm(prev => ({ ...prev, is_scheduled: !prev.is_scheduled, scheduled_for: !prev.is_scheduled ? prev.scheduled_for : null }))} className="flex-1 min-w-[120px] flex flex-col items-center gap-2 h-auto py-4">
                  <CalendarDays className="w-5 h-5" /><span>Advance</span>
                </Button>
              )}
              {!tableId && (profile.vendor_order_types || ['pickup','delivery']).includes('delivery') && (
                <Button
                  variant={orderForm.delivery_type === 'delivery' ? 'default' : 'outline'}
                  onClick={() => setOrderForm({ ...orderForm, delivery_type: 'delivery' })}
                  disabled={deliveryBlocked}
                  className="flex-1 min-w-[120px] flex flex-col items-center gap-2 h-auto py-4"
                >
                  <Truck className="w-5 h-5" /><span>Delivery</span>
                  {deliveryBlocked ? (
                    <span className="text-xs opacity-80">Unavailable here</span>
                  ) : customerLocation && distanceFromRestaurant && (
                    <span className="text-xs opacity-80">{distanceFromRestaurant?.toFixed(1)} km</span>
                  )}
                </Button>
              )}
              <Button
                variant={orderForm.delivery_type === 'dine_in' ? 'default' : 'outline'}
                onClick={() => setOrderForm({ ...orderForm, delivery_type: 'dine_in' })}
                className="flex-1 min-w-[120px] flex flex-col items-center gap-2 h-auto py-4"
                disabled={!!tableId}
              >
                <Home className="w-5 h-5" />
                <span>Dine-in</span>
              </Button>
            </div>
          </div>

          {/* Delivery Address — stays on screen for an out-of-area customer
              (even after delivery is blocked) so the reason sits under the
              address they entered, and correcting it clears the warning. */}
          {(orderForm.delivery_type === 'delivery' || prepaidOnly) && (
            <div className="space-y-3">
              <h3 className="font-semibold text-lg">Delivery Address</h3>

              {customerLocation && (
                <div className="border rounded-lg p-3" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5" style={{ color: ckSuccess }} />
                    <div className="flex-1">
                      <p className="font-semibold text-sm" style={{ color: ckSuccessText }}>GPS Location Set</p>
                      <p className="text-xs" style={{ color: ckSuccess }}>
                        {distanceFromRestaurant !== null && `${distanceFromRestaurant.toFixed(1)} km from restaurant`}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleGetLocation}
                      disabled={gettingLocation}
                    >
                      <Navigation className="w-4 h-4 mr-2" />
                      {gettingLocation ? 'Updating...' : 'Update'}
                    </Button>
                  </div>
                </div>
              )}

              {currentUser?.customer_delivery_addresses?.length > 0 && (
                <div className="space-y-2">
                  <Label>Saved Addresses</Label>
                  <div className="grid gap-2">
                    {currentUser.customer_delivery_addresses.map((address) => (
                      <Button
                        key={address.id}
                        variant={orderForm.customer_address === address.address ? 'default' : 'outline'}
                        className="justify-start h-auto py-3 px-4"
                        onClick={() => setOrderForm({
                          ...orderForm,
                          customer_address: address.address,
                          delivery_location: address.lat && address.lng ? { lat: address.lat, lng: address.lng } : null
                        })}
                      >
                        <div className="flex items-start gap-3 text-left">
                          <MapPin className="w-4 h-4 flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold">{address.label}</p>
                            <p className="text-xs opacity-80">{address.address}</p>
                          </div>
                          {address.is_default && (
                            <Badge className="ml-auto" variant="secondary">Default</Badge>
                          )}
                        </div>
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">Or modify the address below</p>
                </div>
              )}

              <div className="space-y-2">
                <Label>Delivery Address *</Label>
                <Textarea
                  value={orderForm.customer_address}
                  onChange={(e) => setOrderForm({ ...orderForm, customer_address: e.target.value })}
                  placeholder={customerLocation ? "Address auto-filled from GPS. You can edit if needed." : "Enter your complete delivery address"}
                  rows={3}
                />
                <p className="text-xs text-gray-500">
                  {customerLocation
                    ? "✓ Address from GPS. You can edit or add more details (apartment number, landmarks, etc.)"
                    : "Include building/apartment number, street name, and landmarks"
                  }
                </p>
                {outsideDeliveryArea && (
                  <div
                    role="alert"
                    className="rounded-lg p-3 flex items-start gap-2"
                    style={{ background: ckWarningBg, border: `1px solid ${ckWarningBorder}` }}
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" style={{ color: ckWarning }} />
                    <p className="text-xs font-semibold" style={{ color: ckWarningText }}>
                      {OUT_OF_AREA_MESSAGE}
                    </p>
                  </div>
                )}
              </div>

              {!customerLocation && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGetLocation}
                  disabled={gettingLocation}
                  className="w-full"
                >
                  <Navigation className="w-4 h-4 mr-2" />
                  {gettingLocation ? 'Getting Location...' : 'Use My Current Location'}
                </Button>
              )}

              {/* Tap a map to pin the exact delivery spot — sets the order's
                  delivery_location (rider map + WhatsApp link) and the address. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMapOpen(true)}
                className="w-full"
              >
                <MapPin className="w-4 h-4 mr-2" />Pick location on map
              </Button>
              <MapLocationPicker
                open={mapOpen}
                onOpenChange={setMapOpen}
                initial={orderForm.delivery_location}
                defaultCenter={profile?.vendor_location}
                onConfirm={({ lat, lng, address }) => setOrderForm((f) => ({
                  ...f,
                  delivery_location: { lat, lng },
                  customer_address: address || f.customer_address,
                }))}
              />

              {profile?.vendor_location && orderForm.delivery_location && (
                <DeliveryMap
                  restaurantLocation={profile.vendor_location}
                  deliveryLocation={orderForm.delivery_location}
                  restaurantName={profile.vendor_store_name}
                  deliveryAddress={orderForm.customer_address}
                />
              )}

              {orderForm.delivery_location && !profile?.vendor_location && (
                <div className="border rounded-lg p-3 flex items-center gap-2" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                  <Check className="w-5 h-5" style={{ color: ckSuccess }} />
                  <span className="text-sm" style={{ color: ckSuccessText }}>
                    Location captured: {orderForm.delivery_location.lat.toFixed(6)}, {orderForm.delivery_location.lng.toFixed(6)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Order Timing Selector (pickup & delivery) */}
          {!tableId && (
            <ScheduledOrderPicker value={orderForm.is_scheduled ? orderForm.scheduled_for : null} onChange={(d) => setOrderForm(prev => ({ ...prev, is_scheduled: d.is_scheduled, scheduled_for: d.scheduled_for, pickup_time: d.pickup_time || null }))} operatingHours={profile?.vendor_operating_hours} timezone={profile?.vendor_timezone} vendorId={vendorId} vendorSettings={{ scheduled_orders_enabled: profile?.scheduled_orders_enabled, scheduled_orders_min_lead_time: profile?.scheduled_orders_min_lead_time, scheduled_orders_max_days_ahead: profile?.scheduled_orders_max_days_ahead, scheduled_orders_slot_interval: profile?.scheduled_orders_slot_interval, scheduled_orders_max_per_slot: profile?.scheduled_orders_max_per_slot }} themeColors={{ success: ckSuccess, successBg: ckSuccessBg, successBorder: ckSuccessBorder, successText: ckSuccessText, warning: ckWarning, warningBg: ckWarningBg, warningBorder: ckWarningBorder, warningText: ckWarningText }} />
          )}

          {/* Gift card — pays the bill fully or partly */}
          <div className="space-y-3">
            <h3 className="font-semibold text-lg">Gift Card</h3>
            <GiftCardCheckout
              currency={currency}
              total={totalWithTip}
              vendorId={vendorId}
              onApplied={(gc) => setAppliedGiftCard(gc)}
              onRemoved={() => setAppliedGiftCard(null)}
            />
          </div>

          {/* Payment Method */}
          <div className="space-y-3">
            <h3 className="font-semibold text-lg">Payment Method</h3>
            {giftCardCoversAll ? (
              <div className="border rounded-lg p-3" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                <div className="flex items-center gap-2 text-sm" style={{ color: ckSuccessText }}>
                  <Gift className="w-4 h-4" style={{ color: ckSuccess }} />
                  <span className="font-medium">Paid in full with gift card — nothing due on this order.</span>
                </div>
              </div>
            ) : (
              <Select
                value={orderForm.payment_method}
                onValueChange={(value) => setOrderForm({ ...orderForm, payment_method: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allowedPaymentOptions
                    .filter((o) => !(['square', 'payfast'].includes(o.value) && appliedGiftCard))
                    .map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
            {prepaidOnly && !prepaidAvailable && (
              <p className="text-xs font-semibold" style={{ color: ckWarningText }}>{NO_PREPAY_MESSAGE}</p>
            )}
            {appliedGiftCard && !giftCardCoversAll && (
              <p className="text-xs text-gray-500">
                Pay the remaining {currency} {amountDue.toFixed(2)} with the method above.
              </p>
            )}
            {!giftCardCoversAll && orderForm.payment_method === 'payfast' && (
              <p className="text-xs text-gray-500">
                Secure payment — after placing the order you are taken to PayFast to pay by card, wallet or Raast.
              </p>
            )}
          </div>

          {/* Bank transfer: tell the customer where to send the money */}
          {!giftCardCoversAll && orderForm.payment_method === 'bank_transfer' && (
            <BankTransferDetails bank={profile.vendor_payment_methods?.bank_transfer} />
          )}

          {/* Manual wallets / Raast: same — where to send the money */}
          {!giftCardCoversAll && ['raast', 'jazzcash', 'easypaisa'].includes(orderForm.payment_method) && (
            <ManualTransferDetails
              method={orderForm.payment_method}
              data={profile.vendor_payment_methods?.[orderForm.payment_method]}
            />
          )}

          {/* Online payment widgets */}
          {!giftCardCoversAll && orderForm.payment_method === 'square' && !appliedGiftCard && (
            <VendorSquareCheckout
              ref={squareCheckoutRef}
              vendorId={vendorId}
              currency={currency}
              amount={calculateTotal()}
              onReadyChange={setSquareReady}
            />
          )}

          {/* Coupon */}
          <div className="space-y-3">
            <h3 className="font-semibold text-lg">Discount Coupon</h3>
            <div className="flex gap-2">
              <Input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Enter coupon code"
                disabled={!!appliedCoupon}
              />
              {appliedCoupon ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponCode('');
                  }}
                >
                  Remove
                </Button>
              ) : (
                <Button onClick={applyCoupon} disabled={!couponCode}>
                  Apply
                </Button>
              )}
            </div>
            {appliedCoupon && (
              <div className="border rounded-lg p-3" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                <div className="flex items-center gap-2" style={{ color: ckSuccessText }}>
                  <Tag className="w-4 h-4" style={{ color: ckSuccess }} />
                  <span className="font-medium">
                    {appliedCoupon.code} applied - You saved {currency} {calculateDiscount().toFixed(2)}!
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Loyalty Points Redemption */}
          {currentUser && (
            <div className="space-y-3">
              <h3 className="font-semibold text-lg">Loyalty Rewards</h3>
              {appliedLoyalty ? (
                <div className="border rounded-lg p-3" style={{ background: ckSuccessBg, borderColor: ckSuccessBorder }}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2" style={{ color: ckSuccessText }}>
                      <Star className="w-4 h-4" style={{ color: ckSuccess }} />
                      <span className="font-medium text-sm">
                        {appliedLoyalty.reward.reward_name} — {appliedLoyalty.points_held ?? appliedLoyalty.points_redeemed} pts reserved
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleRemoveLoyalty}
                      aria-label="Remove loyalty reward"
                      style={{ color: ckDanger }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs mt-1" style={{ color: ckSuccessText }}>
                    {loyaltyGrant?.type === 'free_item'
                      ? `Free ${loyaltyGrant.name || 'item'} added to your order — points are deducted when you place the order`
                      : loyaltyGrant?.type === 'free_delivery'
                        ? `Free delivery — you save ${currency} ${loyaltyDiscount.toFixed(2)} — points are deducted when you place the order`
                        : `You save ${currency} ${loyaltyDiscount.toFixed(2)} — points are deducted when you place the order`}
                  </p>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setLoyaltyOpen(true)}
                >
                  <Star className="w-4 h-4 mr-2 text-purple-600" />
                  Redeem my points for a reward
                </Button>
              )}
            </div>
          )}

          <TipSelector
            profile={profile}
            deliveryType={orderForm.delivery_type}
            subtotal={calculateSubtotal()}
            discountAmount={calculateDiscount()}
            taxAmount={calculateTax()}
            currency={currency}
            value={orderForm}
            onChange={(next) => setOrderForm({ ...orderForm, ...next })}
          />

          {/* Order Summary */}
          <div className="border-t pt-4 space-y-2">
            <h3 className="font-semibold text-lg mb-3">Order Summary</h3>

            <div className="flex justify-between text-sm">
              <span>Subtotal</span>
              <span>{currency} {calculateSubtotal().toFixed(2)}</span>
            </div>

            {orderForm.delivery_type === 'delivery' && calculateDeliveryFee() > 0 && (
              <div className="flex justify-between text-sm">
                <span>Delivery Fee</span>
                <span>{currency} {calculateDeliveryFee().toFixed(2)}</span>
              </div>
            )}

            {calculateTax() > 0 && (
              <div className="flex justify-between text-sm">
                <span>{vendorTaxFor(profile, orderForm.payment_method).label}</span>
                <span>{currency} {calculateTax().toFixed(2)}</span>
              </div>
            )}

            {(profile?.vendor_packaging_fee || 0) > 0 && (
              <div className="flex justify-between text-sm">
                <span>Packaging Fee</span>
                <span>{currency} {profile.vendor_packaging_fee.toFixed(2)}</span>
              </div>
            )}

            {calculateOtherFees() > 0 && (
              <div className="flex justify-between text-sm">
                <span>Other Fees</span>
                <span>{currency} {calculateOtherFees().toFixed(2)}</span>
              </div>
            )}

            {appliedCoupon && calculateDiscount() > 0 && (
              <div className="flex justify-between text-sm" style={{ color: ckSuccess }}>
                <span>Discount</span>
                <span>- {currency} {calculateDiscount().toFixed(2)}</span>
              </div>
            )}

            {loyaltyDiscount > 0 && (
              <div className="flex justify-between text-sm" style={{ color: ckSuccess }}>
                <span>Loyalty Reward</span>
                <span>- {currency} {loyaltyDiscount.toFixed(2)}</span>
              </div>
            )}

            {loyaltyGrant?.type === 'free_item' && (
              <div className="flex justify-between text-sm" style={{ color: ckSuccess }}>
                <span>Loyalty Reward</span>
                <span>Free {loyaltyGrant.name || 'item'}</span>
              </div>
            )}

            {tipAmount > 0 && (
              <div className="flex justify-between text-sm">
                <span>Tip{tipPreview.tip_percent ? ` (${tipPreview.tip_percent}%)` : ''}</span>
                <span>{currency} {tipAmount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-lg font-bold pt-2 border-t">
              <span>Total</span>
              <span style={{ color: ckPrimary }}>{currency} {totalWithTip.toFixed(2)}</span>
            </div>

            {giftCardApplied > 0 && (
              <div className="flex justify-between text-sm" style={{ color: ckSuccess }}>
                <span>Gift Card ({appliedGiftCard.code})</span>
                <span>- {currency} {giftCardApplied.toFixed(2)}</span>
              </div>
            )}

            {giftCardApplied > 0 && (
              <div className="flex justify-between font-bold pt-2 border-t">
                <span>Amount Due</span>
                <span style={{ color: ckPrimary }}>{currency} {amountDue.toFixed(2)}</span>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Special Instructions (Optional)</Label>
            <Textarea
              value={orderForm.notes}
              onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
              placeholder="Any special requests or dietary requirements..."
              rows={2}
            />
          </div>

          {/* Place Order Button */}
          {offline && (
            <p className="text-xs font-semibold text-center" style={{ color: '#B42318' }}>
              {"You're offline — reconnect to place your order."}
            </p>
          )}
          <Button
            onClick={handlePlaceOrder}
            disabled={placeDisabled}
            className="w-full h-12 text-lg hover:opacity-90"
            size="lg"
            style={placeOrderStyle}
          >
            {orderingDisabled ? (
              'Ordering Unavailable'
            ) : offline ? (
              'Offline — reconnect to order'
            ) : isPlacingOrder || paying ? (
              'Placing Order...'
            ) : ordersPaused && pauseTimeRemaining > 0 ? (
              <>
                ⏸️ Orders Paused - {Math.ceil(pauseTimeRemaining / 60)} min remaining
              </>
            ) : giftCardCoversAll ? (
              <>
                Place Order • Paid with Gift Card
              </>
            ) : (
              <>
                Place Order • {currency} {amountDue.toFixed(2)}
              </>
            )}
          </Button>

          <p className="text-xs text-center text-gray-500">
            By placing this order, you agree to send your order details via WhatsApp to the restaurant
          </p>
        </div>

        {/* Failed card payment — persistent full takeover (replaces the toast).
            The cart is only cleared after a resolution: a successful charge or
            a method switch (onOrderComplete), or a cancelled order
            (onOrderCancelled). */}
        {failedPayment && (
          <div className="absolute inset-0 z-20 bg-white rounded-lg overflow-y-auto">
            <FailedPaymentPanel
              kind={failedPayment.kind}
              detail={failedPayment.detail}
              total={totalWithTip}
              currency={currency}
              methods={switchMethods}
              bankTransfer={profile?.vendor_payment_methods?.bank_transfer}
              canManage={!!currentUser}
              busy={{ retry: paying, switch: switching, cancel: cancelling }}
              onTryAgain={handleRetryPayment}
              onSwitch={handleSwitchMethod}
              onCancel={handleCancelFailedOrder}
              onBack={() => setFailedPayment(null)}
            />
          </div>
        )}

        {loyaltyOpen && (
          <LoyaltyRedemptionDialog
            open={loyaltyOpen}
            onOpenChange={setLoyaltyOpen}
            vendorId={vendorId}
            currency={currency}
            subtotal={calculateSubtotal()}
            // The fulfilment this cart is using, so the server prices a free
            // delivery reward against the fee this order actually carries.
            deliveryType={orderForm.delivery_type}
            deliveryLocation={orderForm.delivery_location}
            // The cart is sent so the server prices the order itself — the
            // reward's value is never computed from a client amount.
            items={(cart ?? []).map((item) => ({
              menu_item_id: item.item_id,
              name: item.name,
              quantity: item.quantity,
              variation: item.variation?.name || '',
              addons: (item.addons || []).map((a) => a.name),
              customizations: (item.customizations || []).map((c) => ({
                group: c.group,
                option: c.name,
                price_adjustment: c.price_adjustment || 0,
              })),
            }))}
            currentUser={currentUser}
            onRedeem={(info) => setAppliedLoyalty(info)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}