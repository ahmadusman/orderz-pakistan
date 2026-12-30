import React, { useState } from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { AddButton, ItemPrice, ItemPhoto, ItemTags, displayPrice, formatMoney } from './classicDesignParts';
import ClassicCategoryChips, { categorySectionId, scrollToCategory } from './shell/ClassicCategoryChips';
import { normalizeFooterItems } from '@/lib/footerNavItems';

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

// ===== Bento =====
// Bento — a mixed-size tile grid per category. The first dish of each category
// (and any featured one) spans two columns as a hero tile; the rest are square
// photo tiles. Modern, playful and photography-led.
export function ClassicDesignBentoMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <BentoBody {...ctx} />} />;
}

function BentoTile({ item, currency, disabled, big, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{
        gridColumn: big ? 'span 2' : 'span 1',
        position: 'relative',
        height: big ? 184 : 150,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: 'var(--c1-chip)',
        cursor: 'pointer',
      }}
    >
      {item?.image_url
        ? <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40 }}>🍽️</div>}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 56%)' }} />
      <div style={{ position: 'absolute', left: 12, right: 12, bottom: 10, color: '#fff' }}>
        <p style={{ fontSize: big ? 16 : 13, fontWeight: 800, lineHeight: 1.2, textShadow: '0 1px 3px rgba(0,0,0,0.45)' }}>{item.name}</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <span style={{ fontSize: big ? 14 : 12, fontWeight: 800, textShadow: '0 1px 3px rgba(0,0,0,0.45)' }}>
            {currency} {(Number(item.base_price) || 0).toFixed(2)}
          </span>
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <AddButton size={28} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
          </span>
        </div>
      </div>
    </div>
  );
}

function BentoBody({ sections, currency, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  return (
    <div style={{ padding: '4px 16px 10px' }}>
      {sections.map(({ cat, items }, i) => (
        <React.Fragment key={cat.id}>
          <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--c1-ink)', padding: '16px 2px 10px' }}>{cat.name}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {items.map((item, idx) => (
              <BentoTile
                key={item.id}
                item={item}
                currency={currency}
                disabled={disabled}
                big={idx === 0 || item.is_featured}
                onOpen={onOpen}
                onAdd={onAdd}
              />
            ))}
          </div>
          {i % 2 === 1 && <div style={{ marginTop: 12 }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
        </React.Fragment>
      ))}
    </div>
  );
}

// ===== Ticket =====
// Ticket — a receipt / kitchen-ticket look: monospace line items with dotted
// price leaders, dashed category rules and a perforated card edge. Fun, legible
// and image-free, for diners and quick-service menus.
const MONO = "'SFMono-Regular', ui-monospace, 'Menlo', 'Consolas', monospace";

export function ClassicDesignTicketMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <TicketBody {...ctx} />} />;
}

function TicketRow({ item, currency, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 0', cursor: 'pointer' }}
    >
      <div style={{ flex: 1, minWidth: 0, fontFamily: MONO }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</span>
          <span style={{ flex: 1, borderBottom: '1px dotted #c9ccd1', transform: 'translateY(-3px)' }} />
          <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--c1-ink)', whiteSpace: 'nowrap' }}>{formatMoney(currency, displayPrice(item))}</span>
        </div>
        {item.description && (
          <p style={{ fontSize: 10.5, color: 'var(--c1-soft)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.description}</p>
        )}
      </div>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton size={24} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
      </span>
    </div>
  );
}

function TicketBody({ sections, currency, menuBanners, disabled, onOpen, onAdd, hasFilters, storeName }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  return (
    <div style={{ padding: '8px 14px 12px' }}>
      <div
        style={{
          background: '#fff',
          border: '1px solid #ececec',
          borderRadius: 4,
          boxShadow: '0 2px 12px rgba(0,0,0,0.05)',
          padding: '16px 16px 18px',
        }}
      >
        <p style={{ textAlign: 'center', fontFamily: MONO, fontSize: 12, letterSpacing: 2, fontWeight: 800, color: 'var(--c1-ink)', textTransform: 'uppercase' }}>{storeName || 'Order'}</p>
        <p style={{ textAlign: 'center', fontFamily: MONO, fontSize: 10, color: 'var(--c1-soft)', marginBottom: 2 }}>- m e n u -</p>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <p style={{ fontFamily: MONO, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--c1-soft)', borderBottom: '1px dashed #d7dade', padding: '12px 0 4px', marginTop: i ? 6 : 6 }}>{cat.name}</p>
            {items.map((item) => (
              <TicketRow key={item.id} item={item} currency={currency} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
            ))}
            {i % 2 === 1 && <div style={{ margin: '10px 0' }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
          </React.Fragment>
        ))}
        <p style={{ textAlign: 'center', fontFamily: MONO, fontSize: 10, color: 'var(--c1-soft)', marginTop: 12, borderTop: '1px dashed #d7dade', paddingTop: 8 }}>*** thank you ***</p>
      </div>
    </div>
  );
}

// ===== Tabs =====
// Full-width card-top photo (fixed height) with the neutral fallback chip.
function CardPhoto({ item, height = 110 }) {
  return (
    <div style={{ width: '100%', height, backgroundColor: 'var(--c1-chip)', overflow: 'hidden' }}>
      {item?.image_url
        ? <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>🍽️</div>}
    </div>
  );
}

// Tabs — a top tab bar, one tab per category, swaps the body to just that
// category's dishes in a tidy two-column card grid. No long scroll: customers
// jump straight to the section they want, app-style.
export function ClassicDesignTabsMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <TabsBody {...ctx} />} />;
}

