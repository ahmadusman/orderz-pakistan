import { toast } from '@/lib/dialogs';
import React, { useEffect, useState } from 'react';
import {
  OUT_OF_AREA_MESSAGE, PREPAID_REQUIRED_MESSAGE, NO_PREPAY_MESSAGE, isPrepaidMethod,
} from '@/lib/deliveryArea';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Minus, Plus, X, MapPin, LocateFixed } from 'lucide-react';
import GiftCardCheckout from '@/components/giftcard/GiftCardCheckout';
import ScheduledOrderPicker from '@/components/checkout/ScheduledOrderPicker';
import BankTransferDetails from '@/components/checkout/BankTransferDetails';
import ManualTransferDetails from '@/components/checkout/ManualTransferDetails';
import TipSelector from '@/components/checkout/TipSelector';
import SavedAddressPicker from '@/components/checkout/SavedAddressPicker';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Leaflet's default marker icons break under bundlers — point them at a CDN once.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});
import { resolveTip, tipSettingsOf, toCents } from '@/lib/tipMath';
import { vendorTaxFor } from '@/lib/taxAuthority';

// Turn a pinned point into one short readable line (OpenStreetMap / Nominatim),
// so the pinned spot also fills the "Delivery Address" text. Best-effort: a
// failed lookup just leaves the typed address as-is.
async function reverseGeocode(lat, lng) {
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

// Karachi — last-resort map center only when neither a pin, the store, nor GPS
// is known. Normally the map opens on the store's own location.
const PICKER_FALLBACK_CENTER = { lat: 24.8607, lng: 67.0011 };

// Tap anywhere on the map to drop / move the pin.
function PinClickHandler({ onSet }) {
  useMapEvents({ click: (e) => onSet({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// The map mounts inside a dialog that fades/scales in, so Leaflet first measures
// the canvas at the wrong size and renders blank. Re-measure a few times after
// it appears, and recenter when the pin moves.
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

// Customer-facing "pin your delivery spot on a map" dialog. Tap the map to drop
// the pin, or jump to the device GPS. On confirm it hands back { lat, lng,
// address } — the coordinates become the order's delivery_location (what the
// rider map and the WhatsApp map link use) and the address fills the text box.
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
    const address = await reverseGeocode(pos.lat, pos.lng);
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
                <PinClickHandler onSet={setPos} />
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

/**
 * Checkout dialog used by WebMenu (and the Foodgo layout on WebMenu).
 * Extracted into its own component so the Foodgo branch can reuse it
 * without duplicating the ~120-line dialog markup.
 */
export default function WebMenuCheckoutDialog({
  open, onOpenChange, cart, updateQuantity, currency,
  calculateSubtotal, calculateDeliveryFee, calculateTax, calculateTotal,
  calculateGiftCardDiscount, calculateFinalTotal,
  appliedGiftCard, setAppliedGiftCard,
  orderForm, setOrderForm, orderType, advanceMode,
  profile, vendorId, placeOrderMutation, orderingDisabled, customerUser,
  isStoreOpen = true,
  // The typed address sits outside the vendor's delivery area (checked live by
  // WebMenu). Delivery is then impossible; pickup/scheduled must be prepaid.
  outsideDeliveryArea = false,
}) {
  const [mapOpen, setMapOpen] = useState(false);
  // Mirrors the server's own rule (base44/shared/storeOpen.ts): while the store
  // is closed, DELIVERY cannot be placed. This only mirrors it — the server
  // rejects the order regardless of what this button allows.
  const deliveryBlocked = !isStoreOpen && orderType === 'delivery';
  const outOfAreaDelivery = outsideDeliveryArea && orderType === 'delivery';
  const prepaidOnly = outsideDeliveryArea;
  const pmMethods = profile?.vendor_payment_methods || {};
  const paymentOptions = [
    pmMethods.payfast?.enabled && { value: 'payfast', label: 'Pay online — Card / Wallet / Raast (PayFast)' },
    pmMethods.square?.enabled && { value: 'square', label: 'Credit / Debit Card (Square)' },
    pmMethods.stripe?.enabled && { value: 'stripe', label: 'Credit / Debit Card (Stripe)' },
    pmMethods.paypal?.enabled && { value: 'paypal', label: 'PayPal' },
    pmMethods.bank_transfer?.enabled && { value: 'bank_transfer', label: 'Interac e-Transfer' },
    pmMethods.raast?.enabled && { value: 'raast', label: 'Raast' },
    pmMethods.jazzcash?.enabled && { value: 'jazzcash', label: 'JazzCash' },
    pmMethods.easypaisa?.enabled && { value: 'easypaisa', label: 'EasyPaisa' },
    pmMethods.cash_on_delivery?.enabled && { value: 'cash', label: 'Cash on Delivery' },
    pmMethods.card_on_delivery?.enabled && { value: 'card_on_delivery', label: 'Card on Delivery' },
    { value: 'cash', label: 'Cash' },
  ].filter(Boolean);
  const allowedPaymentOptions = prepaidOnly
    ? paymentOptions.filter((o) => isPrepaidMethod(o.value))
    : paymentOptions;
  const prepaidAvailable = allowedPaymentOptions.length > 0;
  // A pay-at-store method chosen before the address moved out of area is
  // replaced by the first prepaid one the store offers.
  useEffect(() => {
    if (!prepaidOnly) return;
    if (allowedPaymentOptions.some((o) => o.value === orderForm.payment_method)) return;
    if (allowedPaymentOptions[0]) {
      setOrderForm((p) => ({ ...p, payment_method: allowedPaymentOptions[0].value }));
    }
  }, [prepaidOnly, orderForm.payment_method]);
  // Tip preview — same integer-cent math as the server (display only; the
  // server recomputes from the choice). Web checkout has no coupon discount.
  const tipPreview = resolveTip({
    request: orderForm, settings: tipSettingsOf(profile),
    subtotal: calculateSubtotal(), discountAmount: 0, taxAmount: calculateTax(),
  });
  const tipAmount = tipPreview.tip_amount || 0;
  const withTip = (n) => (toCents(n) + toCents(tipAmount)) / 100;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="fixed max-w-none w-full p-0 gap-0 border-0 rounded-none sm:rounded-none bg-white text-gray-900"
        style={{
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
        {/* Full-screen checkout: fixed header with the close control, scrolling body. */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-gray-200 bg-white">
          <div className="min-w-0">
            <DialogTitle className="text-lg sm:text-xl font-bold leading-tight">Checkout</DialogTitle>
            <DialogDescription className="text-xs text-gray-500 mt-0.5">Complete your order details</DialogDescription>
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

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-5 w-full max-w-lg mx-auto">
          {/* Cart summary */}
          <div className="space-y-2">
            {cart.map(item => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => updateQuantity(item.id, -1)} className="w-6 h-6 rounded-full border flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                    <span className="w-5 text-center font-medium">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.id, 1)} className="w-6 h-6 rounded-full border flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                  </div>
                  <span className="text-gray-800">{item.name}</span>
                </div>
                <span className="font-semibold">{currency} {item.total.toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="border-t pt-3 space-y-1 text-sm">
            <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>{currency} {calculateSubtotal().toFixed(2)}</span></div>
            {calculateDeliveryFee() > 0 && <div className="flex justify-between text-gray-600"><span>Delivery</span><span>{currency} {calculateDeliveryFee().toFixed(2)}</span></div>}
            {calculateTax() > 0 && <div className="flex justify-between text-gray-600"><span>{vendorTaxFor(profile, orderForm.payment_method).label}</span><span>{currency} {calculateTax().toFixed(2)}</span></div>}
            {tipAmount > 0 && <div className="flex justify-between text-gray-600"><span>Tip{tipPreview.tip_percent ? ` (${tipPreview.tip_percent}%)` : ''}</span><span>{currency} {tipAmount.toFixed(2)}</span></div>}
            <div className="flex justify-between font-bold text-gray-900 pt-2 border-t"><span>Total</span><span>{currency} {withTip(calculateTotal()).toFixed(2)}</span></div>
            {appliedGiftCard && (
              <div className="flex justify-between text-purple-700 font-medium"><span>Gift Card ({appliedGiftCard.code})</span><span>-{currency} {calculateGiftCardDiscount().toFixed(2)}</span></div>
            )}
            {appliedGiftCard && (
              <div className="flex justify-between font-bold text-gray-900 pt-2 border-t"><span>Amount Due</span><span>{currency} {withTip(calculateFinalTotal()).toFixed(2)}</span></div>
            )}
          </div>

          <TipSelector
            profile={profile}
            deliveryType={orderType}
            subtotal={calculateSubtotal()}
            discountAmount={0}
            taxAmount={calculateTax()}
            currency={currency}
            value={orderForm}
            onChange={(next) => setOrderForm(p => ({ ...p, ...next }))}
          />

          {/* Gift Card */}
          <GiftCardCheckout
            currency={currency}
            total={calculateTotal()}
            vendorId={vendorId}
            onApplied={(gc) => setAppliedGiftCard(gc)}
            onRemoved={() => setAppliedGiftCard(null)}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input value={orderForm.customer_name} onChange={e => setOrderForm(p => ({...p, customer_name: e.target.value}))} placeholder="Your name" />
            </div>
            <div className="space-y-1.5">
              <Label>Phone *</Label>
              <Input value={orderForm.customer_phone} onChange={e => setOrderForm(p => ({...p, customer_phone: e.target.value}))} placeholder="+1 555 0100" />
            </div>
          </div>

          {/* Kept on screen for an out-of-area customer (even once delivery is
              blocked) so the reason sits under the address they entered. */}
          {(orderType === 'delivery' || prepaidOnly) && (
            <div className="space-y-1.5">
              {/* Signed-in customers pick a saved address; typing a new one
                  still works exactly as before. */}
              <SavedAddressPicker
                user={customerUser}
                onPick={(a) => setOrderForm(p => ({
                  ...p,
                  customer_address: a.address,
                  delivery_location: Number.isFinite(a.lat) && Number.isFinite(a.lng) ? { lat: a.lat, lng: a.lng } : p.delivery_location,
                }))}
              />
              <Label>Delivery Address *</Label>
              <Textarea value={orderForm.customer_address} onChange={e => setOrderForm(p => ({...p, customer_address: e.target.value}))} placeholder="Enter your delivery address" rows={2} />
              {/* Pin the exact delivery spot on a map — the coordinates become the
                  order's location (rider map + WhatsApp map link) and fill the box. */}
              <Button type="button" variant="outline" size="sm" onClick={() => setMapOpen(true)} className="w-full">
                <MapPin className="mr-1.5 h-4 w-4" />Pick location on map
              </Button>
              {orderForm.delivery_location && Number.isFinite(orderForm.delivery_location.lat) && (
                <p className="text-xs font-medium text-emerald-700">📍 Location pinned on map</p>
              )}
              <MapLocationPicker
                open={mapOpen}
                onOpenChange={setMapOpen}
                initial={orderForm.delivery_location}
                defaultCenter={profile?.vendor_location}
                onConfirm={({ lat, lng, address }) => setOrderForm(p => ({
                  ...p,
                  delivery_location: { lat, lng },
                  customer_address: address || p.customer_address,
                }))}
              />
              {outsideDeliveryArea && (
                <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 flex items-start gap-2">
                  <span className="text-amber-600 font-bold leading-none mt-0.5">!</span>
                  <p className="text-xs font-semibold text-amber-900">{OUT_OF_AREA_MESSAGE}</p>
                </div>
              )}
            </div>
          )}

          {(advanceMode || orderForm.is_scheduled) && (
            <div className="space-y-1.5">
              <ScheduledOrderPicker
                value={orderForm.is_scheduled ? orderForm.scheduled_for : null}
                onChange={(d) => setOrderForm(p => ({ ...p, is_scheduled: d.is_scheduled, scheduled_for: d.scheduled_for, pickup_time: d.pickup_time || null }))}
                operatingHours={profile?.vendor_operating_hours}
                timezone={profile?.vendor_timezone}
                vendorId={vendorId}
                vendorSettings={{
                  scheduled_orders_enabled: profile?.scheduled_orders_enabled,
                  scheduled_orders_min_lead_time: profile?.scheduled_orders_min_lead_time,
                  scheduled_orders_max_days_ahead: profile?.scheduled_orders_max_days_ahead,
                  scheduled_orders_slot_interval: profile?.scheduled_orders_slot_interval,
                  scheduled_orders_max_per_slot: profile?.scheduled_orders_max_per_slot
                }}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Payment Method</Label>
            <Select value={orderForm.payment_method} onValueChange={v => setOrderForm(p => ({...p, payment_method: v}))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {allowedPaymentOptions
                  // PayFast charges the FULL order total, so it is never offered
                  // beside a partial gift card (same rule as the app checkout).
                  .filter((o) => !(o.value === 'payfast' && appliedGiftCard && calculateFinalTotal() > 0))
                  .map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {prepaidOnly && !prepaidAvailable && (
              <p className="text-xs font-semibold text-amber-800">{NO_PREPAY_MESSAGE}</p>
            )}
            {orderForm.payment_method === 'payfast' && (
              <p className="text-xs text-gray-600">
                Secure payment — after placing the order you are taken to PayFast to pay by card, wallet or Raast.
              </p>
            )}
          </div>

          {/* Bank transfer: tell the customer where to send the money */}
          {orderForm.payment_method === 'bank_transfer' && (
            <BankTransferDetails bank={profile.vendor_payment_methods?.bank_transfer} />
          )}

          {/* Manual wallets / Raast: same — where to send the money */}
          {['raast', 'jazzcash', 'easypaisa'].includes(orderForm.payment_method) && (
            <ManualTransferDetails
              method={orderForm.payment_method}
              data={profile.vendor_payment_methods?.[orderForm.payment_method]}
            />
          )}

          <div className="space-y-1.5">
            <Label>Special Instructions</Label>
            <Textarea value={orderForm.notes} onChange={e => setOrderForm(p => ({...p, notes: e.target.value}))} placeholder="Any special requests..." rows={2} />
          </div>

          {!isStoreOpen && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <span className="font-semibold">Closed.</span>{' '}
              {deliveryBlocked
                ? 'Not accepting delivery orders right now — please order during opening hours.'
                : 'Not accepting orders right now — please come back during opening hours.'}
            </div>
          )}

          <Button
            onClick={() => {
              if (orderingDisabled) { toast.info('🔒 Ordering is disabled for this menu.'); return; }
              if (deliveryBlocked) { toast.error('Closed — not accepting delivery orders right now.'); return; }
              if (outOfAreaDelivery) { toast.error(OUT_OF_AREA_MESSAGE); return; }
              if (prepaidOnly && !isPrepaidMethod(orderForm.payment_method)) {
                toast.error(prepaidAvailable ? PREPAID_REQUIRED_MESSAGE : NO_PREPAY_MESSAGE); return;
              }
              if (!orderForm.customer_name || !orderForm.customer_phone) { toast.info('Please fill name and phone'); return; }
              if (orderType === 'delivery' && !orderForm.customer_address) { toast.error('Please enter delivery address'); return; }
              if ((advanceMode || orderForm.is_scheduled) && !orderForm.scheduled_for) { toast.info('Please choose a date and time for your advance order'); return; }
              placeOrderMutation.mutate({ ...orderForm, delivery_type: orderType });
            }}
            disabled={placeOrderMutation.isPending || orderingDisabled || deliveryBlocked || outOfAreaDelivery || (prepaidOnly && !prepaidAvailable)}
            className="w-full bg-gray-900 hover:bg-gray-800 text-white h-12 text-base font-semibold"
          >
            {outOfAreaDelivery ? 'Delivery unavailable — outside area'
              : deliveryBlocked ? 'Closed — delivery unavailable'
              : orderingDisabled ? '🔒 Ordering Disabled'
              : placeOrderMutation.isPending ? 'Placing...'
              : `Place Order • ${currency} ${withTip(calculateFinalTotal()).toFixed(2)}`}
          </Button>
          <p className="text-xs text-center text-gray-400">
            {profile?.whatsapp_ordering_enabled === false
              ? 'Your order will be sent directly to the restaurant dashboard'
              : 'Order details will be sent via WhatsApp to the restaurant'}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}