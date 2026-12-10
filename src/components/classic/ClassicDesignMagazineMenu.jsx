import React from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import {
  AddButton, ItemPrice, ItemTags, ItemPhoto, displayPrice, formatMoney,
} from './classicDesignParts';

// Magazine — an editorial spread: one large lead story with a "Featured"
// ribbon, then bold category headers over a two-column grid in which roughly
// every fifth dish breaks out as a full-width wide card.
export default function ClassicDesignMagazineMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <MagazineBody {...ctx} />} />;
}

function HeroStory({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        position: 'relative', borderRadius: 18, overflow: 'hidden', height: 210,
        backgroundColor: 'var(--c1-chip)', cursor: 'pointer', marginTop: 8,
      }}
    >
      {item.image_url ? (
        <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 42 }}>🍽️</div>
      )}

      <span
        style={{
          position: 'absolute', top: 10, left: 10, backgroundColor: 'var(--brand)', color: 'var(--on-brand)',
          fontSize: 9.5, fontWeight: 800, letterSpacing: 0.9, textTransform: 'uppercase',
          borderRadius: 999, padding: '3px 9px',
        }}
      >
        Featured
      </span>

      <div
        style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.12) 48%, rgba(0,0,0,0) 72%)',
        }}
      />

      <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12, display: 'flex', alignItems: 'flex-end', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.25 }}>{item.name}</p>
          <p style={{ fontSize: 13.5, fontWeight: 800, color: '#fff', marginTop: 3 }}>
            {formatMoney(currency, displayPrice(item))}
          </p>
        </div>
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', paddingBottom: 2 }}>
          <AddButton size={32} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'} to cart`} />
        </span>
      </div>
    </div>
  );
}

function WideCard({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
        backgroundColor: '#fff', border: '1px solid #eef0f3', borderRadius: 14, padding: 10,
      }}
    >
      <ItemPhoto item={item} size={96} radius={11} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--c1-ink)', lineHeight: 1.3 }}>{item.name}</p>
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
        <div style={{ marginTop: 4 }}><ItemPrice item={item} currency={currency} size={12.5} /></div>
        <ItemTags item={item} design={design} />
      </div>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton size={28} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'} to cart`} />
      </span>
    </div>
  );
}

function GridCard({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ cursor: 'pointer', backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden', border: '1px solid #eef0f3' }}
    >
      <div style={{ height: 104, backgroundColor: 'var(--c1-chip)', position: 'relative' }}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>🍽️</div>
        )}
        <div style={{ position: 'absolute', right: 7, bottom: -13 }} onClick={(e) => e.stopPropagation()}>
          <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'} to cart`} />
        </div>
      </div>
      <div style={{ padding: '11px 9px 9px' }}>
        <p
          style={{
            fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
        >
          {item.name}
        </p>
        <div style={{ marginTop: 4 }}><ItemPrice item={item} currency={currency} size={11.5} /></div>
      </div>
    </div>
  );
}

function MagazineBody({
  sections, menuItems = [], currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters,
}) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  const flat = sections.flatMap((s) => s.items);
  const lead = flat.find((i) => i.is_featured) || flat[0] || menuItems[0];

  return (
    <div style={{ paddingBottom: 12 }}>
      {lead && (
        <section style={{ padding: '14px 16px 0' }}>
          <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.4, textTransform: 'uppercase', color: 'var(--brand)' }}>
            {design?.featured_title || 'The lead story'}
          </p>
          <HeroStory
            item={lead}
            currency={currency}
            design={design}
            disabled={disabled}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        </section>
      )}

      {sections.map(({ cat, items }, si) => (
        <React.Fragment key={cat.id}>
          <section style={{ padding: '20px 16px 0' }}>
            <div style={{ borderTop: '2px solid var(--c1-ink)', paddingTop: 7, marginBottom: 10 }}>
              <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.2, color: 'var(--c1-ink)' }}>
                {cat.name}
              </h2>
              {cat.description && (
                <p style={{ fontSize: 11.5, color: 'var(--c1-soft)', marginTop: 2 }}>{cat.description}</p>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 12, rowGap: 14 }}>
              {items.map((item, idx) => (
                idx % 5 === 4
                  ? (
                    <WideCard
                      key={item.id}
                      item={item}
                      currency={currency}
                      design={design}
                      disabled={disabled}
                      onOpen={onOpen}
                      onAdd={onAdd}
                    />
                  )
                  : (
                    <GridCard
                      key={item.id}
                      item={item}
                      currency={currency}
                      design={design}
                      disabled={disabled}
                      onOpen={onOpen}
                      onAdd={onAdd}
                    />
                  )
              ))}
            </div>
          </section>
          {si % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(si / 2)} />}
        </React.Fragment>
      ))}
    </div>
  );
}