function TabCard({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ background: '#fff', border: '1px solid #f0f1f3', borderRadius: 14, overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
    >
      <CardPhoto item={item} />
      <div style={{ padding: '8px 10px 10px' }}>
        <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25, minHeight: 32 }}>{item.name}</p>
        <ItemTags item={item} design={design} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <ItemPrice item={item} currency={currency} size={12.5} />
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
          </span>
        </div>
      </div>
    </div>
  );
}

function TabsBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  const [active, setActive] = useState(0);
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const idx = active < sections.length ? active : 0;
  const current = sections[idx];
  return (
    <div>
      <div
        style={{
          position: 'sticky', top: 0, zIndex: 5, background: 'var(--c1-bg, #fff)',
          display: 'flex', gap: 8, overflowX: 'auto', padding: '8px 16px 10px', WebkitOverflowScrolling: 'touch',
        }}
      >
        {sections.map((s, i) => {
          const on = i === idx;
          return (
            <button
              key={s.cat.id}
              type="button"
              onClick={() => setActive(i)}
              style={{
                flexShrink: 0, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
                padding: '8px 14px', borderRadius: 999,
                background: on ? 'var(--brand)' : 'var(--c1-chip)',
                color: on ? 'var(--on-brand)' : 'var(--c1-soft)',
              }}
            >
              {s.cat.name}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, padding: '4px 16px 10px' }}>
        {current.items.map((item) => (
          <TabCard key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
        ))}
      </div>
      <div style={{ padding: '0 16px 8px' }}><ClassicBanner banners={menuBanners} index={idx} /></div>
    </div>
  );
}

// ===== Lookbook =====
// Lookbook — immersive, full-bleed single-column photo cards, one per dish,
// with the name, price and Add button laid over a soft gradient. Cinematic and
// photography-first, for brands with strong imagery.
export function ClassicDesignLookbookMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <LookbookBody {...ctx} />} />;
}

function LookCard({ item, currency, design, disabled, onOpen, onAdd }) {
  const hasImg = !!item?.image_url;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ position: 'relative', height: 230, borderRadius: 20, overflow: 'hidden', cursor: 'pointer', backgroundColor: hasImg ? '#111' : 'var(--c1-chip)' }}
    >
      {hasImg
        ? <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 52 }}>🍽️</div>}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.05) 55%)' }} />
      <div style={{ position: 'absolute', left: 16, right: 16, bottom: 14, color: '#fff' }}>
        <p style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.15, textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 12, opacity: 0.9, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textShadow: '0 1px 3px rgba(0,0,0,0.5)' }}>{item.description}</p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 800, textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
            {currency} {(Number(item.base_price) || 0).toFixed(2)}
          </span>
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <AddButton size={34} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
          </span>
        </div>
      </div>
    </div>
  );
}

function LookbookBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections[0].cat.id;
  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 16px 10px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {sections.map(({ cat, items }, i) => (
          <section key={cat.id} id={categorySectionId(cat.id)} style={{ scrollMarginTop: 104, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--c1-ink)', padding: '14px 2px 0' }}>{cat.name}</h2>
            {items.map((item) => (
              <LookCard key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
            ))}
            {i % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} />}
          </section>
        ))}
      </div>
    </div>
  );
}

