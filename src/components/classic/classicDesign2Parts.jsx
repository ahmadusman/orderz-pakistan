import React from 'react';
import { Star, Clock } from 'lucide-react';
import { displayPrice, isDiscounted, formatMoney } from './classicDesignParts';

// Small pieces shared by the Classic Design 2 bands. Every one of them reads
// real data and hides itself when the data is absent — a discount badge only
// exists on a discounted dish, a rating only on a dish that carries one — so the
// photo-forward cards can never invent a price or a review score.

// The dark ink of Design 2's top card. The card, the status-bar backdrop behind
// the device inset and the browser's theme-color all read this one value, so the
// top of the screen can never show two different darks.
export const D2_HEADER_COLOR = '#14161a';

const PERCENT = /(\d+(?:[.,]\d+)?\s?%)/;
const PERCENT_SPLIT = /(\d+(?:[.,]\d+)?\s?%)/g;

/**
 * The promo copy with its percentage accents picked out in the vendor's brand
 * colour ("20% off family platters" → the "20%" alone is accented).
 */
export function PercentText({ text }) {
  if (!text) return null;
  const pieces = String(text).split(PERCENT_SPLIT);
  return (
    <>
      {pieces.map((piece, i) => (PERCENT.test(piece) ? (
        <span key={i} style={{ color: 'var(--brand)', fontWeight: 800 }}>{piece}</span>
      ) : (
        <React.Fragment key={i}>{piece}</React.Fragment>
      )))}
    </>
  );
}

/** Price in the brand colour, with the original struck through when discounted. */
export function AccentPrice({ item, currency, size = 14 }) {
  const price = displayPrice(item);
  const base = Number(item?.base_price) || 0;
  return (
    <span className="flex items-baseline gap-1.5">
      <span style={{ fontSize: size, fontWeight: 800, color: 'var(--brand)' }}>
        {formatMoney(currency, price)}
      </span>
      {isDiscounted(item) && price < base && (
        <span style={{ fontSize: size - 3, color: 'var(--c1-soft)', textDecoration: 'line-through' }}>
          {formatMoney(currency, base)}
        </span>
      )}
    </span>
  );
}

/** The discount badge (top-left of a card). Absent when the dish has no discount. */
export function DiscountBadge({ item, currency }) {
  if (!isDiscounted(item)) return null;
  const label = item.discount_type === 'percentage'
    ? `${item.discount_value}% OFF`
    : `${formatMoney(currency, item.discount_value)} OFF`;
  return (
    <span
      style={{
        position: 'absolute', top: 8, left: 8, backgroundColor: 'var(--brand)',
        color: 'var(--on-brand)', fontSize: 9.5, fontWeight: 800, letterSpacing: 0.4,
        borderRadius: 6, padding: '3px 6px',
      }}
    >
      {label}
    </span>
  );
}

/**
 * A dish's rating when it actually has one, otherwise its prep time. Never a
 * made-up number: a dish with neither shows nothing at all.
 */
export function RatingPill({ item }) {
  const rating = Number(item?.rating);
  const prep = Number(item?.preparation_time);
  if (Number.isFinite(rating) && rating > 0) {
    return (
      <span className="flex items-center gap-1" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--c1-ink)' }}>
        <Star size={11} fill="currentColor" style={{ color: 'var(--c1-deal)' }} />
        {rating.toFixed(1)}
      </span>
    );
  }
  if (Number.isFinite(prep) && prep > 0) {
    return (
      <span className="flex items-center gap-1" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--c1-soft)' }}>
        <Clock size={11} />
        {prep} min
      </span>
    );
  }
  return null;
}