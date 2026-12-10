import React from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { AddButton, ItemPrice } from './classicDesignParts';

// Carousel — streaming-app discovery: one row per category (name on the left,
// the dish count on the right) over a horizontal, swipeable strip of small
// 120px dish cards.
export default function ClassicDesignCarouselMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <CarouselBody {...ctx} />} />;
}

function SmallCard({ item, currency, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ width: 120, flexShrink: 0, scrollSnapAlign: 'start', cursor: 'pointer' }}
    >
      <div style={{ position: 'relative', width: 120, height: 112, borderRadius: 12, overflow: 'hidden', backgroundColor: 'var(--c1-chip)' }}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>🍽️</div>
        )}
        <div style={{ position: 'absolute', right: 6, bottom: 6 }} onClick={(e) => e.stopPropagation()}>
          <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'} to cart`} />
        </div>
      </div>
      <p
        style={{
          fontSize: 12, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3, marginTop: 6,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 31,
        }}
      >
        {item.name}
      </p>
      <div style={{ marginTop: 2 }}><ItemPrice item={item} currency={currency} size={11.5} /></div>
    </div>
  );
}

function CarouselBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  return (
    <div style={{ paddingBottom: 12 }}>
      {sections.map(({ cat, items }, si) => (
        <React.Fragment key={cat.id}>
          <section style={{ paddingTop: 18 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '0 16px 8px' }}>
              <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)' }}>{cat.name}</h2>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--c1-soft)', whiteSpace: 'nowrap' }}>
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <div
              className="c1-noscroll"
              style={{ display: 'flex', gap: 11, overflowX: 'auto', padding: '0 16px 4px', scrollSnapType: 'x mandatory' }}
            >
              {items.map((item) => (
                <SmallCard
                  key={item.id}
                  item={item}
                  currency={currency}
                  design={design}
                  disabled={disabled}
                  onOpen={onOpen}
                  onAdd={onAdd}
                />
              ))}
            </div>
          </section>
          {si % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(si / 2)} />}
        </React.Fragment>
      ))}
    </div>
  );
}