// ===== Counter =====
// Counter — a bold quick-service menu board: big uppercase category headers and
// high-contrast price-leader rows, legible at a glance. Image-light, built for
// fast-food and takeaway counters.
export function ClassicDesignCounterMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <CounterBody {...ctx} />} />;
}

function CounterRow({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid #f1f2f4', cursor: 'pointer' }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--c1-ink)', lineHeight: 1.2, textTransform: 'uppercase', letterSpacing: 0.2 }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.description}</p>
        )}
      </div>
      <span style={{ fontSize: 16, fontWeight: 900, color: 'var(--brand)', whiteSpace: 'nowrap' }}>{formatMoney(currency, displayPrice(item))}</span>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
        <AddButton size={30} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
      </span>
    </div>
  );
}

function CounterBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections[0].cat.id;
  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 16px 10px' }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 104 }}>
              <div
                style={{
                  background: 'var(--brand)', color: 'var(--on-brand)', borderRadius: 12,
                  padding: '10px 14px', margin: '16px 0 6px',
                  fontSize: 18, fontWeight: 900, textTransform: 'uppercase', letterSpacing: 0.6,
                }}
              >
                {cat.name}
              </div>
              {items.map((item) => (
                <CounterRow key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
              ))}
            </section>
            {i % 2 === 1 && <div style={{ marginTop: 12 }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ===== Pocket =====
// Pocket — airy and text-first: no photos, generous whitespace, a small index
// letter per category and light rules between dishes. The quickest-loading,
// most elegant read of the menu.
export function ClassicDesignPocketMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <PocketBody {...ctx} />} />;
}

function PocketRow({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 0', borderTop: '1px solid #f1f2f4', cursor: 'pointer' }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.3 }}>{item.name}</p>
          <ItemPrice item={item} currency={currency} size={14} />
        </div>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 12.5, color: 'var(--c1-soft)', marginTop: 4, lineHeight: 1.45 }}>{item.description}</p>
        )}
        <ItemTags item={item} design={design} />
      </div>
      <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', marginTop: 2 }}>
        <AddButton size={28} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
      </span>
    </div>
  );
}

function PocketBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections[0].cat.id;
  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 18px 12px' }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 104 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '24px 0 6px' }}>
                <span
                  style={{
                    width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'var(--c1-chip)', color: 'var(--c1-soft)', fontSize: 12, fontWeight: 800,
                  }}
                >
                  {String(cat.name || '?').trim().charAt(0).toUpperCase()}
                </span>
                <h2 style={{ fontSize: 17, fontWeight: 800, color: 'var(--c1-ink)', letterSpacing: 0.2 }}>{cat.name}</h2>
              </div>
              {items.map((item) => (
                <PocketRow key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
              ))}
            </section>
            {i % 2 === 1 && <div style={{ margin: '14px 0' }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ===== Split =====
// Split — a sticky vertical category rail down the left, item cards scrolling on
// the right. Tapping a category jumps the list to it. A focused, navigable read
// that keeps every section one tap away.
export function ClassicDesignSplitMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <SplitBody {...ctx} />} />;
}

function SplitRow({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', gap: 10, padding: '10px 0', borderBottom: '1px solid #f3f4f6', cursor: 'pointer' }}
    >
      <ItemPhoto item={item} size={56} radius={12} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25 }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.description}</p>
        )}
        <ItemTags item={item} design={design} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <ItemPrice item={item} currency={currency} size={12.5} />
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
          </span>
        </div>
      </div>
    </div>
  );
}

function SplitBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  const [active, setActive] = useState(sections[0]?.cat.id);
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections.some((s) => s.cat.id === active) ? active : sections[0].cat.id;
  const select = (id) => { setActive(id); scrollToCategory(id); };
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px 10px' }}>
      <nav
        style={{
          width: 82, flexShrink: 0, position: 'sticky', top: 96, alignSelf: 'flex-start',
          display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 'calc(100vh - 160px)', overflowY: 'auto',
        }}
      >
        {sections.map((s) => {
          const on = s.cat.id === activeId;
          return (
            <button
              key={s.cat.id}
              type="button"
              onClick={() => select(s.cat.id)}
              style={{
                border: 'none', cursor: 'pointer', textAlign: 'left', borderRadius: 10,
                padding: '8px 9px', fontSize: 11.5, fontWeight: 700, lineHeight: 1.25,
                background: on ? 'var(--brand)' : 'transparent',
                color: on ? 'var(--on-brand)' : 'var(--c1-soft)',
              }}
            >
              {s.cat.name}
            </button>
          );
        })}
      </nav>
      <div style={{ flex: 1, minWidth: 0 }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 96 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--c1-ink)', padding: i ? '14px 0 4px' : '2px 0 4px' }}>{cat.name}</h2>
              {items.map((item) => (
                <SplitRow key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
              ))}
            </section>
            {i % 2 === 1 && <div style={{ margin: '10px 0' }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ===== Deck =====
// Deck — each category is its own rounded, shadowed card with a bold coloured
// header, stacked down the page like a deck. Strong separation between sections
// so one category reads as a self-contained panel.
export function ClassicDesignDeckMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <DeckBody {...ctx} />} />;
}

