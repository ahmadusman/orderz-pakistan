import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation } from '@tanstack/react-query';
import { createPageUrl } from '@/utils';
import { toast } from '@/lib/dialogs';
import { orderErrorMessage } from '@/lib/orderErrorMessage';
import { taxAmountFor } from '@/lib/taxCalc';
import { Plus, Minus, X, ShoppingCart, Check, ChevronRight, AlertCircle, Clock, Search, ArrowLeft } from 'lucide-react';

// ── Idle screen / attract loop ────────────────────────────────────────────────
function IdleScreen({ profile, kioskConfig, onStart }) {
  const primaryColor = kioskConfig?.primary_color || profile?.design_config?.primary_color || '#3B82F6';
  const accentColor = kioskConfig?.accent_color || '#F59E0B';

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center z-50 cursor-pointer select-none"
      style={{ background: kioskConfig?.bg_gradient || `linear-gradient(135deg, ${primaryColor} 0%, ${accentColor} 100%)` }}
      onClick={onStart}
    >
      {profile?.vendor_logo_url && (
        <img
          src={profile.vendor_logo_url}
          alt={profile.vendor_store_name}
          className="w-40 h-40 object-contain rounded-3xl shadow-2xl mb-8 border-4 border-white/30"
        />
      )}
      <h1 className="text-white text-5xl font-black text-center px-8 drop-shadow-lg">
        {profile?.vendor_store_name || 'Welcome'}
      </h1>
      {kioskConfig?.welcome_text && (
        <p className="text-white/80 text-2xl mt-4 text-center px-8">{kioskConfig.welcome_text}</p>
      )}
      <div
        className="mt-12 px-16 py-6 rounded-full text-2xl font-bold text-white shadow-2xl animate-pulse border-4 border-white/50"
        style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
      >
        Touch to Order 👆
      </div>
      <p className="text-white/50 mt-8 text-lg">Self Service Kiosk</p>
    </div>
  );
}

// ── Item card ─────────────────────────────────────────────────────────────────
function KioskItemCard({ item, currency, primaryColor, onSelect }) {
  const displayPrice = useMemo(() => {
    let p = item.base_price;
    if (item.has_discount && item.discount_value > 0) {
      p = item.discount_type === 'percentage'
        ? p - (p * item.discount_value / 100)
        : p - item.discount_value;
      p = Math.max(0, p);
    }
    return p;
  }, [item]);

  return (
    <button
      onClick={() => onSelect(item)}
      className="bg-white rounded-3xl shadow-lg overflow-hidden flex flex-col hover:shadow-xl transition-all active:scale-95 border-2 border-gray-100 hover:border-opacity-60"
      style={{ '--tw-border-opacity': 1 }}
    >
      {item.image_url ? (
        <img src={item.image_url} alt={item.name} className="w-full h-44 object-cover" />
      ) : (
        <div className="w-full h-44 bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center text-5xl">🍽️</div>
      )}
      <div className="p-4 flex flex-col gap-2 flex-1">
        <p className="font-bold text-gray-900 text-lg leading-tight line-clamp-2">{item.name}</p>
        {item.description && (
          <p className="text-gray-500 text-sm line-clamp-2 flex-1">{item.description}</p>
        )}
        <div className="flex items-center justify-between mt-2">
          <span className="text-xl font-black" style={{ color: primaryColor }}>
            {currency} {displayPrice.toFixed(2)}
          </span>
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md" style={{ backgroundColor: primaryColor }}>
            <Plus className="w-5 h-5" />
          </div>
        </div>
      </div>
    </button>
  );
}

