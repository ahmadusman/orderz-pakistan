import { toast } from '@/lib/dialogs';
import React, { useState, useMemo, useEffect } from 'react';
import { Search, SlidersHorizontal, Star, Heart, Home, User, ShoppingCart, MessageCircle, Clock, Navigation, Check, X, MapPin } from 'lucide-react';
import FoodgoProductDetail from './FoodgoProductDetail';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';
import { menuGridClassMobile } from '@/lib/menuGrid';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';

/**
 * Foodgo-style premium menu layout.
 * Renders a food-delivery-app dashboard: branded header, search + filter,
 * filter chips, 2-column product grid with favorite hearts, and a curved
 * red bottom navigation bar with a central floating action button.
 *
 * Tapping a product opens the FoodgoProductDetail page.
 */
export default function FoodgoMenuLayout({ profile, categories, menuItems, currency, isStoreOpen, cart, onAddToCart, onOpenCheckout, previewMode = false, storeOpenNow = true, distance = null, deliveryRadius = 5, customerHasLocation = false, orderingDisabled = false, user }) {
  const design = profile?.design_config || {};
  const primary = design.primary_color || '#EF3A47';
  const storeName = profile?.vendor_store_name || 'Foodgo';
  const logo = profile?.vendor_logo_url;

  const [query, setQuery] = useState('');
  const [activeChip, setActiveChip] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);
  const [favorites, setFavorites] = useState(new Set());
  const [navActive, setNavActive] = useState('home');
  const [favOnly, setFavOnly] = useState(false);

  const chips = [{ id: 'all', name: 'All' }, ...(categories || []).map(c => ({ id: c.id, name: c.name }))];

  const items = useMemo(() => (menuItems || []).filter(item => {
    const matchQ = !query || item.name.toLowerCase().includes(query.toLowerCase());
    const matchC = activeChip === 'all' || item.category_id === activeChip;
    const matchF = !favOnly || favorites.has(item.id);
    return matchQ && matchC && matchF;
  }), [menuItems, query, activeChip, favOnly, favorites]);

  const toggleFav = (id) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const cartCount = (cart || []).reduce((s, i) => s + i.quantity, 0);

  // Brief scale-up of the cart FAB whenever an add bumps the badge count, so
  // the customer visibly sees the item landed in the cart.
  const [fabBump, setFabBump] = useState(false);
  useEffect(() => {
    if (cartCount === 0) return;
    setFabBump(true);
    const t = setTimeout(() => setFabBump(false), 350);
    return () => clearTimeout(t);
  }, [cartCount]);

  const offersDelivery = (profile?.vendor_order_types || ['pickup', 'delivery']).includes('delivery');
  const hasDistance = customerHasLocation && typeof distance === 'number';
  const delivered = hasDistance && deliveryRadius > 0 && distance <= deliveryRadius;

  const openWhatsApp = () => {
    const raw = profile?.vendor_whatsapp || profile?.vendor_phone || '';
    const num = raw.replace(/[^0-9]/g, '');
    if (num) window.open(`https://wa.me/${num}`, '_blank');
    else toast.error('WhatsApp number not available.');
  };

  const handleNavHome = () => {
    setNavActive('home');
    setFavOnly(false);
    setQuery('');
    setActiveChip('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openItem = (item) => {
    if (!isStoreOpen) { toast.error('⏰ Store is currently closed.'); return; }
    setSelectedItem(item);
  };

  return (
    <div className={previewMode ? 'min-h-full' : 'min-h-screen pb-4'} style={{ background: '#F2F2F2', fontFamily: design.font_family || 'Inter, sans-serif' }}>
      {/* Header */}
      <div className="px-5 pt-6 pb-4 bg-white">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold leading-none" style={{ color: '#212121' }}>{storeName}</h1>
            <CustomerWelcomeLine
              user={user}
              vendorId={profile?.vendor_id}
              className="mt-2"
              style={{ color: '#212121' }}
            />
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${storeOpenNow ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${storeOpenNow ? 'bg-green-500' : 'bg-red-500'}`} />
                {storeOpenNow ? 'Open now' : 'Closed'}
              </span>
              {hasDistance ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                  <Navigation className="w-3 h-3" />
                  {distance.toFixed(1)} km away
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-500">
                  <MapPin className="w-3 h-3" />
                  Tap location for distance
                </span>
              )}
              {offersDelivery ? (
                hasDistance ? (
                  delivered ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                      <Check className="w-3 h-3" /> In delivery area
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700">
                      <X className="w-3 h-3" /> Outside delivery area
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                    <MapPin className="w-3 h-3" /> Delivers within {deliveryRadius} km
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">
                  <Clock className="w-3 h-3" /> Pickup only
                </span>
              )}
            </div>
          </div>
          <div className="w-11 h-11 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center shadow-sm">
            {logo ? <img src={logo} alt="avatar" className="w-full h-full object-cover" /> : <User className="w-5 h-5 text-gray-500" />}
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="px-5 pb-3 bg-white">
        <div className="flex items-center gap-3">
          <div className="flex-1 flex items-center gap-2 bg-gray-100 rounded-2xl px-4 py-3">
            <Search className="w-5 h-5 text-gray-400" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search" className="bg-transparent flex-1 outline-none text-sm text-gray-700 placeholder-gray-400" />
          </div>
          <button className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-sm" style={{ backgroundColor: primary }} aria-label="filter">
            <SlidersHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pickup / Delivery / Schedule — the same shared selection the cart uses.
          Hidden on an unclaimed listing, where ordering is unavailable. */}
      {!orderingDisabled && (
        <div className="px-5 pb-3 bg-white">
          <OrderTypeSelector
            orderTypes={profile?.vendor_order_types}
            scheduleEnabled={profile?.scheduled_orders_enabled !== false}
          />
        </div>
      )}

      {/* Filter chips */}
      <div className="flex gap-2 px-5 py-3 overflow-x-auto bg-white pb-4 no-scrollbar">
        {chips.map(c => {
          const active = activeChip === c.id;
          return (
            <button key={c.id} onClick={() => setActiveChip(c.id)} className="px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition" style={active ? { backgroundColor: primary, color: '#fff' } : { backgroundColor: '#F2F2F2', color: '#212121' }}>
              {c.name}
            </button>
          );
        })}
      </div>

      {/* Product grid */}
      <div className={`px-5 py-4 grid ${menuGridClassMobile(design.menu_columns)} gap-4`}>
        {items.length === 0 && (
          <div className="col-span-2 text-center py-12 text-gray-400 text-sm">No items found</div>
        )}
        {items.map(item => {
          const cat = (categories || []).find(c => c.id === item.category_id);
          const rating = item.rating || 4.8;
          const isFav = favorites.has(item.id);
          return (
            <div key={item.id} onClick={() => openItem(item)} className="bg-white rounded-3xl p-3 shadow-sm cursor-pointer relative active:scale-[0.98] transition">
              <button onClick={(e) => { e.stopPropagation(); toggleFav(item.id); }} className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/85 backdrop-blur flex items-center justify-center shadow-sm">
                <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} style={{ color: isFav ? primary : '#BFBFBF' }} />
              </button>
              <div className="aspect-square rounded-2xl overflow-hidden bg-gray-100 flex items-center justify-center">
                {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" /> : <ShoppingCart className="w-8 h-8 text-gray-300" />}
              </div>
              <h3 className="font-bold text-sm mt-3 text-gray-900 leading-snug">{item.name}</h3>
              <p className="text-xs text-gray-400 mt-0.5">{cat?.name || 'Specialty'}</p>
              <div className="flex items-center gap-1 mt-1">
                <Star className="w-3.5 h-3.5 fill-current" style={{ color: '#F9A825' }} />
                <span className="text-xs font-semibold text-gray-700">{rating}</span>
              </div>
              <p className="text-sm font-bold mt-1" style={{ color: primary }}>{currency} {(item.base_price || 0).toFixed(2)}</p>
            </div>
          );
        })}
      </div>

      <div className="h-28" />

      {/* Bottom navigation — notched red bar with center cart FAB */}
      <div className={previewMode ? 'sticky bottom-0 left-0 right-0 z-50' : 'fixed bottom-0 left-0 right-0 z-50'}>
        <div className="relative h-16 rounded-t-3xl flex items-center justify-between px-6 text-white" style={{ backgroundColor: primary }}>
          {/* Curved SVG notch (page-colored) carved into the top center */}
          <svg className="absolute left-1/2 -translate-x-1/2 top-0 pointer-events-none" width="72" height="36" viewBox="0 0 72 36" fill="none" aria-hidden="true">
            <path d="M0 0 A36 36 0 0 1 72 0 Z" fill="#F2F2F2" />
          </svg>

          {/* Home (active) */}
          <button onClick={handleNavHome} className="relative z-10 flex flex-col items-center">
            <Home className="w-6 h-6" />
            {navActive === 'home' && <span className="w-1 h-1 bg-white rounded-full mx-auto mt-1" />}
          </button>

          {/* WhatsApp chat */}
          <button onClick={openWhatsApp} className="relative z-10 flex flex-col items-center opacity-90">
            <MessageCircle className="w-6 h-6" />
          </button>

          {/* Center FAB — circular red cart button floating in the notch */}
          <button
            onClick={() => { if (cartCount > 0 && !orderingDisabled) onOpenCheckout(); }}
            disabled={orderingDisabled}
            className={`absolute left-1/2 -translate-x-1/2 -top-6 w-14 h-14 rounded-full flex items-center justify-center shadow-lg border-4 border-white transition-transform duration-300 ${fabBump ? 'scale-110' : 'scale-100'}`}
            style={{ backgroundColor: orderingDisabled ? '#9CA3AF' : primary }}
            aria-label="cart"
          >
            <ShoppingCart className="w-6 h-6 text-white" strokeWidth={3} />
            {cartCount > 0 && <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-black text-white text-[11px] font-bold flex items-center justify-center border-2 border-white">{cartCount}</span>}
          </button>
        </div>
      </div>

      {selectedItem && (
        <FoodgoProductDetail
          item={selectedItem}
          currency={currency}
          categories={categories}
          primary={primary}
          onClose={() => setSelectedItem(null)}
          orderingDisabled={orderingDisabled}
          onOrder={(item, qty) => { onAddToCart(item, qty); setSelectedItem(null); onOpenCheckout(); }}
        />
      )}
    </div>
  );
}