function DeckRow({ item, currency, design, disabled, onOpen, onAdd, last }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', gap: 10, padding: '10px 0', borderBottom: last ? 'none' : '1px solid #f2f3f5', cursor: 'pointer' }}
    >
      <ItemPhoto item={item} size={52} radius={12} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25 }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.description}</p>
        )}
        <ItemTags item={item} design={design} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
        <ItemPrice item={item} currency={currency} size={12.5} />
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
          <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
        </span>
      </div>
    </div>
  );
}

function DeckBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections[0].cat.id;
  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 16px 10px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section
              id={categorySectionId(cat.id)}
              style={{ scrollMarginTop: 104, borderRadius: 20, overflow: 'hidden', background: '#fff', boxShadow: '0 6px 20px rgba(0,0,0,0.08)', border: '1px solid #f0f1f3' }}
            >
              <div style={{ background: 'var(--brand)', color: 'var(--on-brand)', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 16, fontWeight: 800 }}>{cat.name}</span>
                <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>{items.length} item{items.length === 1 ? '' : 's'}</span>
              </div>
              <div style={{ padding: '4px 16px 10px' }}>
                {items.map((item, idx) => (
                  <DeckRow key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} last={idx === items.length - 1} />
                ))}
              </div>
            </section>
            {i % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} />}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ===== Market =====
// Market — a wholesome, friendly grocer look: each category sits on its own soft
// tinted band, dishes are rounded cards and the HALAL / VEGE badges are front and
// centre. Warm and approachable, great for cafés and healthy menus.
const TINTS = ['#f3f8f2', '#fff6ee', '#f2f6fb', '#fbf2f6', '#f6f3fb'];

export function ClassicDesignMarketMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <MarketBody {...ctx} />} />;
}

function MarketCard({ item, currency, design, disabled, onOpen, onAdd }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column' }}
    >
      <div style={{ width: '100%', height: 104, background: 'var(--c1-chip)', overflow: 'hidden' }}>
        {item?.image_url
          ? <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>🥗</div>}
      </div>
      <div style={{ padding: '9px 11px 11px' }}>
        <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25, minHeight: 32 }}>{item.name}</p>
        <ItemTags item={item} design={design} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <ItemPrice item={item} currency={currency} size={13} />
          <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
            <AddButton size={28} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
          </span>
        </div>
      </div>
    </div>
  );
}

function MarketBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters }) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;
  const activeId = sections[0].cat.id;
  return (
    <div>
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 0 10px' }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <section id={categorySectionId(cat.id)} style={{ scrollMarginTop: 104, background: TINTS[i % TINTS.length], borderRadius: 24, margin: '12px 12px 0', padding: '14px 14px 16px' }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--c1-ink)', padding: '2px 2px 12px' }}>{cat.name}</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                {items.map((item) => (
                  <MarketCard key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
                ))}
              </div>
            </section>
            {i % 2 === 1 && <div style={{ padding: '0 12px', marginTop: 12 }}><ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} /></div>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// FESTIVE OCCASION SKINS (Pakistan / Islamic calendar)
// ----------------------------------------------------------------------------
// Seven selectable Classic designs that reskin the whole shell — app bar,
// order-type chips, category headers AND the bottom nav — to a local occasion,
// then add a festive hero and a matching occasion greeting footer. They touch
// no schema: each wrapper simply overrides primary_color / accent_color /
// footer_active_color on the design it is handed, so buildBrandTokens and
// CustomerMenuFooterNav turn festive automatically. The vendor's footer menu
// items, nav style and banners are all preserved.
//
// Tone is deliberate. Ramadan, both Eids, 14-August and Milad-un-Nabi are
// celebratory. Shab-e-Barat is gentle and solemn. Muharram is dignified and
// mournful — no "Mubarak", no gold sparkle — observing the month with respect.
// ============================================================================