// ── Item customization modal ──────────────────────────────────────────────────
function ItemModal({ item, currency, primaryColor, onAddToCart, onClose }) {
  const variations = item.size_variations || item.variations || [];
  const [selectedVariation, setSelectedVariation] = useState(variations[0] || null);
  const [selectedCustomizations, setSelectedCustomizations] = useState({});
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [qty, setQty] = useState(1);

  const customizationGroups = item.customization_groups || [];

  useEffect(() => {
    const init = {};
    customizationGroups.forEach(g => {
      const def = g.options?.find(o => o.is_default);
      if (g.is_required && g.selection_type === 'single') {
        init[g.id] = def ? [def] : (g.options?.[0] ? [g.options[0]] : []);
      } else {
        init[g.id] = def ? [def] : [];
      }
    });
    setSelectedCustomizations(init);
  }, [item]);

  let basePrice = item.base_price;
  if (item.has_discount && item.discount_value > 0) {
    basePrice = item.discount_type === 'percentage'
      ? basePrice - (basePrice * item.discount_value / 100)
      : basePrice - item.discount_value;
    basePrice = Math.max(0, basePrice);
  }
  const varPrice = selectedVariation?.price_adjustment ?? selectedVariation?.price ?? 0;
  const custPrice = Object.values(selectedCustomizations).flat().reduce((s, o) => s + (o.price_adjustment || 0), 0);
  const addonPrice = selectedAddons.reduce((s, a) => s + (a.price || 0), 0);
  const unitPrice = basePrice + varPrice + custPrice + addonPrice;
  const totalPrice = unitPrice * qty;

  const canAdd = customizationGroups.every(g => {
    if (!g.is_required) return true;
    return (selectedCustomizations[g.id] || []).length >= (g.min_selections || 1);
  });

  const handleAdd = () => {
    const custForCart = Object.entries(selectedCustomizations).flatMap(([gid, opts]) =>
      opts.map(opt => ({ group: customizationGroups.find(g => g.id === gid)?.name, ...opt }))
    );
    onAddToCart(item, selectedVariation, [...custForCart, ...selectedAddons], qty);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white rounded-t-3xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {item.image_url && (
          <img src={item.image_url} alt={item.name} className="w-full h-56 object-cover rounded-t-3xl" />
        )}
        <div className="p-6 space-y-5">
          <div>
            <h2 className="text-2xl font-black text-gray-900">{item.name}</h2>
            {item.description && <p className="text-gray-500 mt-1">{item.description}</p>}
          </div>

          {/* Variations */}
          {variations.length > 0 && (
            <div>
              <p className="font-bold text-gray-700 mb-2">Size</p>
              <div className="flex gap-3 flex-wrap">
                {variations.map((v, i) => {
                  const vp = v.price_adjustment ?? v.price ?? 0;
                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedVariation(v)}
                      className="px-5 py-3 rounded-2xl border-2 font-semibold text-base transition"
                      style={selectedVariation?.name === v.name
                        ? { backgroundColor: primaryColor, color: '#fff', borderColor: primaryColor }
                        : { borderColor: '#E5E7EB', color: '#374151' }}
                    >
                      {v.name} {vp !== 0 && `(${vp > 0 ? '+' : ''}${currency} ${Math.abs(vp).toFixed(2)})`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Customization groups */}
          {customizationGroups.map(group => (
            <div key={group.id} className="bg-purple-50 rounded-2xl p-4">
              <p className="font-bold text-purple-900 mb-3">{group.name} {group.is_required && <span className="text-red-500">*</span>}</p>
              <div className="space-y-2">
                {group.options?.map((opt, i) => {
                  const sel = (selectedCustomizations[group.id] || []).some(o => o.name === opt.name);
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        if (group.selection_type === 'single') {
                          setSelectedCustomizations(p => ({ ...p, [group.id]: [opt] }));
                        } else {
                          setSelectedCustomizations(p => {
                            const cur = p[group.id] || [];
                            return { ...p, [group.id]: sel ? cur.filter(o => o.name !== opt.name) : [...cur, opt] };
                          });
                        }
                      }}
                      className="w-full flex items-center justify-between p-3 rounded-xl border-2 transition"
                      style={sel ? { borderColor: primaryColor, backgroundColor: `${primaryColor}15` } : { borderColor: '#E5E7EB', backgroundColor: '#fff' }}
                    >
                      <span className="font-medium text-base">{opt.name}</span>
                      {opt.price_adjustment !== 0 && (
                        <span className="text-sm text-gray-600">+{currency} {Math.abs(opt.price_adjustment).toFixed(2)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Addons */}
          {item.addons?.length > 0 && (
            <div>
              <p className="font-bold text-gray-700 mb-2">Add-ons</p>
              <div className="space-y-2">
                {item.addons.map((addon, i) => {
                  const sel = selectedAddons.find(a => a.name === addon.name);
                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedAddons(prev => sel ? prev.filter(a => a.name !== addon.name) : [...prev, addon])}
                      className="w-full flex items-center justify-between p-3 rounded-xl border-2 transition"
                      style={sel ? { borderColor: primaryColor, backgroundColor: `${primaryColor}15` } : { borderColor: '#E5E7EB', backgroundColor: '#fff' }}
                    >
                      <span className="font-medium">{addon.name}</span>
                      <span className="text-gray-600">+{currency} {addon.price}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity + Add */}
          <div className="flex items-center justify-between gap-4 pt-2 border-t">
            <div className="flex items-center gap-4 bg-gray-100 rounded-2xl px-4 py-3">
              <button onClick={() => setQty(q => Math.max(1, q - 1))} className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center">
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-xl font-bold w-6 text-center">{qty}</span>
              <button onClick={() => setQty(q => q + 1)} className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={handleAdd}
              disabled={!canAdd}
              className="flex-1 py-4 rounded-2xl text-white text-xl font-bold shadow-lg disabled:opacity-40 transition"
              style={{ backgroundColor: primaryColor }}
            >
              Add to Order • {currency} {totalPrice.toFixed(2)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Order review / checkout panel ─────────────────────────────────────────────
function CartPanel({ cart, currency, profile, primaryColor, onUpdateQty, onRemove, onPlaceOrder, isPlacing, onBack }) {
  const [orderType, setOrderType] = useState('counter');
  const [tableNumber, setTableNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  // Optional phone — the guest earns loyalty points on this kiosk sale.
  const [customerPhone, setCustomerPhone] = useState('');

  const subtotal = cart.reduce((s, i) => s + i.total, 0);
  // KIOSK DISCOUNT: none — item discounts are already inside the subtotal and kiosk checkout sends no coupon; wire a kiosk coupon into this base if one is ever added.
  const tax = taxAmountFor(subtotal, 0, profile?.vendor_tax?.percentage || 0);
  const packagingFee = profile?.vendor_packaging_fee || 0;
  const total = subtotal + tax + packagingFee;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-8 py-5 flex items-center gap-4 shadow-sm">
        <button onClick={onBack} className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition">
          <ArrowLeft className="w-6 h-6 text-gray-700" />
        </button>
        <div className="flex items-center gap-3">
          <ShoppingCart className="w-7 h-7" style={{ color: primaryColor }} />
          <h2 className="text-2xl font-black text-gray-900">Your Order</h2>
        </div>
        <span className="ml-auto text-lg text-gray-500">{cart.length} items</span>
      </div>

      <div className="flex flex-1 overflow-hidden gap-0">
        {/* Cart items */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {cart.map(item => (
            <div key={item.id} className="bg-white rounded-2xl p-4 flex items-center gap-4 shadow-sm">
              {item.image_url && <img src={item.image_url} alt={item.name} className="w-16 h-16 rounded-xl object-cover flex-shrink-0" />}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900">{item.name}</p>
                {item.variation && <p className="text-sm text-gray-500">{item.variation.name}</p>}
                {item.customizations?.length > 0 && (
                  <p className="text-xs text-gray-400">{item.customizations.map(c => c.name).join(', ')}</p>
                )}
                <div className="flex items-center gap-3 mt-2">
                  <button onClick={() => onUpdateQty(item.id, -1)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-bold text-base">{item.quantity}</span>
                  <button onClick={() => onUpdateQty(item.id, 1)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="text-right">
                <p className="font-black text-lg" style={{ color: primaryColor }}>{currency} {item.total.toFixed(2)}</p>
                <button onClick={() => onRemove(item.id)} className="text-red-400 hover:text-red-600 mt-1"><X className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>

        {/* Order summary & payment */}
        <div className="w-80 bg-white border-l border-gray-200 flex flex-col p-6 gap-5">
          {/* Order type */}
          <div>
            <p className="font-bold text-gray-700 mb-2">Order Type</p>
            <div className="grid grid-cols-2 gap-2">
              {['counter', 'dine_in'].map(t => (
                <button
                  key={t}
                  onClick={() => setOrderType(t)}
                  className="py-3 rounded-xl border-2 font-semibold text-sm transition"
                  style={orderType === t ? { borderColor: primaryColor, backgroundColor: `${primaryColor}15`, color: primaryColor } : { borderColor: '#E5E7EB', color: '#6B7280' }}
                >
                  {t === 'counter' ? '🧾 Counter' : '🍽️ Dine-in'}
                </button>
              ))}
            </div>
          </div>

          {orderType === 'dine_in' && (
            <div>
              <p className="font-bold text-gray-700 mb-2">Table Number</p>
              <input
                type="text"
                value={tableNumber}
                onChange={e => setTableNumber(e.target.value)}
                placeholder="e.g. T5"
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-lg focus:outline-none focus:border-blue-400"
              />
            </div>
          )}

          <div>
            <p className="font-bold text-gray-700 mb-2">Your Name (Optional)</p>
            <input
              type="text"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              placeholder="John"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-lg focus:outline-none focus:border-blue-400"
            />
          </div>

          <div>
            <p className="font-bold text-gray-700 mb-2">Phone (Optional) — earns points</p>
            <input
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onChange={e => setCustomerPhone(e.target.value)}
              placeholder="e.g. 416 555 0134"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-lg focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Summary */}
          <div className="border-t pt-4 space-y-2">
            <div className="flex justify-between text-base text-gray-600"><span>Subtotal</span><span>{currency} {subtotal.toFixed(2)}</span></div>
            {tax > 0 && <div className="flex justify-between text-base text-gray-600"><span>Tax</span><span>{currency} {tax.toFixed(2)}</span></div>}
            {packagingFee > 0 && <div className="flex justify-between text-base text-gray-600"><span>Packaging</span><span>{currency} {packagingFee.toFixed(2)}</span></div>}
            <div className="flex justify-between text-xl font-black pt-2 border-t"><span>Total</span><span style={{ color: primaryColor }}>{currency} {total.toFixed(2)}</span></div>
          </div>

          <button
            onClick={() => onPlaceOrder({ orderType, tableNumber, customerName, customerPhone, total })}
            disabled={isPlacing || cart.length === 0}
            className="w-full py-5 rounded-2xl text-white text-xl font-black shadow-lg disabled:opacity-50 transition active:scale-95"
            style={{ backgroundColor: primaryColor }}
          >
            {isPlacing ? 'Placing...' : `Place Order • ${currency} ${total.toFixed(2)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Order confirmed screen ─────────────────────────────────────────────────────
function OrderConfirmedScreen({ orderNumber, orderType, tableNumber, total, currency, primaryColor, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 8000);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white">
      <div className="w-28 h-28 rounded-full flex items-center justify-center mb-8 shadow-lg" style={{ backgroundColor: primaryColor }}>
        <Check className="w-14 h-14 text-white" />
      </div>
      <h1 className="text-4xl font-black text-gray-900 mb-3">Order Confirmed!</h1>
      <p className="text-gray-500 text-xl mb-6">#{orderNumber}</p>
      {orderType === 'dine_in' && tableNumber && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl px-8 py-4 mb-6">
          <p className="text-blue-800 text-xl font-bold">🍽️ Table {tableNumber}</p>
        </div>
      )}
      <p className="text-2xl font-bold" style={{ color: primaryColor }}>Total: {currency} {typeof total === 'number' ? total.toFixed(2) : total}</p>
      <p className="text-gray-400 mt-8 text-lg">Thank you! Your order is being prepared.</p>
      <button
        onClick={onDone}
        className="mt-10 px-12 py-4 rounded-2xl text-white text-lg font-bold shadow-lg transition active:scale-95"
        style={{ backgroundColor: primaryColor }}
      >
        Start New Order
      </button>
    </div>
  );
}

// ── Main Kiosk Page ────────────────────────────────────────────────────────────
export default function KioskView() {
  const urlParams = new URLSearchParams(window.location.search);
  const vendorId = urlParams.get('vendor');

  const [phase, setPhase] = useState('idle'); // idle | menu | cart | confirmed
  const [cart, setCart] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [idleTimer, setIdleTimer] = useState(null);

  // Reset idle timer on any interaction
  const resetIdleTimer = useCallback(() => {
    if (idleTimer) clearTimeout(idleTimer);
    const t = setTimeout(() => { setPhase('idle'); setCart([]); setSearchQuery(''); }, 90000); // 90s idle
    setIdleTimer(t);
  }, [idleTimer]);

  useEffect(() => {
    if (phase !== 'idle') {
      resetIdleTimer();
    }
    return () => { if (idleTimer) clearTimeout(idleTimer); };
  }, [phase]);

  const { data: profile } = useQuery({
    queryKey: ['kiosk-profile', vendorId],
    queryFn: async () => {
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return profiles[0] || null;
    },
    enabled: !!vendorId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['kiosk-categories', vendorId],
    queryFn: () => base44.entities.Category.filter({ vendor_id: vendorId, is_active: true }, 'sort_order'),
    enabled: !!vendorId && !!profile,
    staleTime: 5 * 60 * 1000,
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['kiosk-menu-items', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId, is_available: true }, 'sort_order'),
    enabled: !!vendorId && !!profile,
    staleTime: 5 * 60 * 1000,
  });

  const placeOrderMutation = useMutation({
    mutationFn: async ({ orderType, tableNumber, customerName, customerPhone }) => {
      // Generate proper sequential token from backend
      let orderToken = '';
      try {
        const tokenRes = await base44.functions.invoke('generateOrderToken', {
          vendor_id: vendorId,
          order_source: 'kiosk'
        });
        orderToken = tokenRes.data?.full_token || '';
      } catch (e) {
        orderToken = `K${String(Date.now()).slice(-3)}`;
      }

      // Choices only — totals are recomputed server-side from stored menu prices.
      const payload = {
        vendor_id: vendorId,
        order_token: orderToken,
        order_source: 'kiosk',
        source: 'kiosk',
        order_type: orderType === 'dine_in' ? 'dine_in' : 'kiosk',
        delivery_type: orderType === 'dine_in' ? 'dine_in' : 'counter',
        table_number: tableNumber || '',
        customer_name: customerName || 'Kiosk Customer',
        customer_phone: (customerPhone || '').trim(),
        items: cart.map(i => ({
          menu_item_id: i.item_id,
          name: i.name,
          quantity: i.quantity,
          variation: i.variation?.name || '',
          addons: (i.addons || []).map(a => a.name),
          customizations: (i.customizations || []).map(c => ({ group: c.group, option: c.name, price_adjustment: c.price_adjustment || 0 }))
        })),
        payment_method: 'cash',
        notes: `Kiosk order${tableNumber ? ` - Table ${tableNumber}` : ''}`
      };
      const res = await base44.functions.invoke('createOrder', payload);
      const order = res.data?.order;
      if (!order) throw new Error(orderErrorMessage(res));
      return order;
    },
    onSuccess: (order, vars) => {
      // Use the server-computed total as the source of truth on the confirmation screen.
      setConfirmedOrder({ ...vars, orderNumber: order.order_number, total: order.total_amount });
      setCart([]);
      setPhase('confirmed');
    },
    onError: (error) => {
      console.error('❌ Kiosk order failed:', error);
      toast.error(error.message || 'Failed to place order. Please try again.');
    }
  });

  const kioskConfig = profile?.kiosk_config || {};
  const primaryColor = kioskConfig?.primary_color || profile?.design_config?.primary_color || '#3B82F6';
  const currency = profile?.vendor_currency || 'PKR';

  const filteredItems = useMemo(() => menuItems.filter(item => {
    const matchCat = selectedCategory === 'all' || item.category_id === selectedCategory;
    const matchSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  }), [menuItems, selectedCategory, searchQuery]);

  const addToCart = (item, variation, combinedOptions, qty = 1) => {
    const varPrice = variation?.price_adjustment ?? variation?.price ?? 0;
    let base = item.base_price;
    if (item.has_discount && item.discount_value > 0) {
      base = item.discount_type === 'percentage' ? base - (base * item.discount_value / 100) : base - item.discount_value;
      base = Math.max(0, base);
    }
    const optPrice = combinedOptions.reduce((s, o) => s + (o.price_adjustment ?? o.price ?? 0), 0);
    const unitPrice = base + varPrice + optPrice;
    const cartItemId = `${item.id}-${variation?.name || 'base'}-${combinedOptions.map(o => o.name).sort().join(',')}`;
    
    setCart(prev => {
      const existing = prev.find(c => c.id === cartItemId);
      if (existing) {
        return prev.map(c => c.id === cartItemId ? { ...c, quantity: c.quantity + qty, total: unitPrice * (c.quantity + qty) } : c);
      }
      return [...prev, {
        id: cartItemId, item_id: item.id, name: item.name, base_price: item.base_price,
        image_url: item.image_url || null,
        variation: variation ? { name: variation.name, price: varPrice } : null,
        addons: combinedOptions.filter(o => !o.group),
        customizations: combinedOptions.filter(o => o.group).map(o => ({ group: o.group, name: o.name, price_adjustment: o.price_adjustment || 0 })),
        quantity: qty, total: unitPrice * qty
      }];
    });
    resetIdleTimer();
  };

  const updateQty = (id, delta) => {
    setCart(prev => prev.map(i => {
      if (i.id !== id) return i;
      const newQty = Math.max(0, i.quantity + delta);
      if (newQty === 0) return null;
      const base = i.base_price;
      const vp = i.variation?.price || 0;
      const ap = (i.addons || []).reduce((s, a) => s + (a.price || 0), 0);
      const cp = (i.customizations || []).reduce((s, c) => s + (c.price_adjustment || 0), 0);
      return { ...i, quantity: newQty, total: (base + vp + ap + cp) * newQty };
    }).filter(Boolean));
    resetIdleTimer();
  };

  if (!vendorId || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <p className="text-xl text-gray-600">{!vendorId ? 'No vendor ID provided.' : 'Loading kiosk...'}</p>
        </div>
      </div>
    );
  }

  if (phase === 'idle') {
    return <IdleScreen profile={profile} kioskConfig={kioskConfig} onStart={() => { setPhase('menu'); resetIdleTimer(); }} />;
  }

  if (phase === 'confirmed' && confirmedOrder) {
    return (
      <OrderConfirmedScreen
        {...confirmedOrder}
        currency={currency}
        primaryColor={primaryColor}
        onDone={() => { setPhase('idle'); setConfirmedOrder(null); }}
      />
    );
  }

  if (phase === 'cart') {
    return (
      <CartPanel
        cart={cart}
        currency={currency}
        profile={profile}
        primaryColor={primaryColor}
        onUpdateQty={updateQty}
        onRemove={id => setCart(prev => prev.filter(i => i.id !== id))}
        onPlaceOrder={vars => placeOrderMutation.mutate(vars)}
        isPlacing={placeOrderMutation.isPending}
        onBack={() => setPhase('menu')}
      />
    );
  }

  // Menu phase
  const activeCategory = categories.find(c => c.id === selectedCategory);

  return (
    <div className="h-screen bg-gray-50 flex flex-col overflow-hidden" onClick={resetIdleTimer}>
      {/* Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm flex-shrink-0 z-30">
        <div className="flex items-center gap-4 px-6 py-4">
          {profile.vendor_logo_url && (
            <img src={profile.vendor_logo_url} alt={profile.vendor_store_name} className="w-10 h-10 rounded-xl object-cover" />
          )}
          <h1 className="text-2xl font-black text-gray-900 flex-1">{profile.vendor_store_name}</h1>

          {/* Search */}
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search menu..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-gray-100 border-0 text-base focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': primaryColor }}
            />
          </div>

          {/* Cart button */}
          <button
            onClick={() => cart.length > 0 && setPhase('cart')}
            disabled={cart.length === 0}
            className="relative flex items-center gap-3 px-6 py-3 rounded-2xl text-white text-lg font-bold shadow-lg disabled:opacity-40 transition active:scale-95"
            style={{ backgroundColor: primaryColor }}
          >
            <ShoppingCart className="w-6 h-6" />
            <span>Order ({cart.length})</span>
            {cart.length > 0 && (
              <span className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full text-white text-xs font-bold flex items-center justify-center">
                {cart.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Body: Sidebar + Grid */}
      <div className="flex flex-1 overflow-hidden">
        {/* Category Sidebar */}
        <div className="w-64 bg-white border-r border-gray-200 flex flex-col flex-shrink-0">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="font-black text-gray-800 text-lg">Categories</p>
            <p className="text-gray-400 text-xs">{categories.length} sections</p>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 hide-scrollbar">
            {/* "All" option */}
            <button
              onClick={() => setSelectedCategory('all')}
              className={`w-full flex items-center gap-3 p-2.5 rounded-2xl transition-all ${selectedCategory === 'all' ? 'shadow-md' : 'hover:bg-gray-100'}`}
              style={selectedCategory === 'all' ? { backgroundColor: `${primaryColor}15`, border: `2px solid ${primaryColor}` } : { border: '2px solid transparent' }}
            >
              <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                <Search className="w-6 h-6 text-gray-500" />
              </div>
              <div className="text-left min-w-0">
                <p className="font-bold text-sm" style={{ color: selectedCategory === 'all' ? primaryColor : '#374151' }}>All Items</p>
                <p className="text-xs text-gray-400">{menuItems.length} items</p>
              </div>
            </button>

            {categories.map(cat => {
              const isActive = selectedCategory === cat.id;
              const itemCount = menuItems.filter(i => i.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-2xl transition-all ${isActive ? 'shadow-md' : 'hover:bg-gray-100'}`}
                  style={isActive ? { backgroundColor: `${primaryColor}15`, border: `2px solid ${primaryColor}` } : { border: '2px solid transparent' }}
                >
                  {cat.image_url ? (
                    <img src={cat.image_url} alt={cat.name} className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center flex-shrink-0 text-2xl">🍽️</div>
                  )}
                  <div className="text-left min-w-0">
                    <p className="font-bold text-sm truncate" style={{ color: isActive ? primaryColor : '#374151' }}>{cat.name}</p>
                    <p className="text-xs text-gray-400">{itemCount} items</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Items Grid */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Active category banner */}
          <div className="px-6 py-4 border-b border-gray-100 bg-white flex items-center justify-between flex-shrink-0">
            <div>
              <h2 className="text-xl font-black text-gray-900">
                {selectedCategory === 'all' ? 'All Items' : activeCategory?.name || 'Menu'}
              </h2>
              <p className="text-gray-400 text-sm">{filteredItems.length} items available</p>
            </div>
            {activeCategory?.description && (
              <p className="text-sm text-gray-500 max-w-md text-right">{activeCategory.description}</p>
            )}
          </div>

          {/* Grid */}
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredItems.map(item => (
                <KioskItemCard
                  key={item.id}
                  item={item}
                  currency={currency}
                  primaryColor={primaryColor}
                  onSelect={i => { setSelectedItem(i); resetIdleTimer(); }}
                />
              ))}
            </div>
            {filteredItems.length === 0 && (
              <div className="flex flex-col items-center justify-center py-24 text-gray-400">
                <Search className="w-16 h-16 mb-4" />
                <p className="text-xl">No items found</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating cart bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={() => setPhase('cart')}
            className="flex items-center gap-4 px-8 py-4 rounded-full text-white text-xl font-bold shadow-2xl transition active:scale-95"
            style={{ backgroundColor: primaryColor }}
          >
            <ShoppingCart className="w-7 h-7" />
            <span>View Order ({cart.length} items)</span>
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Item modal */}
      {selectedItem && (
        <ItemModal
          item={selectedItem}
          currency={currency}
          primaryColor={primaryColor}
          onAddToCart={addToCart}
          onClose={() => setSelectedItem(null)}
        />
      )}

      <style>{`.hide-scrollbar{-ms-overflow-style:none;scrollbar-width:none;}.hide-scrollbar::-webkit-scrollbar{display:none;}`}</style>
    </div>
  );
}