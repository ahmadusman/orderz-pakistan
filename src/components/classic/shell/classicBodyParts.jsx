import React from 'react';
import { ItemPhoto, ItemPrice, ItemTags, AddButton } from '../classicDesignParts';

// Small building blocks the shell-based Classic bodies compose from: one row,
// one photo card, one rail, a section heading and the empty state. Every price,
// badge and add button is the shared one, so all ten designs agree with the cart.

export function BodyHeading({ title, subtitle }) {
  return (
    <div style={{ marginBottom: 4 }}>
      <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)' }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 2 }}>{subtitle}</p>}
    </div>
  );
}

export function DishRow({ item, currency, design, onOpen, onAdd, disabled }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
        padding: '10px 0', borderBottom: '1px solid #f2f3f5', cursor: 'pointer',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)' }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 11, color: 'var(--c1-soft)', marginTop: 2,
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {item.description}
          </p>
        )}
        <div style={{ marginTop: 4 }}>
          <ItemPrice item={item} currency={currency} size={12.5} />
        </div>
      </div>
      <ItemPhoto item={item} size={56} radius={12} />
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton
          size={26}
          disabled={disabled}
          onClick={() => onAdd?.(item)}
          label={`Add ${item.name || 'item'} to cart`}
        />
      </span>
    </div>
  );
}

export function DishCard({ item, currency, design, onOpen, onAdd, disabled, imageHeight = 112, width }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        width, flexShrink: width ? 0 : undefined, position: 'relative', cursor: 'pointer',
        backgroundColor: '#fff', borderRadius: 14, border: '1px solid #eef0f3', overflow: 'hidden',
      }}
    >
      <div style={{ height: imageHeight, backgroundColor: 'var(--c1-chip)', position: 'relative' }}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>🍽️</div>
        )}
        {onAdd && (
          <div style={{ position: 'absolute', right: 8, bottom: -14 }} onClick={(e) => e.stopPropagation()}>
            <AddButton
              size={28}
              disabled={disabled}
              onClick={() => onAdd?.(item)}
              label={`Add ${item.name || 'item'} to cart`}
            />
          </div>
        )}
      </div>
      <div style={{ padding: '12px 10px 10px' }}>
        <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p
            style={{
              fontSize: 10.5, color: 'var(--c1-soft)', marginTop: 2,
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {item.description}
          </p>
        )}
        <div style={{ marginTop: 5 }}>
          <ItemPrice item={item} currency={currency} size={12} />
        </div>
        <ItemTags item={item} design={design} />
      </div>
    </div>
  );
}

export function DishRail({ title, items, currency, design, onOpen, onAdd, disabled, cardWidth = 154 }) {
  if (!items?.length) return null;
  return (
    <section style={{ paddingTop: 16 }}>
      <div style={{ padding: '0 16px' }}>
        <BodyHeading title={title} />
      </div>
      <div
        className="c1-noscroll"
        style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '4px 16px 2px', scrollSnapType: 'x mandatory' }}
      >
        {items.map((item) => (
          <div key={item.id} style={{ scrollSnapAlign: 'start' }}>
            <DishCard
              item={item}
              currency={currency}
              design={design}
              onOpen={onOpen}
              onAdd={onAdd}
              disabled={disabled}
              width={cardWidth}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function EmptyMenu({ hasFilters }) {
  return (
    <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--c1-soft)' }}>
      <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--c1-ink)' }}>Nothing matches</p>
      <p style={{ fontSize: 12, marginTop: 4 }}>
        {hasFilters ? 'Try another search or filter.' : 'This menu has no dishes available right now.'}
      </p>
    </div>
  );
}