const OCCASIONS = {
  ramadan: {
    label: 'Ramadan', motif: 'lantern', tone: 'celebrate',
    primary: '#122A4A', primary2: '#0A1B32', accent: '#E8B923',
    greeting: 'Ramadan Kareem', sub: 'Blessed sehri & iftar specials',
    footerGreeting: 'Ramadan Kareem', footerSub: 'Wishing you a blessed month',
  },
  eidfitr: {
    label: 'Eid-ul-Fitr', motif: 'crescent', tone: 'celebrate',
    primary: '#0B7A4B', primary2: '#075C38', accent: '#F2C53D',
    greeting: 'Eid Mubarak', sub: 'Celebrate Eid with your favourites',
    footerGreeting: 'Eid Mubarak', footerSub: 'From all of us to your family',
  },
  eidadha: {
    label: 'Eid-ul-Adha', motif: 'crescent', tone: 'celebrate',
    primary: '#7A341F', primary2: '#592313', accent: '#E0A23B',
    greeting: 'Eid-ul-Adha Mubarak', sub: 'Fresh off the grill this Bakra Eid',
    footerGreeting: 'Eid-ul-Adha Mubarak', footerSub: 'Barakah and blessings to your home',
  },
  independence: {
    label: 'Independence Day', motif: 'flag', tone: 'celebrate',
    primary: '#01411C', primary2: '#012B12', accent: '#FFFFFF',
    greeting: 'Jashn-e-Azadi Mubarak', sub: 'Celebrating Pakistan — 14 August',
    footerGreeting: 'Happy Independence Day', footerSub: 'Pakistan Zindabad',
  },
  milad: {
    label: 'Milad-un-Nabi', motif: 'mosque', tone: 'celebrate',
    primary: '#0E6B57', primary2: '#094C3E', accent: '#E8C66A',
    greeting: 'Eid Milad-un-Nabi Mubarak', sub: 'Marking 12 Rabi-ul-Awwal',
    footerGreeting: 'Eid Milad-un-Nabi', footerSub: 'Peace and blessings upon you',
  },
  shabebarat: {
    label: 'Shab-e-Barat', motif: 'mosque', tone: 'solemn',
    primary: '#272561', primary2: '#1A1945', accent: '#C7CBE6',
    greeting: 'Shab-e-Barat', sub: 'A blessed night of prayer & forgiveness',
    footerGreeting: 'Shab-e-Barat Mubarak', footerSub: 'May your prayers be accepted',
  },
  muharram: {
    label: 'Muharram', motif: 'mosque', tone: 'mourning',
    primary: '#161616', primary2: '#0B0B0B', accent: '#8FB6A3',
    greeting: 'Muharram-ul-Haram', sub: 'We observe the month with respect',
    footerGreeting: 'Muharram-ul-Haram', footerSub: 'Sabeel & niaz served in the spirit of the month',
  },
};

