import React, { useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, Polygon } from 'react-leaflet';
import L from 'leaflet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, Plus, Minus, X, ChevronLeft, ChevronRight, ShoppingCart } from 'lucide-react';

// Self-contained render helpers extracted from the WebMenu page so the page
// file stays under the edit-size limit. Pure functions only — no props from
// the page component's state besides what's passed explicitly.

// Fix leaflet default icon
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const restaurantIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});
const customerIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});

export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export function StarRating({ rating = 4.3, count = 0 }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} className={`w-4 h-4 ${i <= Math.floor(rating) ? 'text-yellow-400 fill-yellow-400' : i - 0.5 <= rating ? 'text-yellow-400 fill-yellow-200' : 'text-gray-300'}`} />
      ))}
      <span className="text-sm font-semibold text-gray-700 ml-1">{rating}</span>
      {count > 0 && <span className="text-sm text-gray-400">({count.toLocaleString()}+)</span>}
    </div>
  );
}

// `zones` (optional) draws the vendor's active DeliveryZone shapes under the
// markers: radius zones as a Circle (centre falls back to the store), polygon
// zones as a Polygon. Omit it and the map is exactly as before.
export function LocationMap({ restaurantLoc, customerLoc, restaurantName, zones = [], heightClass = 'h-48' }) {
  if (!restaurantLoc?.lat) return null;
  const center = customerLoc
    ? [(restaurantLoc.lat + customerLoc.lat) / 2, (restaurantLoc.lng + customerLoc.lng) / 2]
    : [restaurantLoc.lat, restaurantLoc.lng];
  const zoom = customerLoc ? 12 : 15;

  return (
    <div className={`${heightClass} rounded-xl overflow-hidden border border-gray-200`}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} zoomControl={false} scrollWheelZoom={false}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
        {(zones || []).filter(z => z && z.is_active !== false).map((zone) => {
          const pathOptions = { color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.15 };
          if (zone.zone_type === 'polygon' && (zone.polygon || []).length > 2) {
            return <Polygon key={zone.id} positions={zone.polygon.map(p => [p[0], p[1]])} pathOptions={pathOptions} />;
          }
          const lat = zone.center_lat ?? restaurantLoc.lat;
          const lng = zone.center_lng ?? restaurantLoc.lng;
          if (!zone.radius_km) return null;
          return <Circle key={zone.id} center={[lat, lng]} radius={zone.radius_km * 1000} pathOptions={pathOptions} />;
        })}
        <Marker position={[restaurantLoc.lat, restaurantLoc.lng]} icon={restaurantIcon}>
          <Popup>{restaurantName}</Popup>
        </Marker>
        {customerLoc && (
          <>
            <Marker position={[customerLoc.lat, customerLoc.lng]} icon={customerIcon}>
              <Popup>Your Location</Popup>
            </Marker>
            <Polyline
              positions={[[restaurantLoc.lat, restaurantLoc.lng], [customerLoc.lat, customerLoc.lng]]}
              color="#3B82F6" weight={3} dashArray="8 6"
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}

export function FeaturedItemsRow({ items, currency, onItemClick, designConfig }) {
  const [startIdx, setStartIdx] = useState(0);
  const visible = 5;
  const featured = items.filter(i => i.is_featured);
  if (!featured.length) return null;

  // Featured Story (featured_style: 'story') — large full-width hero cards,
  // one per dish, stacked. featured_max caps the band at 3-4 dishes so the
  // featured section gives the visual impact of a story layout without pushing
  // the rest of the menu six screens down. Falls through to the strip below
  // for every existing vendor (featured_style unset = strip).
  if (designConfig?.featured_style === 'story') {
    const maxShown = designConfig?.featured_max || 4;
    return (
      <div className="mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">{designConfig?.featured_title || 'Featured Items'}</h2>
        <div className="flex flex-col gap-6">
          {featured.slice(0, maxShown).map((item) => (
            <div
              key={item.id}
              className="cursor-pointer group rounded-xl overflow-hidden border border-gray-200 bg-white shadow-sm hover:shadow-md transition-shadow"
              onClick={() => onItemClick(item)}
            >
              <div className="relative bg-gray-100 aspect-video">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300 text-5xl">🍽️</div>
                )}
                <button
                  onClick={(e) => { e.stopPropagation(); onItemClick(item); }}
                  className="absolute bottom-3 right-3 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-md hover:scale-110 transition border border-gray-200"
                >
                  <Plus className="w-5 h-5 text-gray-700" />
                </button>
              </div>
              <div className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-bold text-gray-900">{item.name}</p>
                  {designConfig?.show_item_description !== false && item.description && (
                    <p className="text-sm text-gray-600 mt-1 line-clamp-2">{item.description}</p>
                  )}
                </div>
                <p className="font-bold text-gray-900 whitespace-nowrap">{currency} {item.base_price?.toFixed(2)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-gray-900">{designConfig?.featured_title || 'Featured Items'}</h2>
        <div className="flex gap-2">
          <button onClick={() => setStartIdx(Math.max(0, startIdx - 1))} disabled={startIdx === 0}
            className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center hover:bg-gray-50 disabled:opacity-30">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button onClick={() => setStartIdx(Math.min(featured.length - visible, startIdx + 1))} disabled={startIdx + visible >= featured.length}
            className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center hover:bg-gray-50 disabled:opacity-30">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2 hide-scrollbar">
        {featured.slice(startIdx, startIdx + visible).map((item, idx) => (
          <div key={item.id} className="cursor-pointer group flex-shrink-0" style={{ width: '160px' }} onClick={() => onItemClick(item)}>
            <div className="relative rounded-xl overflow-hidden bg-gray-100 aspect-square mb-2">
              {idx < 3 && designConfig?.show_most_liked_badge === true && (
                <div className={`absolute top-2 left-2 z-10 text-xs font-bold text-white px-2 py-0.5 rounded-full ${idx === 0 ? 'bg-green-600' : idx === 1 ? 'bg-green-600' : 'bg-green-600'}`}>
                  #{idx + 1} most liked
                </div>
              )}
              {item.image_url ? (
                <img src={item.image_url} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-300 text-4xl">🍽️</div>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); onItemClick(item); }}
                className="absolute bottom-2 right-2 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-md hover:scale-110 transition border border-gray-200"
              >
                <Plus className="w-4 h-4 text-gray-700" />
              </button>
            </div>
            <p className="font-semibold text-sm text-gray-900 leading-tight line-clamp-1">{item.name}</p>
            <p className="text-sm text-gray-600 mt-0.5">{currency} {item.base_price?.toFixed(2)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CategorySidebar({ categories, activeCategory, onSelect }) {
  return (
    <nav className="w-48 shrink-0 hidden lg:block">
      <div className="sticky top-24 space-y-1">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => onSelect(cat.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeCategory === cat.id ? 'bg-[var(--brand)] text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            {cat.name}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function MenuItemRow({ item, currency, onAdd, hover, designConfig, availability, flat = false }) {
  const dc = designConfig || {};
  const variant = dc.layout_item_card_style; // image_top | image_left | text_compact | large_photo | undefined
  const hideImage = dc.item_image_display === 'hide' || variant === 'text_compact';
  const cardBg = dc.card_bg_color || null;
  const cardRadius = dc.card_border_radius != null ? `${dc.card_border_radius}px` : null;
  const imgShape = dc.image_shape === 'square' ? 'rounded-none' : dc.image_shape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const displayPrice = item.has_discount && item.discount_value > 0
    ? (item.discount_type === 'percentage'
      ? (item.base_price * (1 - item.discount_value / 100)).toFixed(2)
      : (item.base_price - item.discount_value).toFixed(2))
    : item.base_price?.toFixed(2);
  const unavailable = availability && !availability.available;

  // Card shell — defaults reproduce today's classes exactly (border-gray-100 +
  // hover:shadow-sm). layout_card_style (via resolver) sets card_shadow /
  // card_border_style / card_bg_color; honoured only when explicitly set.
  let borderCls = 'border border-gray-100';
  let shadowCls = hover === false ? '' : 'hover:shadow-sm';
  if (dc.card_shadow === true) { borderCls = 'border-0'; shadowCls = 'shadow-md'; }
  else if (dc.card_shadow === false) { shadowCls = ''; }
  if (dc.card_border_style === 'solid') borderCls = 'border border-gray-300';
  else if (dc.card_border_style === 'none') borderCls = 'border-0';
  const shellStyle = { backgroundColor: cardBg || undefined, borderRadius: cardRadius || undefined };
  // Hairline-divided row mode (flat card style + single-column list): the row
  // loses its card chrome and the grid container draws the hairline dividers.
  if (flat) { borderCls = 'border-0'; shadowCls = ''; shellStyle.borderRadius = 0; }
  const priceRow = (
    <div className="flex items-center gap-2 mt-2">
      {item.has_discount && item.discount_value > 0 && (
        <span className="line-through text-gray-400" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>{currency} {item.base_price?.toFixed(2)}</span>
      )}
      <span className="font-semibold text-gray-800" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>{currency} {displayPrice}</span>
      {dc.show_discount_badge !== false && item.has_discount && item.discount_value > 0 && (
        <Badge className="bg-red-100 text-red-700 text-xs px-1.5 py-0 border-0">
          {item.discount_type === 'percentage' ? `${item.discount_value}% off` : 'Sale'}
        </Badge>
      )}
    </div>
  );

  // Image-top card (layout_item_card_style: image_top / large_photo)
  if (variant === 'image_top' || variant === 'large_photo') {
    return (
      <div className={`p-3 bg-white rounded-xl ${borderCls} ${shadowCls} transition-shadow`} style={shellStyle}>
        <div className={`relative ${variant === 'large_photo' ? 'aspect-video' : 'aspect-square'} ${imgShape} overflow-hidden bg-gray-100 mb-2`}>
          {item.image_url ? (
            <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300 text-4xl">🍽️</div>
          )}
          {unavailable ? (
            <span className="absolute bottom-1 right-1 text-[9px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">unavailable</span>
          ) : (
            <button onClick={() => onAdd(item)} className="absolute bottom-2 right-2 w-9 h-9 bg-white rounded-full flex items-center justify-center shadow border border-gray-200 hover:scale-110 transition">
              <Plus className="w-4 h-4 text-gray-700" />
            </button>
          )}
        </div>
        <p className="font-semibold text-gray-900" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>{item.name}</p>
        {(dc.show_halal_badge !== false && item.is_halal) || (dc.show_vege_badge !== false && item.is_vege) ? (
          <div className="flex flex-wrap gap-1 mt-0.5">
            {dc.show_halal_badge !== false && item.is_halal && <span className="text-[10px] font-semibold bg-green-600 text-white px-1.5 py-0 rounded">HALAL</span>}
            {dc.show_vege_badge !== false && item.is_vege && <span className="text-[10px] font-semibold bg-emerald-500 text-white px-1.5 py-0 rounded">VEGE</span>}
          </div>
        ) : null}
        {dc.show_item_description !== false && item.description && <p className="text-gray-500 mt-0.5 line-clamp-2" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>{item.description}</p>}
        {priceRow}
        {unavailable && <p className="text-[11px] text-amber-600 font-medium mt-1">{availability.reason}</p>}
      </div>
    );
  }

  // Compact row, no image (text_compact / item_image_display: hide)
  if (hideImage) {
    return (
      <div className={`flex items-center gap-3 p-3 bg-white rounded-xl ${borderCls} ${shadowCls} transition-shadow ${unavailable ? 'opacity-60' : ''}`} style={shellStyle}>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>{item.name}</p>
          {(dc.show_halal_badge !== false && item.is_halal) || (dc.show_vege_badge !== false && item.is_vege) ? (
            <div className="flex flex-wrap gap-1 mt-0.5">
              {dc.show_halal_badge !== false && item.is_halal && <span className="text-[10px] font-semibold bg-green-600 text-white px-1.5 py-0 rounded">HALAL</span>}
              {dc.show_vege_badge !== false && item.is_vege && <span className="text-[10px] font-semibold bg-emerald-500 text-white px-1.5 py-0 rounded">VEGE</span>}
            </div>
          ) : null}
          {dc.show_item_description !== false && item.description && <p className="text-gray-500 mt-0.5 line-clamp-2" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>{item.description}</p>}
          {priceRow}
          {unavailable && <p className="text-[11px] text-amber-600 font-medium mt-1">{availability.reason}</p>}
        </div>
        {!unavailable && (
          <button onClick={() => onAdd(item)} className="w-7 h-7 bg-white rounded-full flex items-center justify-center shadow border border-gray-200 hover:scale-110 transition shrink-0">
            <Plus className="w-3.5 h-3.5 text-gray-700" />
          </button>
        )}
      </div>
    );
  }

  // Default row (image right) — today's render, unchanged when no token is set
  return (
    <div className={`flex items-start gap-3 p-3 bg-white rounded-xl ${borderCls} ${shadowCls} transition-shadow ${unavailable ? 'opacity-60' : ''}`} style={shellStyle}>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>{item.name}</p>
        {(dc.show_halal_badge !== false && item.is_halal) || (dc.show_vege_badge !== false && item.is_vege) ? (
          <div className="flex flex-wrap gap-1 mt-0.5">
            {dc.show_halal_badge !== false && item.is_halal && <span className="text-[10px] font-semibold bg-green-600 text-white px-1.5 py-0 rounded">HALAL</span>}
            {dc.show_vege_badge !== false && item.is_vege && <span className="text-[10px] font-semibold bg-emerald-500 text-white px-1.5 py-0 rounded">VEGE</span>}
          </div>
        ) : null}
        {dc.show_item_description !== false && item.description && <p className="text-gray-500 mt-0.5 line-clamp-2" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>{item.description}</p>}
        {priceRow}
        {unavailable && <p className="text-[11px] text-amber-600 font-medium mt-1">{availability.reason}</p>}
      </div>
      <div className={`relative flex-shrink-0 w-24 h-20 ${imgShape} overflow-hidden bg-gray-100`}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300 text-2xl">🍽️</div>
        )}
        {unavailable ? (
          <span className="absolute bottom-1 right-1 text-[9px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">unavailable</span>
        ) : (
          <button onClick={() => onAdd(item)} className="absolute bottom-1.5 right-1.5 w-6 h-6 bg-white rounded-full flex items-center justify-center shadow border border-gray-200 hover:scale-110 transition">
            <Plus className="w-3 h-3 text-gray-700" />
          </button>
        )}
      </div>
    </div>
  );
}

export function CartPanel({ cart, currency, onUpdate, onRemove, onCheckout, calculateTotal, calculateDeliveryFee, calculateTax, isStoreOpen }) {
  const subtotal = cart.reduce((s, i) => s + i.total, 0);

  return (
    <div className="w-80 shrink-0 hidden xl:block">
      <div className="sticky top-24 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-900">Your Order</h3>
        </div>
        {cart.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <ShoppingCart className="w-10 h-10 mx-auto mb-2 text-gray-300" />
            <p className="text-sm">Your cart is empty</p>
          </div>
        ) : (
          <>
            <div className="p-4 space-y-3 max-h-64 overflow-y-auto">
              {cart.map(item => (
                <div key={item.id} className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => onUpdate(item.id, -1)} className="w-6 h-6 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-sm font-medium w-5 text-center">{item.quantity}</span>
                    <button onClick={() => onUpdate(item.id, 1)} className="w-6 h-6 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="flex-1 text-sm text-gray-800 truncate">{item.name}</span>
                  <span className="text-sm font-semibold text-gray-800">{currency} {item.total.toFixed(2)}</span>
                  <button onClick={() => onRemove(item.id)} className="text-gray-300 hover:text-red-500 transition">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-gray-100 space-y-2">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Subtotal</span><span>{currency} {subtotal.toFixed(2)}</span>
              </div>
              {calculateDeliveryFee() > 0 && (
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Delivery</span><span>{currency} {calculateDeliveryFee().toFixed(2)}</span>
                </div>
              )}
              {calculateTax() > 0 && (
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Tax</span><span>{currency} {calculateTax().toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-900 pt-2 border-t border-gray-100">
                <span>Total</span><span>{currency} {calculateTotal().toFixed(2)}</span>
              </div>
              <Button
                onClick={onCheckout}
                disabled={!isStoreOpen}
                className="w-full mt-2 bg-[var(--brand)] hover:bg-gray-800 text-white"
              >
                {isStoreOpen ? 'Go to checkout' : 'Store Closed'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}