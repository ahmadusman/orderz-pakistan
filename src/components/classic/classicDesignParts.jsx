import React from 'react';
import { Plus } from 'lucide-react';

// Small shared pieces of the Classic designs. Keeping them here means one
// definition of the discounted price, the HALAL/VEGE tags and the Add button,
// so every card in a design agrees with the others (and with the cart).

// The price the customer actually pays — mirrors addToCart in CustomerMenu and
// FeaturedItemCard exactly (percentage off, or fixed amount off, floored at 0).
export function displayPrice(item) {
  const base = Number(item?.base_price) || 0;
  if (item?.has_discount && Number(item.discount_value) > 0) {
    const discounted = item.discount_type === 'percentage'
      ? base - (base * item.discount_value) / 100
      : base - item.discount_value;
    return Math.max(0, discounted);
  }
  return base;
}

export function isDiscounted(item) {
  return !!(item?.has_discount && Number(item.discount_value) > 0);
}

// An item that carries variations, customisation groups or add-ons cannot be
// added blind — the customer has to choose first, so the card opens the item
// sheet instead of adding to the cart.
export function needsOptions(item) {
  return !!(
    item?.size_variations?.length
    || item?.customization_groups?.length
    || item?.addons?.length
  );
}

export function formatMoney(currency, value) {
  const amount = Number(value) || 0;
  return `${currency} ${amount.toFixed(2)}`;
}

export function ItemPrice({ item, currency, size = 14 }) {
  const price = displayPrice(item);
  return (
    <span className="flex items-baseline gap-1.5">
      <span style={{ fontSize: size, fontWeight: 800, color: 'var(--c1-ink)' }}>
        {formatMoney(currency, price)}
      </span>
      {isDiscounted(item) && price < (Number(item.base_price) || 0) && (
        <span style={{ fontSize: size - 2, color: 'var(--c1-soft)', textDecoration: 'line-through' }}>
          {formatMoney(currency, item.base_price)}
        </span>
      )}
    </span>
  );
}

export function ItemTags({ item, design }) {
  const showHalal = item?.is_halal && design?.show_halal_badge !== false;
  const showVege = item?.is_vege && design?.show_vege_badge !== false;
  if (!showHalal && !showVege) return null;
  const tag = (text, color) => (
    <span
      key={text}
      style={{
        fontSize: 9,
        fontWeight: 800,
        letterSpacing: 0.4,
        color: '#fff',
        backgroundColor: color,
        borderRadius: 5,
        padding: '2px 5px',
        lineHeight: 1.4,
      }}
    >
      {text}
    </span>
  );
  return (
    <span className="flex items-center gap-1 mt-1">
      {showHalal && tag('HALAL', 'var(--c1-halal)')}
      {showVege && tag('VEGE', 'var(--c1-veg)')}
    </span>
  );
}

export function AddButton({ onClick, disabled, label = 'Add to cart', size = 30 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: disabled ? '#e5e7eb' : 'var(--brand)',
        color: disabled ? '#9ca3af' : 'var(--on-brand)',
        border: 'none',
        boxShadow: disabled ? 'none' : '0 2px 8px rgba(0,0,0,0.16)',
      }}
    >
      <Plus size={Math.round(size * 0.55)} strokeWidth={3} />
    </button>
  );
}

// Dish photo with the neutral chip fallback — used by every card so a menu
// without photography still looks deliberate.
export function ItemPhoto({ item, size, radius = 14, className = '' }) {
  const style = { width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: 'var(--c1-chip)', flexShrink: 0 };
  return (
    <div className={className} style={style}>
      {item?.image_url ? (
        <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size > 100 ? 34 : 22 }}>🍽️</div>
      )}
    </div>
  );
}