function FestiveMotif({ type, size = 48 }) {
  const s = { width: size, height: size, display: 'block' };
  if (type === 'lantern') {
    return (
      <svg viewBox="0 0 48 48" style={s} aria-hidden="true">
        <rect x="21" y="3" width="6" height="2.6" rx="1.3" fill="#fff" />
        <path d="M16 11h16l-2 21a6 6 0 0 1-12 0z" fill="#fff" opacity="0.92" />
        <rect x="19" y="15" width="10" height="13" rx="2.5" fill="#E8B923" />
        <circle cx="24" cy="21.5" r="2.4" fill="#fff" />
        <rect x="18" y="33" width="12" height="3" rx="1.5" fill="#fff" />
      </svg>
    );
  }
  if (type === 'flag') {
    return (
      <svg viewBox="0 0 48 48" style={s} aria-hidden="true">
        <rect x="9" y="6" width="2.4" height="36" rx="1.2" fill="#fff" />
        <rect x="11.4" y="8" width="28" height="16" rx="1.5" fill="#0B6B35" />
        <rect x="11.4" y="8" width="7.5" height="16" fill="#fff" />
        <path d="M31 11.5a4.6 4.6 0 1 0 0 9.1 3.5 3.5 0 1 1 0-9.1z" fill="#fff" />
        <path d="M34.4 13.4l.95 2 2.1.3-1.55 1.5.37 2.1-1.87-1-1.87 1 .37-2.1-1.55-1.5 2.1-.3z" fill="#fff" />
      </svg>
    );
  }
  if (type === 'mosque') {
    return (
      <svg viewBox="0 0 48 48" style={s} aria-hidden="true">
        <rect x="7" y="20" width="4" height="22" rx="2" fill="#fff" />
        <rect x="37" y="20" width="4" height="22" rx="2" fill="#fff" />
        <circle cx="9" cy="17.5" r="2.4" fill="#fff" />
        <circle cx="39" cy="17.5" r="2.4" fill="#fff" />
        <path d="M16 42V26a8 8 0 0 1 16 0v16z" fill="#fff" />
        <path d="M24 9c4.2 3.2 6.2 6.2 6.2 9.2a6.2 6.2 0 0 1-12.4 0c0-3 2-6 6.2-9.2z" fill="#fff" />
        <rect x="22.5" y="4" width="3" height="4.5" rx="1.5" fill="#fff" />
      </svg>
    );
  }
  // crescent + sparkle star (default)
  return (
    <svg viewBox="0 0 48 48" style={s} aria-hidden="true">
      <path d="M34 24c0 7-5.6 12.6-12.6 12.6C28 35.2 32 30.2 32 24s-4-11.2-10.6-12.6C28.4 11.4 34 17 34 24z" fill="#fff" />
      <path d="M38.5 12.5l1.3 3 3 .4-2.2 2.1.55 3-2.65-1.45-2.65 1.45.55-3-2.2-2.1 3-.4z" fill="#fff" />
    </svg>
  );
}

function FestiveHero({ occ, storeName }) {
  const mourning = occ.tone === 'mourning';
  const titleColor = occ.accent === '#FFFFFF' || mourning ? '#fff' : occ.accent;
  return (
    <div
      style={{
        position: 'relative', overflow: 'hidden', margin: '10px 16px 0', borderRadius: 20,
        background: `linear-gradient(135deg, ${occ.primary}, ${occ.primary2})`,
        color: '#fff', padding: '16px 18px',
        border: mourning ? '1px solid rgba(143,182,163,0.45)' : 'none',
      }}
    >
      {mourning && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: occ.accent }} />}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ fontSize: 19, fontWeight: 800, color: titleColor, lineHeight: 1.15, letterSpacing: 0.2 }}>{occ.greeting}</p>
          <p style={{ fontSize: 12.5, marginTop: 4, color: 'rgba(255,255,255,0.85)' }}>{occ.sub}</p>
          <p style={{ fontSize: 10.5, marginTop: 9, fontWeight: 700, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase', letterSpacing: 1 }}>{storeName}</p>
        </div>
        <div style={{ flexShrink: 0, background: 'rgba(255,255,255,0.14)', borderRadius: 14, padding: 8, display: 'inline-flex' }}>
          <FestiveMotif type={occ.motif} size={52} />
        </div>
      </div>
    </div>
  );
}

function FestiveRow({ item, currency, design, disabled, onOpen, onAdd, last }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen?.(item)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
      style={{ display: 'flex', gap: 10, padding: '10px 0', borderBottom: last ? 'none' : '1px solid #f1f2f4', cursor: 'pointer' }}
    >
      <ItemPhoto item={item} size={54} radius={12} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--c1-ink)', lineHeight: 1.25 }}>{item.name}</p>
        {design?.show_item_description !== false && item.description && (
          <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.description}</p>
        )}
        <ItemTags item={item} design={design} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
        <ItemPrice item={item} currency={currency} size={12.5} />
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
          <AddButton size={26} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'}`} />
        </span>
      </div>
    </div>
  );
}

function FestiveSection({ cat, items, currency, design, occ, disabled, onOpen, onAdd }) {
  return (
    <section
      id={categorySectionId(cat.id)}
      style={{ scrollMarginTop: 104, borderRadius: 18, overflow: 'hidden', background: '#fff', boxShadow: '0 5px 18px rgba(0,0,0,0.07)', border: '1px solid #eef0f2' }}
    >
      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, var(--brand), var(--brand-2))', color: 'var(--on-brand)', padding: '11px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 15.5, fontWeight: 800, letterSpacing: 0.2 }}>{cat.name}</span>
        <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>{items.length} item{items.length === 1 ? '' : 's'}</span>
        <div style={{ position: 'absolute', right: -6, top: -10, opacity: 0.12, pointerEvents: 'none' }}>
          <FestiveMotif type={occ.motif} size={56} />
        </div>
      </div>
      <div style={{ padding: '4px 16px 10px' }}>
        {items.map((item, idx) => (
          <FestiveRow key={item.id} item={item} currency={currency} design={design} disabled={disabled} onOpen={onOpen} onAdd={onAdd} last={idx === items.length - 1} />
        ))}
      </div>
    </section>
  );
}

function FestiveFooter({ occ, storeName }) {
  const mourning = occ.tone === 'mourning';
  const titleColor = occ.accent === '#FFFFFF' || mourning ? '#fff' : occ.accent;
  return (
    <div
      style={{
        position: 'relative', overflow: 'hidden', margin: '18px 16px 4px', borderRadius: 20,
        background: `linear-gradient(135deg, ${occ.primary}, ${occ.primary2})`,
        color: '#fff', padding: '20px 18px', textAlign: 'center',
        border: mourning ? '1px solid rgba(143,182,163,0.45)' : 'none',
      }}
    >
      <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,0.14)', borderRadius: 16, padding: 10, marginBottom: 10 }}>
        <FestiveMotif type={occ.motif} size={44} />
      </div>
      <p style={{ fontSize: 18, fontWeight: 800, color: titleColor, lineHeight: 1.2 }}>{occ.footerGreeting}</p>
      <p style={{ fontSize: 12.5, marginTop: 5, color: 'rgba(255,255,255,0.88)' }}>{occ.footerSub}</p>
      <p style={{ fontSize: 10.5, marginTop: 10, fontWeight: 700, color: 'rgba(255,255,255,0.72)', textTransform: 'uppercase', letterSpacing: 1 }}>{storeName}</p>
    </div>
  );
}

function FestiveBody({ sections, currency, design, menuBanners, disabled, onOpen, onAdd, hasFilters, storeName, occ }) {
  if (!sections.length) {
    return (
      <div>
        <FestiveHero occ={occ} storeName={storeName} />
        <EmptyMenu hasFilters={hasFilters} />
        <FestiveFooter occ={occ} storeName={storeName} />
      </div>
    );
  }
  const activeId = sections[0].cat.id;
  return (
    <div>
      <FestiveHero occ={occ} storeName={storeName} />
      <ClassicCategoryChips sections={sections} activeId={activeId} onSelect={(cat) => scrollToCategory(cat.id)} />
      <div style={{ padding: '0 16px 10px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {sections.map(({ cat, items }, i) => (
          <React.Fragment key={cat.id}>
            <FestiveSection cat={cat} items={items} currency={currency} design={design} occ={occ} disabled={disabled} onOpen={onOpen} onAdd={onAdd} />
            {i % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(i / 2)} />}
          </React.Fragment>
        ))}
      </div>
      <FestiveFooter occ={occ} storeName={storeName} />
    </div>
  );
}

// ── Occasion cart icons ─────────────────────────────────────────────────────
// Each festive design swaps the footer/bottom-nav CART icon for an occasion
// symbol. The footer nav's icon renderer (FooterNavIcon) accepts an uploaded
// icon as { type:'upload', url, opaque:false } and draws it as a colour-tinted
// silhouette via a CSS mask — so we pass each symbol as a data-URI SVG with no
// asset upload and no change to the icon library. Shapes are solid fills on a
// transparent background (the mask uses their alpha), so they tint white on the
// cart button exactly like the built-in cart icon.
const FESTIVE_CART_SVGS = {
  // Hilal — crescent moon (Eid-ul-Fitr)
  hilal: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>',
  // Moon and star (Independence Day)
  moonstar: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M18.5 13.2A7.5 7.5 0 1 1 10.4 4 5.8 5.8 0 0 0 18.5 13.2Z"/><path d="M19 2.8 19.76 4.95 22.04 5.01 20.24 6.4 20.88 8.59 19 7.3 17.12 8.59 17.76 6.4 15.96 5.01 18.24 4.95Z"/></svg>',
  // Masjid + minar (Ramadan)
  mosque: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="3" y="9" width="1.8" height="13" rx=".9"/><circle cx="3.9" cy="8" r="1.2"/><rect x="19.2" y="9" width="1.8" height="13" rx=".9"/><circle cx="20.1" cy="8" r="1.2"/><path d="M7 22v-8a5 5 0 0 1 10 0v8z"/><path d="M12 3c2.6 2.1 3.9 3.9 3.9 5.8A3.9 3.9 0 0 1 8.1 8.8C8.1 6.9 9.4 5.1 12 3Z"/><rect x="11.2" y="1" width="1.6" height="2.3" rx=".8"/></svg>',
  // Goat (Eid-ul-Adha / Bakra Eid)
  goat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M8.2 4C5.3 4 3.4 5.9 3.1 8.5c-.1.9.8 1.5 1.6 1 1.6-1.1 2.8-2.5 3.9-4.2.5-.8.3-1.3-.4-1.3Z"/><path d="M15.8 4c2.9 0 4.8 1.9 5.1 4.5.1.9-.8 1.5-1.6 1-1.6-1.1-2.8-2.5-3.9-4.2-.5-.8-.3-1.3.4-1.3Z"/><path d="M6.4 8.6c-1.3-.3-2.5.2-3 1.2-.3.7.3 1.3 1 1 1.1-.3 2-1 2.6-1.8z"/><path d="M17.6 8.6c1.3-.3 2.5.2 3 1.2.3.7-.3 1.3-1 1-1.1-.3-2-1-2.6-1.8z"/><path d="M12 7.3c2.7 0 4.5 1.9 4.5 4.5 0 3.1-2 6.4-4.5 6.4s-4.5-3.3-4.5-6.4C7.5 9.2 9.3 7.3 12 7.3Z"/><path d="M11.2 18.1h1.6l-.8 2z"/></svg>',
  // Roza-e-Rasool — green dome (Shab-e-Barat, Milad-un-Nabi)
  dome: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="6" y="14" width="12" height="8" rx="1"/><path d="M12 3c3.2 2.6 5 5 5 7.3A5 5 0 0 1 7 10.3C7 8 8.8 5.6 12 3Z"/><rect x="11.2" y="1" width="1.6" height="2.4" rx=".8"/><circle cx="12" cy="1" r="1"/></svg>',
};

// Which symbol each occasion uses for its cart icon. Muharram is intentionally
// left out (null) — it keeps the standard cart icon, as mourning months carry
// no celebratory emblem; set one here if a dignified symbol is wanted.
const FESTIVE_CART_ICON = {
  ramadan: 'mosque',
  eidfitr: 'hilal',
  eidadha: 'goat',
  independence: 'moonstar',
  milad: 'dome',
  shabebarat: 'dome',
  muharram: null,
};

function festiveCartUpload(occasion) {
  const svg = FESTIVE_CART_SVGS[FESTIVE_CART_ICON[occasion]];
  if (!svg) return null;
  return { type: 'upload', url: 'data:image/svg+xml,' + encodeURIComponent(svg), opaque: false };
}

function FestiveMenu({ occasion, ...props }) {
  const occ = OCCASIONS[occasion] || OCCASIONS.eidfitr;
  // Swap the cart icon in the vendor's own footer items (their order, labels and
  // other items are preserved); normalizeFooterItems supplies the standard bar
  // when the vendor has none configured.
  const cartUpload = festiveCartUpload(occasion);
  const base = normalizeFooterItems(props.design?.footer_menu_items);
  const items = cartUpload
    ? base.items.map((it) => (it.system === 'cart' ? { ...it, icon: cartUpload } : it))
    : base.items;
  const design = {
    ...(props.design || {}),
    primary_color: occ.primary,
    accent_color: occ.accent === '#FFFFFF' ? occ.primary2 : occ.accent,
    footer_active_color: occ.primary,
    footer_menu_items: { version: 3, items },
  };
  return <ClassicDesignShell {...props} design={design} renderBody={(ctx) => <FestiveBody {...ctx} occ={occ} />} />;
}

export function ClassicDesignRamadanMenu(props) { return <FestiveMenu {...props} occasion="ramadan" />; }
export function ClassicDesignEidFitrMenu(props) { return <FestiveMenu {...props} occasion="eidfitr" />; }
export function ClassicDesignEidAdhaMenu(props) { return <FestiveMenu {...props} occasion="eidadha" />; }
export function ClassicDesignIndependenceMenu(props) { return <FestiveMenu {...props} occasion="independence" />; }
export function ClassicDesignMiladMenu(props) { return <FestiveMenu {...props} occasion="milad" />; }
export function ClassicDesignShabeBaratMenu(props) { return <FestiveMenu {...props} occasion="shabebarat" />; }
export function ClassicDesignMuharramMenu(props) { return <FestiveMenu {...props} occasion="muharram" />; }