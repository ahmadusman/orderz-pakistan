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


// ── Ramadan nav artwork (embedded WebP) + per-occasion festive bar config ──
// Occasions listed here render the ornate 'festive' bottom bar with their own
// icon set; occasions NOT listed keep the standard bar + cart silhouette.
const RAMADAN_NAV = {
  cart: 'data:image/webp;base64,UklGRnhkAABXRUJQVlA4WAoAAAAQAAAAtwAAtwAAQUxQSKYzAAAB/yckSPD/eGtEpO4TjNpGklTVXb9u/oTP2UUQ0f8JwA9JvkgABHfueOqOtTThKHVjDHc1ughHK8TZGoBkJsnGFhERmRGnbNIGDEBU3KJmt274AAVrdUv3Tgd39NLKHb9k/YzBoG0bQTF/2LvtH0JETEA/+pqKOnV07q5GqhCGhyp7FVEF6dLwKKJCBYWyKX1GhQNGm61hW/GLL8rSw2J+aESlyrNCyLBWeVa5XWmEk/vm147e+P9XLaX/v+daa58zPXQM3dIl3SAgooCEKC1vAxGEtwJKd7xtkFZEOgWZoWtokO4aOicYmJ455+y11/PCOSB86tLnQkRMgDfa2o5J0rZtbft+RGSWuqx2V9s2Cm0bl23btm3btm23bdtdiDj3H3HGeR7HmTmu3xExAfj/zPV/2//ZXe+J/90kkMaRAPlfQsh8l8KV+B9IbuWEsixZkVNIQSVekXKhF3vApaaf0jJLIfDChWne1rNCCeE4QNLDTN8jL/yFZclXANS7f/VJI/yPKy35+stluSw5ALJEp7E/R89a2Lt/eMewHxRMRwtECm/eFH0v4XLD3PC3XFlE8KBTnNtuMY/2M00vidNj3SyUw5KAyQOHLd5/6tDBmG+vZThzxZJ5k7ncxjg+OPqhicidN69Jub171ufVBMCTZXDVH3nq2KhjuwdV1TQjzX3fE2W0VgLY+Rnf/9efdyz97sclsaev2oNVb8s5NKfX59WPL28+dj7u5LzTlgPmauEfdMD+Cy9ZUymvUApA3Y4tnp5ffrLwkYS0bI/xpSUlPk2++9jnOMYxjnF8BKSUAOm99/fxYw/zppzaEXsdUPIf2ASrqh3UV5YpruQthAJQbty+c0s3mXzV2+YntfdZctrjLP5TBPb5fIakyfRo2/hurNkKCCVeBGmTn0jknT212goLUJ03np7fJeWd3uHuIK/PR39f8qEti78Y0r/xrZVpi9KOn2j4SbAsVS64akQYSfp8DgHvw4sFi5rZdQEo8QLQ24nM6e2TaJoQFpBnxPlj07t2nNg8Ke6BCgHoO7doWOOikQgYlfrD3dbxc28jcLiryshFF2yS1LCA1ITIpJzt3S1ANckt5t64zTQhFFB42vXDI79ZcXrHnHsibxQ85493LwsgXxigYIXh57SFj/JmLDYfICzHKAf5fYAo12vxRa0ADQtIyybPDggB3sDyOAfGCfh0oID80y+uHDJs9fGzcRdORIjMHRuPwv+Tgxm3VhdFOxcaemK3X8PDv84nVL4S1mpLw+n1rFN94V+57VuNwwAtSTs16capTxyzMZkTL4j3kaaeFFzDrv7epunErbuPxRty78+7AIRUy425fByzj5dWpJcfnM4pycsbb3swmw8/LzD+1Bu51mX4OAVF6gJASIePWlmwNek9u+Ph30+DpBLGr+PcnqZcAl0ub+ncfPTP42bF2Hw4vUbBUg1xOejXqGXdeaYs0JNkos2rI/nVyfEcEU/Adnk67EH5OH54kT8gvHnQ0cRq/XqQjia91/556/f3As9n2nbdcLCrbGpJg1LR578e+O24MdOW3OfBPqHA+6R3Tru78fdPsEZQlAv7sm7Sw14XH/UzA58c/oie65v1WgRFoL0hMzK77iSzqwC5+h8jHZv03qP3x0go8bJc+Jk5nAurG5ZLGnSqvm7YtL9jf//rgb2tHlB9NNCf9CacXjEu7h5mb0LIxexLNod+xY9m8Ydv2GcCb+9IPwys7BhhLm2NTsz20G4KjC8GtN5Lak1q8to7gHo5LtTKdIzx1EGvE5kFUKpT/NIJ1/ZF3yF3N0HRrqonR1d3D3xGeoojKQ7r+esRppGD65hjUU/Nw6ibOZXHUD/jtg0Pe4aac2hH8ny9cvVnsaDVS+LNvaRtaDxp3t8iYf0zaUmUv0uuTeXd6iiZSs3cA2UQGi3Lb0kJWRt9IoUXuwINUo/KFpqcWfOD7jMeHHT/6VR+LY0kYxvWS/cWG0cPP6rJRxU6XSHJWPTm9/lvXhr31vdD9pHelmG8Vgb48AapSZ2Qfa01pHwRKUsA6HCXXF5mks0nTzTAkxWQdvixWTuDapJ9I7hA5NIYpo4Mhchzm3G17hgfyS6Q07hvnnMof+SgnweWzzeOfDd3hnFMgvUxPQPy1xr5XQ/Ue5rz8xXdERhNGs3UKvcZEwTknm5TGzKLZhKgXmC07JC/Sf4eJfIvJ+NfL9szUdImeWIso682VKh3J7VRHhF+g8tLAAXcranPFX2ifdoMQ98E+ntPf1omd/NpiUzqiqHUdNgBn5MPJzat3uwXj6H/sfpYZWzHuVLwic6KyBMC1NxJatJ5yp2FYQWSFgxYdskmnUdfF3FLVWF25iAirv/Oy3bMB5tc8N8v9Wgu2KXgpaCSoa81Kne/M2Rwx8RrWwyXHSeNNh+XNNz17Y+H47MZUM8pCjnP2LTNUIk62/ncjJ3ffXuMDyLnOLZDTlrDzG36YtVgYEAybUN6ebMprDGLBvx2Ip10ns0qb0lXld88I1d87Znb5VJv5ZsvfM8WPzv/Rbs1GrJvlVApNEIVwP5cAHCUt8m9DYb3TiD3Wt87XQGgaLdZO+JO//bla0AQJtKmZke4gboTVp85eWBW1ygAGM63cYs81u+z6ilkLOcBQOntNA6ZxZyuSGJ84V67SK4ugHzRZPz1xbtRUJMjbmW+lWcFjz6qgSAKZTyauf/ydab1hug++ccvo7nwNxYEULTen3/IZ38J2x7XA3AAl7E3HWMyS0CaAO8BzD9+GVz7CLviOysXAbzPyUP548CZ/2kFjNSCQBCDy1PVyJMBqy8jF+T5mXz8RAHuyjXa+/rauNpoHFQh7olv6/Y0Hq2C0seoyTN7S3dlz/G79ryFPZ/JzgfZ3tfHl1M/GaRkgNkxergOCuDJQam30a/i/CU6bhMeN8lT/3p0+BCncot7PpL8w4Umj0FAGiwlRkblYvsrtFek8tprKJkoqSxMYwNY3kCF5ClRwl5znkvcCDnEha+XHHDpTKPCTCTJD6h9TmxYNxsh6p0OtFkvACBh7Brr4ihqXxhB6iyrfUbGwFKN/uKvEjevAgTI5gnVAT1qZhma7FpIFFeq9nW3Eoy3nKelo9zytjMCFupwKeBGA8bW0jlH36ncro31sKQ9bo3PmdHU5HGzGRIvarN+E7+aYy56OvXE3budo6fmPd0IocAOlrGQeB4KEIHTuIfpzOGvcNHF3H0h0fTuJekql8vbFpZlfWPecwVtmYO1+pA5EYbni81WgxolvMdGQr2QSAf0EePz3eA2rsDmXUHWQNMcQvK2EQAVRBMTJTyOaShUJ168Es+e3fFF5HnWACGukL3ZnAiMZMlJtLNqIm8VyBpExtCRAi9RjMrYLAjNSPNFSU4B5pr78y3hxu2nBmCEiDFIsY9X3UJ0Q7zAwIoEFcm6k1FoeDAALCA9A3pdM0Wm0/ctimx9PEtaDebtXqZc1PnnH4oJx1pyeFle+WCKTa4aqH2eQj/lcwRQhWmMha/NL7DQ6XAN965uBwe7RNS+lIX9/jXy6pOYbJIxOJZ1K7/oR59TANXkFOqfjXf2iw18U5RKc2JxmaR9wN4a++G/ljPGK9MItw3TGIWm7AD1X0vm3MuIerprX1bCJGf+Kg9JvfHiLQ9PWP3onIF2viP+3Fe+ktLSq+K6TYznxXB1sUQmPzv5N0maFX/xgCMIAA/wXLHw5m2wLpF4EHw2+/Y17Tzo+ylPTJq5O8FH8tZQ1d/hIlxsffxcxFQUy8/eHHP9KO7uVmBmCkl6Ly+Zf5Wfzm/oAKDAk+dA+sRs1CXgREnXZes+n97bkdOl+S3uHtrhg/e61S/fZge5yOVClJV7PgQIaeaPghvb1urwwUcffTrhLO+0HMQGzxwAEJ6rYCA2EV02uBxavHS+pynZ1b55cNxbpu2Ee/Sd2ht72Ete7QUhwFwFnPHKgdwAwbMfkKmxsbHnyftTh33AOO/i7pYDUKXeEAzUbZN30ho6oZWeeVuhVObS9LV7NnXq8esdkve3fxwBKSgsWHLyM+uKSuQbvDuJ5I2l3d/btelUxoXiRWaXdFHA4HqCZAB1KqWdCU+DVdz9MVzyxJmVGUPo3d67QJ6ossEAFF61mHjU03/2AmzES4ADiChbOCL3+9H0TeKGzKchWaiIgH9D0K/TzsFClyGAsnAHiQ2clj5mDcmEOWUAaQm8arHsnS//0PNxEMvfgJVAWBKo/Es8yZk77EVc3zpYoyYECBzHfzlj9wiZLgXqKAvADs7dvbu9sTWZ2QQKr1w298Pv+OV/kgtNcMzdffcSgEIHm7R1Slvvvt1mdX/Hy1xVIECVeEiyW0LJk/uvU5uEYi4UG/h2ImPmppQ7ZRzj5eUzTOXMVwUrDE4lAcj1e/rj1UpRLJ0+Y5sFXTj2CO+36GspUcerDW2uhNUthcmXtlHbuh2gulA/c6I/YpvP6SPteByplDT1G4dVu3JSgmWnzh1TZt7EepGvwsJs2qTNhlP4VVIqyaoA/k2b1OwC75IUVdJOZBubE1B03mOvnTEzdWsf83Ven9HU1d+kUkCnYgX4YwzjUZff69l0obOnjbA6UyuB8ETj0MfrYjb/9fj2cduXcXmYGxup6Tjx+c06pLA/3UvNE64CcTxzgM/+5NoenIJPSMceDnbGygiT+51yQnxEidGOlzafr47ni/YKb1LbDjObYi47HOEjh+eeMcbK/9g41FyGd0ehr+cpHe2phnn8BOhhPBz4BQcLvHmMjMELSWWkU74aNL6GA5YwjlWgRCDjgCWogQALCzXJ7TWBmXxvgaNz3kGun/gVOlPTaB6Ad0XIXHcfaWNzAiIyjgLAOcdXMIaN4IZos/KWuFgqI1ATWuBcBOCq0TWpEFg+68+v6XkDQMibzts/Ngbc6MsFdahPABBJly2soKbm37E8uZ+G2lgYb7KozQXLVZ1TrH5V3kjl7DzZCXkgFIClT/rUTFQEsADJtduaMRreBCKQacu//OXyDySNsQkwVNnUJTcgpUAJ37PgaKa0rN5F7GFxVTTdMdTxKFIDU51EvQtpK0XRxGc0mh2AIHsn/kNyB/7gXChAKEUXFSB0vJteTUApGfVN//DBuV4ntn0RTkBLAVBYz5k4SfJz3H0IYBg1neq6OaZxoACW6GPKQL6YhZ9SU6m5E3iv0x7dBGOX98EgPlkuMarkpRTepkMjPcsRWAIKgY2jt8GoVfK9q0IA3MWoD3c9jQvw2fJe+Izr+7+FoJtG0+YwWM/bfj4BFRabXsJ6IRMlUtJoHFNH9CG3OHd65EKVxWQ/nK5KROXQkPJOPIySQigLeL0jBiAQtcKNFSwnXDQ/1fj99bAK/2HyJbIZulLTMfGRQvg5rx9ctsLPknmTuBMu+SIJs3w5tLlEyO9N6vmvEu5du/yA/BKJ7kpsMZoAgmvBcQBAfeztSxrBRK2AlglnVwBYIxZCZpG337zzhIOVOkhNm8Nh+YmrI54mlCWAJbzLgYC0ZJ2paGoWjckpA7S2V1ZEsTmZZHwfKDqs0Iy2H0oP7F42qkiDoUd4CkbbQp+nfpVrzbraNBbcnE2mT1aosUM3BFrSoWMeRQoBcJ5w5382I4A6f3LD+9c4uxye78ygTZvLUHfnvWymnNp5gZ5FRaDQaYmF9AIQRIflj+KTybQaoplY/BWbe/KghYfnniUbRwS1o8nrsSfS6bsfXRW7qKn5ESzULupTotusYzY3NSnx3hlm7p3eYhYCac5j49DYJWo8IXnm9/vkzpqAwn9toYLPUBAQxgFpG90Jipa+XZ9tmWPe2HX3myOWSQ1AQJvzZMafT0jGFWngZy66RQADRf1w1VDPrVDq4xOk9/jIBRIkzqam5lrcI3V0PhziNLx6uasFpCgYA5fjGCNoG6a0hwIgTzZmdBSzTxdE1pCtZhOandXkPhyjpsM3hBpB4jgQNTyZE9pf4MF3cyGw8TujadjA/VGbVu02hJXiFaDW6GYQr8AcwK0ZBLAnEZaSUtJsqgAFgAA0RpbCfrZAkKmZ6DCqFAqlZoQViG79xkefoh81tVmPQIAlwYrL7r0w3gJYEgAkahtNzTOWRJNlMU9QgrPY4sb4+7ZYLgGU7P52MQDyhZBY9MSvXXb1VT9/2z7gAASC3+lZHy+Y7Pl3ukRzZxV5MhxbKPLz6FoXEP6YjmF2cdiYCtRnj0H8HUui1sKP9NHm5+rgoxTS+4c7eSV7RcRBeC5oOnHae72mfV0d5sXAAUsJMAOQKBe9efXRb5WEsABLxspP4bRMPIHMKSjOnAxbrMlrtxaIn2nT5r+RxtQ6vx4+jh71QoTcpzFMy4O28UZ7eRCtRsMrzv9ET+SVzX39z59+uGDWqMXbP6oDiBdCyQFLBnhyGfRnQsbl+OxxsBBQTC5FbaSZK873RNiO8pE0WvNRXVQyhprHYc2SXlFtgY1ReJOaNudWaYdJ9PpM9mC8YufFzy8x90HrGjMu327YqwX+uSQaVj+ZNabiPiYURdjQvcfHzkTkF8Ac2trmZ6iX9wA1ja8y1sg55UZjvMJS2tS6+r913Q43SZ4/W14ajuUSiz/2gp+O756JUsd3pUbmKvUi7oC7MSo/4xmr85Y7ldAOFdPZLWp7JslfJ5NySAoFKerGxZF2XIsGTqce1LQ5ntRIbPMhbIxAWAKN41zFr0wPm5kcPR7/1Fxq5jzsW39Y3ePKaVe+2dsvbsqyUiE5YkB/hgEGOCed+62fLv/l1tNrFfDn8S0rMrhyfU4ci1NQAAt2cnjFLH4f6qHRPCE1Al+Exii0p0MfZ2EC+efnb6Fk50ZCNBGj5slNNZY+/b3rjrwRWRBAnzIpceG4Dn+nd9TLPviptz357F0AEu+NiOTYMx4+Grrm/IOEJ12A28N3kQoI+UanMEz4LJb8GnuojfFthzVrbGGusWnYVFRPNd6SGOnhBJdbDThwzTYLJ6g1AzH/n3c/9sp5F1YOdsGqcKIKsk7CcA792Ie+8st//fQNL3j7s2Si96/qO4/68zL9M3zp7I38fTPjRSWkK2QZ77VAJY9JryIG0qbNpyq10DgN00pZxXtBCNlqdOnX6GmLF5VixJLvpi5fkJL26E7Wg2QICEQ+ZJUq/EJ8m/FTeLhvBy7yiLQUBswZ/lf0+ZgDN9aM+KsZXKjmYS8grPGYvU9JGl/89TtkUlHL9fL8+zLR3UTzV6CC19Dmt/AWDRUrtscqrkClu7aHP00xP0G0HjAfjRjKbx2w4fCBLSGetPvhmXo5hEDoQ/MuDh0HptydgFhdvazNYcCXi6dHt5t+69PmXP795s8RjI/pKYuARbrFOyRpcpzZ4XjpAsUH1QTW8f1l9Dpbc1tX6BjePBtlMvZOQ8QP8QtPz5xFH9+WTel8bMJGJAqd3Xkix76Zk/k4y9ZPK1SBlGInp8rBM2DhQFKZBsxs1p8ZlT/du2ttcLsjQ4EqdTak7A5WiObTLZPaRgJA2D0unXjcRzLrzvoPIF6KEOFxTK8sB5gMfrlsC4djNm2aOBTPBCuJcPs18akn+1e09rENPqH3to0QgESfK4kk4UmzIdXNJZa0MI070e1dESx6cwoGp2XW38hH57MWocrBA7mkG/UeZ2V3gfjS4yV5b3XvUnjXsSsCZT9cdZ8kv4R6GRIlSHZCb6bVwNmknF6iCzXt6mWkTEPbFwWXLWCdub687TwOR6E96S/HqBVA6dff+jqyflCl/IBJeR0u1GaqmnoJLhTIiVMolfR38afaLI349ERcdyg3xiU8NYshcZX3HpNkUswBnkXAiMazfPoHWC8D0vohdVMefMv/vL8kkbOB4tk0dnxfnkexeHusYhXybqL/be4EkJeGCs+NiFrYzOhRsIQ8xzZNWB1BWMcBwIjHZZO5s3+i5+6/ayyQyHfi/DIeAyql8s3cXRZcNiRN/JKepeDfnk4jyJcCIC+A40yg/zxLnKVj4toJlMXYaVYlMQTLuaVZwVobaLKKCQFrACGVskAadF/r+LYJYWEwY/I5p/NC1PKmlBKFup40Z7rH7+tRGHdHouyGh5+N4j7gYybnASBrjT7hkGRa7NhmkVjN624hXpKEEqV8ht8XL1h3K2dgGW1W63fGsoidqYA6+XkMBZqXwm/U7WEJcioWvem275SBEgWe6YaTeTy/C125x42ljK+254EFzLgnK13R32MrvwM2mr9gKQVgONNibtD/zooHzjxYeNnCQndyAmp0jBCXHfdntDmME/AsQE0A5mnu98wY8SX5UdBTMxQW8opfh+9af1gKM0aerhvdYULymb+nj4pquQpdiv3Sdzne3tJALMNnqFgQu5C7AvYBGkLiaN3tb4fXatmqdgQAvL1NOS+LxAjewgyaPpjAxpWNw4o9UBaNmhDIfoC+ZrBAxYwM9SfnvLTEs4NnFlkut6vwpXyzh8S+3nnxkJimKcfC5z+esrYP3tk4ZXxPLETQZFxJseoB+y1jIE25S2rwb/ABZfuOB0619BjzCpbx2ygmlRCiFzsrD43YjcghWLkAui+JMtwNFE5l7W854aUZ265n3PYiANB6aXidG+uHFprxxY0BU3d+vP6PjXBvXLEGZbZHo0KeO5OASk+OAwYA2i9Lr50K/44LE3tdBqCcfIs5/C0m5AH2mSLiFDVsnKtkaUjAAX7ijpHXyCYr+C7US8Ls70y//V2vPj17+ypFxMdnRWZZkQyKSHRyfHkgc7wRzuRDPeT9KfygsVn5e5l+MAQQWszcQ8DIsOwHQSrlZKLM94UZ3cnh9R9i+S2wk1psNrtSBhCkIIz7OlTwadJnUss/YhXIl5V4LelNfPok6YmVI4KUQbASjscTLC03jFRIz3YbwGuCS2fJ5PQiUcYhDbw5EXkDmBS3m9qSaaMXWSanHbfX5eU0Mi5MYRltsXQOOQ3V4EDjCTCT9r2TXNyex5XEy3b2p0MaW9uQMBAKdCikAUEhJITjuLSxbWWCZThgSxcEIKQBQAdCERQCCjWwPCJ3cnbpk0+vRducCHxFG2w2ygDywMB7NxPy7WWOobfm3+wG66VJ6TodQ5IITAi8KAUAAQF/Qrjwsm3XLFIeHGM4rxV96WZcC4nhtDXo7YxlcUNAigsiBGOMhz2+ZqxUePmJ+cbLG9+MHW1IwUJfWGLTMcsREBC61ZtI+dGWEKBQvoadDWfHWwYCDtXwvLiyUhICSjRr6XP9kU0yIo6dJ9HHlghFazpAIm9ZACIcQKNUckB/3i8r5Stw2tHmFTz/Xgl+/hHG9l+MjGl4frEeKmE6NEAAziBi8Y8IPBFG5GSDQmM7o/EC8kEVoDYNMJGpGAAyCR96eX/QMCZUBqQlXpqIeELN5laQA0Dpa205PPlwRDlPwKLVrkrjZ+kIwus2ggCUU8dn1DlLOYCA7AaFQ7mkBeAjOj2/SWdSJ5QOsHEmB4BwfXedV2aMPcBzBZEnHIClTDjWM4fjYWkAlnMK7Mo6BUCa24ASOpBGPcAB4S/YAEw7pwUBaapVpivnMMohFYDw3Kj7lOsGLEnnpdUksCILoQAERzT+Y9Lov+mMLfLFpcTH2/rnAp4pid708hgEAp7DcLMtLxe1BGDh+fmAm5COH9AM4vpTQQBStBfeoOOPjIwKqPjtqQfxexoVWUhunjp35yPjZ1kACQFlhd4wPDKizRd3GfDusLlkFgql0fjKWdIA0rpGzdjzOz4ESOOGUdUs5fgpOECKJY2fE1QRuOBS2g9tAWxCyoEqi7MZcHu3rj9dY9qdy45fQTInZmyb6v02ppK2Y4zW5LUvnrAsKGyjlx8i8MXHG7PLgPoryfkQqvHc14A0aPizcISRsTYC5q1Pt70d1kqIXEs8pO0Yow2Z8NeQxj2nHzF+ykQQcPIMaFe+/4ZnpNbGODb5wHsmM1n4gl6e6i9sCCldjjjhUV5hLslgCLTt56KUpHElUhRvE+xQU+hS0Gj1sTSk224Spq3LN4Qy5NnA5zhk/ObPq3QbvidAQSEiyt/PMfs+q9XvNAOmfL85uSXK+0j6PI5wuVxAaJcPUdkMCwHbzZPCUqR0coC3ukEJS0ACFj/GcwnG0iJr7d88DLi/S+vvr9KTdJV+kYkAHJ+9bPLPZ5g8IKx7bIrvwujiwHNB4Bgdw2CFgALuCLxoMPyFhHLjBaWjIBCYjpBiK5hDDtu9/pwvaVvbXJPJQ1PGb7hg/FTAeFw278z95hQP5kaRkgpQRnYLk+mjJ4lCwTAkP5CdLCAlDQq5YCfSTyA4H0VahkUamqCiFFkpFknDTGVk/AmYHGAOKFkQRa5y3/T1SUw5T7/1WRRAqnfyTSPv9ZnCB/UBWBIFFeobzXvtMgUgTPDpKLF2oOVISaF/7YMDHYUBheXUXku8fUMZUJjy2yD6H1YOoHwx8GFPpmIesASgYwrHzUilPSKkIg1waRZw28+KALp6yZFTeSZKSrxSAfddajvyAjUgnp19GyW98JcmAwjKgb9gGITzCF4AEpXBnLPwAqC7MRR2C7xCJep52PNXMr0VUDvATZnuAjAyUoTgR+Nlz/9w06uCwm8mh+9EKwdQzjmY2nmfSQJKa6BiRKYgYOk6oO0W0gDSNIK8LYQglFO/lHFl7qZ5eZLhl/nv75nBjxEqGgSITARAVzW4Kn9NOnaD0/wA6lW9RR/f3KkBECdhclc8CgLkRUAJkgBpQd5RIABHNAEuwLIBwXa0cSJB8uU5RnFNO9p0+la0MJA2Yh2RIZAMAcAN/Mbscxm+Ve/yMOSrEcj7hE4V+4Y0IK4DrAkJ/2eAsBA4DMiCMIB0Cucy8gT8jWghgO2QeOkiIt6udjwjNdbmdGA47fDBJZmuQgGoBlnyMX2eZ5llEzxVIF8JFNaanNCWscrvUXxhUVspBaEUwLD8t6UBpVUNgAUKCFaGra5bFJB2sXx06e0wLy/RnrElGa9tPiossYg2DO7JYsj0gEBBYAKvLH9M03g5u8N6NZb4kB5uRuBN5BEEvkS6IzUA+OACLmgErAWVs1/Dv2XIujhXosQ0M+YNw6szr/JrYCd1cMWdIuv9e6BAQVTjmVCUfMIq3/LbVyVQJJsm5881a9esXbf2OunduGYd4Dj5IPFDvAIEnGpAkzUKpDANIM0yDUKaelhXvZ1UZCW/edPczo1c57155XU6wd0bFDkEUwCBqvjEDAJw34dlnPOqILGdmv8Uz22OFyz/Pp4f2gXPreJQvMhyjs/DOAAj2T7ESxNchsipcA5GME/BfuYL8W40h4Y95eRXZonPaFO/pOdT4PkUEAhsENdMoiKLeAJzeOstTGXDekYTLskEXACEsZqV5V403vgmVpJdXplEaR8dnlwfE71h/RYv+fTP9TDCCXnLjetnggzhFGlGceShpBKmakWKg4kWjUHrvHZ8Bie/Ep+Sg9BrdbHwa173INo0/ktkIa5DgpiMWP5VFtXW0fFVhAUvAqFO0sOPEHALeRSB/66PdePh//pJxxp1CP7TR4nENj74X62IOLWE0aM2HU7Li3qHOBMraFPrr8pkcDlTUmArSl4hc8hEnpGAoKyFCfRwh3QpFSQn0EkrpKSBcnKAwpbSsJwyglBKOZC6AXDBdjtQTs2KxnXnApQPgfuuuUt6yA1B1lU6jq67MhNF0hUYgUfhCIuxb+0Z8jtnIGTh1SdiJRTqG4cp+SFhoTN9bA7lQBsLqKqlgaMduDKuODaFHV6J4hSNA+O8CTvoJzi5jRdd/PYeFplvPtxz68kYoJxNY/O3DSkPJM+Ckmwo30rmJDTN5gh0JWM3rIDo36GPXWDB4JLXQiUIxLUQBAJAGcDnBSBQqrCjLgAARWsATyPlUqhHsqX4iQml8L3vQm3RjzbteCaJvAL7IOBwtPiWcUMnkmaYbOrw3q1UgsQck2Pmy2BL8FFScdSxUiINLgdKRVhWOcByWYKWrgGYy0pI4S1ckkHerbBcUrzmZXYV8ZOhb9gfl/hvrKZNE3timQyOexUF96LUVW86D87ifKDjkv0xSjpvUPMh/LNPdEUtvRbWch8RZWzAAwe4lQzAg3pQdy8CoBgJn+tvjOwSLX9vCRzg2CNMdi7ks27TcXhFH+WS9y7ASKYVQugM2tWLMqsBAERREfyQDn8dM4nSVw6oOHV9j/TQaiJqZprL0LwN5BmvALAzkHdxiCXy5gclFpHyQQBAbz4VTWzviEjU1Q5tfgInt+ROUmj2lLmvG9bF5+QPQS6ncMLPtEkSAUPHUG8YiueWnoTnRvaHv3FCz8aZCkC5QlbyWSe0I08Fy3G0qXkGKRuxWSjaZiM+IpNOvoMKX3aFoNxo2saTkwNACUDXmAEdQAnQCaAEoAUAGWTd/xpGUSE6fRKBD394THbEaWrDtKUomxHn7woapgcNdpzmu3wrRgMWSjuNsx1DkggcXDMaHOCfBsM/Zf3vkBS2gO9Xckgrsn0xx1BzJ0Z2Km80DDXf6ce2nS8Z8uHdctJw93yy3kXa5LoBfQUDvEpCAACRcgOQOpuUUpCq9uP7pD77epvsdv+mTc3PSflwDq2G1Iyp2A2/0GdrDsKrdo6l7XjexX91ZYiiAsAP1LZmb9Qud5WOYU4JrABKF4RjjC6Datdoa6ah2nTxqB89C+VKvMPkcCKCLKtLNMRLl3oTNnWCmFYqQhtt83wFvEmHttkCp2TidWHT5vfycHYqqTeq+z+xc0QcjWcyfkUf20mF/ykTTyTtEmLflaBtmkxO+RXbjU3NnkhFjB03GOPwQWjBoFYXEuiuxa+0V0QcX+A39LC7cgvRMb405xzSUwILWbI8L+2tA3e5bEPDJ3mgIjg/pqZmP1WhYrXaV/M04HHsOT9/ISJz4l0mhxvwX1+SmRBfr+wI9xXWa3ygavmyZaxJtGlzLhRlEyf7mdMFUrXnckweXOQLKeocSdtweunCBbvFJ3jFs3gJeZbesO1bJR8ah8bUgCwk9W4ah5ot3yTJ7cNPMj6yCfJssnSSPtKbmdklEjv7ZymXA1V3kId7bSdpGgyiTc3dQqF0YjhtanMePe5rm/TdfyBuff0cPBdG1Wf0eUl2CTDy6+9TJqfQz5nMSCLpST/e2vXEOHTYGq9OinxkDDU/RkTnrGfdwwr9J5u81BQqF4Y6t0gaf8cYY5SLfhSAof8gZFLoeId8PCp/8W63E2sCE6ljUP3djPIJw6jpmFvh+C7n4OxGcfT3vQ/PhULuEYcTDalJxyEHa3tsMEyukYDw84UAjpIGkjmPbl5eFSqUReFjBjxcctoV01mWeOaYGMRJpA5IRMQbh5pDMJZMyObPtaJ6HKV+A88FCWAytSGfkA7vWnm/NhiS1dQqPXi4IxXScsHhzcLBAi9ZoSt5sFvBer/xKcl2mEubg/ibG120MIw2HSexQNC0mZfZBy2GVcUvvDFLqrOkFpCu4BvUXFyjwDvX6F285kNkdL0HiMVzkurOKuHjh1BKvIiwZCApiifxZ9l2fCsM5u5Fw0Vlr2M4iCPxTggZcd841JwLqLSzGEfyD+zny0iA3Giv0JA2DwJAVa/NWa6qjXKalvS5N30EbHr/kG3Ww4V/KpUAoDCfG8MOk+yLO3cB7Kamjt/gdFOhFzWN1jVUDc63Bvf51XBKJefyCUkJ2PHFW6A27elhDxkkXIgl2/TWKlrQVAOxVLps+fdJ8opLiBcw1BhZBoASAvlTc8puo7Pg0w/kBpYRnahJHQd1Bso6Sk3NwyI8/TiAyBzHKR4b+9KDuY/82X1rN2n3Nr3soNzCjY3EyOkmYAsSAHnHjRdxvM6MmB65ABe6cEUT+m4CwN2HIbluG4c2v4TTGdTQ2tDm11jPHkBbppuhg6rnwcI3XRcR38Zo09T4uBEAolIc3TFQK+KSEGg/yAddvpY2m6DwohJHSd4ZEQb8aD74NTsppTAwiD9gETWNTtlU1hmc98VAUNgbS7fG9oXp6XFc3Z2TUekGqdfF2UotpJnXDQecXii80Ul64l2kVmLJPQPNMYVzNbnCdfF8UiMLX9KjyRNFxDy2Osbb6Xfmbee98C9CKOadHaK0matOvtE1lYBR52/mPU+a5F2+s19ynLhGrzHVnQtRCxIvjLWGqXdJ7azbTtYK593hJTMeknbcuVBqJFHKY4zxcj8WselTfSKZNH+VDb3GAnG2U66xc0o4EsRxnIl6l6TnwVgObUkfacenSLSV9f8StofUXvKxOO1ls/9O20NqL+MUjOYKf9Km0Sw5mb2fOSSb5AeiFdhwz92GorBprx++d1KqIfEFBNwLRPzyeRZ3DWXTX41NrTfsIWuFseCrDJjSHyenMX8TAyadidNSiprUmrYZ09T0OMLbnwwWwAgGinQMohh/jDibVCdb0BYSFGk3IYD9ZtlKVnxofA75ApyMgpbzT53aN7IEjLwCbReeOhX7dVGc1grDSMdrLpTl96u5DFBobutAHG8dcD4T1aF4HU7D/FrAqAe5VIj6i+MSdnZ3SF7tQT8pAzIEVuSWQGCntbRc6HKBpGlx9OY3XGKFougDOqjafcVQFJdmPWE1YnxCLUkBYh3c6nTGWH56nHenVEdAVztQlhDSkiioLCGkJWlrEgHrT77LP3vyG89fsNxnqGnD2XtgdFQ0rwsBkPNRiL+euDc5YXTbAauP3f7Zxx62DDzDf1cHVYeuPhm/b2bPFiNu9n18YoM3Eutok+IQOqrkNFY1dzsEEnG/HpnwyfSmP2wnmZFC8tmCIlD/QyhUW6NJfT+N5OYhNXtw4TXvuw1A7NQLdaO9qs0XVwLA2LiyBcruoHfjl3271mnc+mcf73WEAqCU+m+jlAJg4aMMxo9q3aHNe6PGbPByU9F1vmVPx0DsMH8oxqpbGMsXIlAk61adPzN//LjxfDIzr86tVmIHTQso+IupElChM7mgyOADGdpJuR4z8Ted/smZB9cDxJz5iCm8FRUgZP6tLcd9f40kr3lIzsCffFBYKvxrSRdYARWQ6LOiN5QokcwJriPknQtJJHnrp8uey30DxdwdEA0XWueYCwVg0PZP/feY7pPjnjzzkhyrErgKojnpLYtlE8omUZk0jQU28Ag2kkzc5Tk1pMXw3WZjEgMIzaSpePsi1C2JLeBPX74mABBDw7/W6JzgXwxbi44kq46Rtctq415zyKZopc3w/PSt30lyMQA082iH0Xk0Fb3rD8K6BRXhAaT+F1xu9+548xsQzZrjDA/DPePIVzBGBWphWvbzOVILIY1A4oMdQy3rAs3QUvwBWGOSl1rBUszzORyZg5qYdo1nKnUNQAhACC5UcKOT6ea21iZiJdM4CC8o+tvSMvHKeCLeSLANyC/wNJ7jd8j43mX1M10QhAIbaeg3QdC0z+uqX9A9wZ+Ag9dyQ7++aSrwRr7qORfHkKMKoFoDaUEoUeR02jxLvogUeROcW8FCvIh0r0peEyakgCWalkCB6TTvXUgvWawZMJeVJUpWhgNQ3EJTcwv5npJNkZKpU6P3IQAQRavAWsZPcgd1SmLz9oZMu8CPELAvNQtBvICFyfSyG6wXkHidPr6FgF95zj0j2awW77aySk7gIYlSJeAv417aVj38+JdziW3pprXAEygCAiXqoPxDOqRZl3uIr8OeR/f7oWR7FCmm6np4MsRlSSktJQAh8j4xtjmmJAChLCml2yp4h8llZKnc6JgHw5KfbO3Oznl+95LkheLWTyGQAJFToSazd33iBg9/bjiS/MULVi3uQFuBLA8MIOBunN89asuOH6elb1vHUACFqt04KcYtBxp9XhjPV1B4n5oOa0NB4fnlBlYGjvYSccfrFgJQhTNjMib/J3rjxyh3gI4AiJTbBONNK39akXpKpU+fMOIvx0ul0m4tCFx9CgDCQaMOABCTtpXmUJN2HzzzcCc+Me8DQNk+M/cf2DWxXQjgxixj0+ZXcANB7SZsO7B9aqcCAMRQvovj5OFBkxs+MjnreRQABmXQFqBAchpaL+l9mFfGHuClpyyjuLTsF0mN/B/cgCAEwHUloQY6qRc1d+0m6fP9O38aD2/666zNwFf/JSHm+ZlJEuKTKwycunveglPMyjvF9hkyegc9B9PTekhU20VqggqXH4MtJIBx9HJzGMgK2SRnxT5MWDPi8WkoA0iHSUPcqFaiHfWV4GuOts2veOsOSWYw+5d21fpuJvcXx0Ta1OyGUnvI6H+1eHcJbS9J3uyKpfRp50xIgmalYiUROTqTtiENvKeyQLSWJXCETwujL8pvdO6tf5xBWwpzOgUkqMmTHYB8jxlX4Yghyf5AP8/J3omJNdBs0OuFG+3kraLFPUabpPDiN7ildlTVpqXwvvOg771n7YCupHF4qEgib4QDva+TmjQad09BES/TJT7kGihKS9X//tauFodvv2ZvUyPkrPhZxIA0NhnbFE2MR7bUXmdt5wU/LzlzK2QG38x7i6RvaYWJPOeeRQ+/Do/jV/VXaZKrMZb9yyQfnjNjTvc9pKd4MFNqoGksaRvSJj+zgEReY8vh45Q68P5Wz6Y3tmR975w24PDMu0I7pOPQWf1a1bmyFUfWLDwpg2Rz3IzHesbE8Raz3hrNX6Jsk5V7DUcMJBN5/RT7R5rd+Iqk7lu++TyWC59euMYGUjuk4/DxB+DkP28PrNho2WvXTxQhp4ltvkvahtSk+bUSor5ScinJrGsrdz05gwuzUOzB4/tk5xjWXGMWtuOUqfTeiLuUG9Fz3Iz7e+/9bJL/QdC4cNRbQRpNGpv8tSBcZBePnk0XlRvt2QITngESdL9N2obUJPf3Bj4jM3+c6LvBzKyoUqVdOHUlOtuX0SUjpit7nrk7gJne+/wDrhavVze3+Zh9fvGQ/SD7HiepSWOTp9sCimlQyMgjuaXIa4bI8WmkNjSa5IPZzSqVz4tit/hHb24PBt5kwM2z2fV6X067QdLwYRkg199sE80TQYgq/1q7xfGko0ljk4+HBEEJlFVHAPmGQH4FlJmTQ9qGRmuShz6vqGA1U9ZGxsfs5b2dHDlN6y+9vwyYmziDWYMncz8z5/2QwoUIbwmg5Cd7SWqHNDaZ+n0hQOGFTRmmSWEBlRdlk7ZDOpokz0xp7gIw/hH5d9XQj0LRieuPXQq9GLPLvIHCA0LeuULe/xKAajb5kCapDelo8tkPJQBL4H9O8UoAqYDX5qSTWhvSsUkydff4NsHuYi74h2BFytKnIRm/+2YjBP7FKoa420zYlUyStiaNdsiEb4sBSuCf7jUHTZ3y5qDs5LskbcfQOLZDAJk3T596ejnrkQaCHq3u2XV5TN9cBnAVC62Sq37d0hEA6GhDozUZ5z1nESTRMnF6/Ho6A1NAZI/tXpK2NqQxlBL+Off05Sfs8bjipco3iq5SpUqoMm74GyOkgNE2yWfLjkngorVz1EPfmV5MagGkBaDCyJMOSa0dIUAaCIWX6hBSCNBQksza+UkRQBJ5V0xOL3mFkgCqDNmdQRIOhRACIGEARWmkEQ6EgBAASUoJIHHzgLIAlIvMYlo1vfdPm6JWAKQFACV6LLlRPAgA6ABCAAICAAgCBoAF/4wrhw7kASAtgYKmaUSavCNOwHMAkJYEEFS8esOapUspPJ9+As+3465cPnYhAYC0JP73FPs9IlFQWgr+QUWiypcvHVIpDK6IML+sDBtJN3g+4XLyXQAQigL/xxRCCGMQUFjCnSe/i0InP/PBh8BK0BD/+1oqVStJEENaWgAMSPzfV4AQBAGI/+cUVlA4IKwwAACwfwCdASq4ALgAPlEeikQjoaEZ7daIOAUEtgQ4B/AMAAIN2zv8r/AOsS7/5z+0eifY/87/ZvM30+dk+Z/0h57v9f6i/1d7AX9a9Cn/G/af3H/u56h/2I/b73kv+p+2fuk/tfqC/zn/SetV/6fYa/xv/R///uC/yL/B+nR+6PwW/2j/ofuh8BH84/vP/09gD/weoB/1/Yc/gHYW/xj8Iv1s8eP7H+MH7VerP4187/kf7b+4/95/6nvWYp+pf/U8l/4H/jf4rz+/YTxJ+Kv+d6gX5X/SfLa+F7EzSP8R+xPsC+wf0X/if3vxhf8X0E/Rv7x/3PcA/k/9B/43+C9kv7l/z/8T5GH1P/Gf8r/DfAD/Jv6h/0P8P/mP3Z+lP+X/8v+X/OH2cfmv+C/8n+b/0vyB/yb+n/8j+9f6D9t/nF9g37df933N/1p/2H50u+mf7g/AVerrFFF+ryIpl1+92PGCPfv9Joe4Boz3RAWYnB3mc1LYeR38A8WKDtgsggLyRW1wGCW/B8eN6idwiN3O7GQO0zqNdlpuMnTsd2Qdu87Q/SA/iHKYaF7PY+Vk0uuEyE00v8eNuub0rlbuxE8djyQCt0ZPKJH8W/VKRnEpl/4xg7wH3VO2xQUrtWf7Wh7rFxgUL6cstQfOUsCMYd6AUPNQM6Mb/Ep4QLeDsNdFudKW30skreNqoXrEv1NsZFcLVPY4s1PlgO5MK0bQcvkP3RnL+f0coDR1ZeYQ3D/AQn3ED51DyaeoTxZWY/mXP5oeAd2+l7xRuCqUD7juPgNN0fzdw3U3ZFqrjM2MqF1Gz2Trr25a09X3hkEaDjzRYee//1burJRZ3mkS3Kxa2aWLP87BNYdscSzzaCff4A8x8OMRvnu4hDA7wyMM5IR+4kQSRQlkFoSKIR2Lx+PaS4FT5y7XZWBNJMTuztNuBUsrN26Na8oJd1fg58U/x+qd1i6iahLvgg4alV+fn/y8eiRk2SVezbDuPhanLq8Lx4xmIuX1A6skyCQT6c9SyUyyL9qUO3VBsoQ9lCoIdI5wFdGR+lZgLq0d1vhxL+E8CMgRLeBFHNTQm5z6KGW2edDpPUv5oFoNcsaZgKZcfY+dftIS9/VzpLSdh8C9if7gZJ3rv2pmQOx6gwh6Eiqa+HPKWNVxwqbWko5T4kjo5BrwHJi9Rd7IFXa2LSGfVSs4Q696BhrLr4rWqt7qiPMCWtwD8Yt6tlUWTwGduE2IP+yncMNJSa9iPPN5P+6T26h8LNgGxso1/xe4KB3+nyyHvr46AOY+T59z7S/t0GBQWZKKM5yO01+jM3CYDEDENbIEU1N3bF2McOEycdYqV2bueyYyp6TMc2B9JmySyET5tGkZYgRr9MjLvPQ/AgUAAP6VmhWfdwSa3HQdx6/T1Oq117c4oV4X3sgaBxbPS4bwEVPzAZn+8IIovjJX8YRnh/6S7SROPc4ZirxkwMkUIKNvn3+9WirWXw9rK+dscZIKqecHF1/Kn6RJFJ5wYmbFEqz2CWUoaCF5WAOtmZe0jRqfeeWQ5hK8Tto2BiXMui3+pg9lZr5RjY0yQntjRMFZV9cLvmaHpeWwyHezTMJsZqtbkAs/Yx0ltoU75QSIC/ygvsie12Hx5hU8Ts8GKoIm9k94vfA7i0OUdV7pRgcn1AS0PNZFChz1tZqLDV7Puvr0Md5BDHpn3C1CLwiCMFT2+JoL9L7MF+lck8pBnt8mPEs7uGSm9V68xed0le1oGDkFu4sxNb5bPI2dpTtl8huTPlJyqdid0+5ptxYf3F4nfrPjhdtn3V7I92HX8+HoXj39IXI2gz2b7yIu7mv5U9aou+bTBn+5pl+qg7x4ACnCv+uJoQKsUYyGxJes/QnPdMLt34vdDXXUPLL/iDQG+iybHsRznzFCMUHMOtjgcl4vSBOzxiclhFf5llmqf2NiZp4n9yKVHClu6Cys2Q5jqBHqJXwo/MPJ19G9HZ+RTHlf9N2aYsyBRvgWBg+0B1Yas5dZjvDANA+Q1I/w152Upz8K7MaxCuHmDvdxNt9eAK6ikr50kfuY5Lzkix0lCsPR6yuFW1i1o4GO1w12oLZXfEQPUiH2hu2S61lzciuVtlox6eLsYd+52p4mcwx/uV8K6uxQqJKVXqi9tVxQza48wPzgvjAVUaKzqio2xLLeY+TCHad7+lv56/4CAo1+1My8F22b9z2E75TtNuE714mO4107RifAKEVN9877CqVmHYrNjoqfy56ewuGGUPCRvb972IaSLKpAmSVSjueA/vmXSW3hNmMGtR21yfyGPhWKFBmU6DjjeJojAwtTMkOuVANypguNu3RmBPIpVRPmDeU+veaXtq+A1alDpU6/z+76d6ab90sUxXCddOmORJTknT1TBIaboDBmVdTCOygkvSNlg0OlajXCTz0ucQJ4xs6oynHIup81gOiiD6jHE03AJYOTTBJsgRpx8atlTa7vw5GViLDI+W8e9e9TJtSpc5cYVC3GFJ5kSbYVwT3TFU7g/BRVuqK/LUIsn+anHApS8cafiS3EW4d/ucjDZKw1Fe7QabQqAnAKWDauRiy/0WS6TjadcfuLX44adClNsF8Rtw/mm4zZoldyQkSAqGVtfwQniLoYuiXcyL+inGCDzVGKui1ayqef1CvXCKEH42sm0pZN4xXGekHkmqYqsn8cMaBPrNszaWMnRyiQt50thLo2pA6L7FFft6LmoRYenQK7z6pK7m5PWePfvpAT/fykF6VtouqhYcR5bvFR+b+ZuoPkHhUjebyAb5euOkNHleeW1i+Kw5oiLgaqOi8E5sLaNcr3R5qADPaWT0oUAPJmP0opCRd0oEksI0XNgpiaDqiCkQlRNtpzwXHBAdiPD3duB6ym5f3QR8SK7EGfS25CTlwWGyVfptbu1TCpBAtS7mMhqPmqthWe7Nv307C8VSbpdRDvGcemmxfl1lnbWiqqQu75EqTsiYUrmTmDtZhMvqIjSqrjdDX6sIisegEF9SaqqNZyup5VIn9PLeAhp9uCdmARb7XqWq/bcj53pdzTpdmPJhau1irwn5XkhG/K1E58u4WmopPQnuuldjg7wEVZiTV7Tj7rH3zUB1D1LblbQdQrO778ePkXhzqqJzJ0eC+hZJK3rCi8FJMgkp/cnBeuI4kua34oNGi2lEAB3hH+8KL2MzvzBiq/oN1yapHY8zDv+l0F5BHrlXm206tiQfPjNsfcs15DcazVqMRqUqXMLT2BkW+XZoBLUF8JPKpQ8h7vN7ZRtf6MfTlgQaZVuxl3kar68WVxXD+7UXGZfB6HH6rhLkWA17NjkBBiiDhpAzl9kcPNjggbBPmK8vT+RWjFxdSMrQ7JI31PFerLyB7yEUYJMtRJ7iYcBkgecPEhED0cUwh/s+tSIqEH9rZ//62VJ9RPbf0Yq8HNnRIbW2kbaL+rNuW2aq85fsMN5zf7CgC9yeMuFk/muu1ehzB/jCIcMQngXqsB3PbcAjKzISFunBMy8lTNrTJZNXYNPJgyEcYI+37lquqty/2PXiWiGyU/zOePs59L+tQVmd4Dy5ARxZpFyas/i3CPKuctB8+9bt3Mg6QDzqGja948DtJIcZe2liba3ILxnWL80uF3Ng7QYY0WbXONRTd6SlXpbf0lHvtg+2x+8Kls+5HlYhGL8BpKrAv7+jMUZlB9NvKa5vTBVwmRe+1eLzVKnQqvoBAEbAm57TYbk4GmcAUs7YAqsVrLn/EZe0zq/WPJ/4Ujw3ImZzO2mKm86cnuL+jfzSVekI2sVftHJQaz9q1RpMYfvj/U/6wbEokdAtITatvkVHB+2aHKbbh2HZ3abOCwe5KulU+FVq1cgfbO7JmmM16rK/vE4jBtfRKTyuRBfNuEwlWorNMtTQH8CvfCDq3yuFApx2kLYBmnSzD0Fa8Q55mG+33OfyJziRGIk79MP19+UnaVEH+D1uRD6/okhKEgSOLtptRnBdCD5Tv1GTQG0CPPtkBLEn2SpveOHT88pyoMR2hR7YqINaAEcGk9VDgh44ovp/OrlcDbRxTAMyrNA2IC+lGJYyMmSHblIGQ6LidPyo9yAo8pCWT3aZSf5fwsTidGLWHwhtmMF/9RrMUvmETz6si0BLnZzKn4dDBNb6qg/Mp8IZ6p89OJuHkfS4c5FRt7zfb00PB9tlNLHy8V/HUy0SvC0TyyykzhD4W7eS3naM3SExUf2zAMxxJ+rXDfRGaR1lTR+OtYO0aqL3HtU8/BtTPDCRmFZaVHYbGP22YVSOhGk5QgXYFNZ/a1CkGYk3AVtd+tFa2llaXUSo4nuUpHb6wTW+Tgvgp5U3fM5PI7Z8JzmVIsNZeVXcQPwQmqCKIstCKCMlmFdKz5NTNRWU/+jEEznkIWaTLs5Y8ZXB2W2pd1jXOejJmVNxA3nXtJTeCYi2gZy1Eare1rOuS2INKhYd4K/ZOEufLLTLgG3IFXZea4FO/NHi/DP4RG6nKzGzeD2FN4dusL0otbXV4a4y0xeLINy1m6u4mPQuWxALHtDzL4VVHJBm1FqZfPgzjyJVriiRfk0G10meilFBpsHq6aohl00sAYmLz2MWV/5S9eyBdZTlRc93HkmsLbe+2djqW6J+i6jkU/a0hZVt56dmyGShSXjGkzW0rUA+50L+itR837wsGM+6co5q7ueBZL6LnG7giQVxBWu+3hPB4F4jRfe+pEFU7UAGlC3g/8bTHLudORxzKO+LcSvz27cz95YYWOxFpXMY7YGb5HtcFMWb1HJIADcG3h1UGWf9E5b2D6sW6cDAZw37lEkIFTrBqy6a7cBWxbi+V2nVdfopNCbRbiG1M8PGHAtvOB7ply8+KnOPJrsWZ73M2siBrWur9/ZdI5u2dWwbSJp0dzl9GJIbHesDBtg3GH51gYxMNbOCn3sfneupCEbUUU8H4oA/y6E1JjVO2W4s71JXllMYpHk8no47GoJp/IpR8ES7m670zzDhbA+vZEM0nZXk3MHNYjJgVbuhDX6TboosW1hmNpbDTA3FMVv8JJcK0fJI47DdWvKYgwfz/YGJ6AkG5rXQnUDwhHOkYkXKrn5tP49JPM86MVQm/MTBGfe7BB988JRwdGmzw5u+2jhvyUn2rfrmRbNbazpk4niMU79he3vEwTOjNWaCf1oYLDso6rQ26Gp0ejmx7dSEzPwYkpmLv2fyOK3U7INyvFb3Lq4u/xggXDrw3by7Sf4FJfZzGtalhdI/qS3qSrm8bK2UZO27FbCDX/UyH9Zhe55mi73vBdJjEnWlnK7q8W4fq+GGBsczrF8caxe76ZiGbkfabOI8K01K+O6ADmiY+bQ+7XBjOe9suR1Q808waugkzXZ6mavH3QJwc4uth1kj1MvKmMNSvmlagRN5psRTzB5dv2W1lrroMZHFAYUtWYlOE2LeobgCm+N5fi0ZLTaUhksFj+oGSdsrbE0grtbzNbSVtA4UluxkJRSFnuB+wInZyJYDUcEMPMh687srE1moVlHUelHvKrN0o28UHTk1YAxSHq4jNCMkd6YJEQakqWxWKkWDXSgPxySSPyLqHTWED5Y6CPj+WE3yXeuOCE6ROjGukyzo3Y49G2kJWdg87TtTBEnIQDKIkaVGcz0dsUP+nBCTAjDGG5tTMTH4Nvs//YRAyMVr7TdzKhg6IenpjRuK/Gwc2PdssaklkLGAWof+nwGziqOVJrqN3DmWxjWzsAIMbpi95i9T829eZ/UoYGtr4L3+qglmSJ41Wrhc25Y7WR8nj2r88AsfdrktPUqfMC+vxaeYFXMtWK9u8g1elL3ZeeYObcqxIEDPUwWIl3XwbLRSPU7j8VU8QZcEjZoX7BiQ5GvR97GYyi7x3ZdSPn2LRJ+p7Ia64PjcPBeznPn6Afu3wDAK0y4VmG2JsrCI3wzc6r7hOGR9PO3Ukpp30JFwYpVhtlB7W03Lq6GX21+XFL432RqswDD0H1gOJeuL/AeUOynZoTvhsThRh69bIPx+LIe7xT41oOodto2GTrCegGBEWmdqiaXN74sfhmVh/FBmCiO90bMgj9rNLaBnOF37bzEnnTbxYfkGOjfxB+Ssi1HdNSiUEP268y+08ocSnXLxBHZFwLVgMOesUym3PyAxZeUXJwjdU66uBeraqU3ZsyNX4jPMSB0k+VmBtp8wRYsyZ0SjXIy/OC26/fWdpRJjVevrQwnY5sABRoHrTV6/UWtfMaoUBe1H6o7PD1QlJGxs5EU1Z2N8/vWKWQ8xXCcKmRsU65B8tsplW4mcPzEpUDAsMzmCOFHalc6PQrafMtkZGSuJ6lnV5cpGOMdVw/KsrrGufb14O9mD8TlZvtT2pMKAKKxn7YOo7xZlgxggX+5Ja39+RoX8wya7OLEiCQI4Ruxy+qZ/ikGb17s0Hfco9Na81pVUah6ZptfFGEaiKGoMS5QqdZMAnGE3Wb3f3tD/tJTbobcIFiYNhPCTop6PXBgBoQgqUqmjC6XTE1DmnTcb+qfMIqWigW3MGMxeAZtZT1989xvQcp9iHQ40Da+rDfSHCNCZwXMjTmGAJVMCFlAZ1g/TFu5f/5CeJgNHkHWp2sx3YGIbcXuChHUyHNU/sTyqPuQrPmSdwWk8o3wD1XafgPYcV1miVIs4VVJ0tQ66kR02Zv+YdIsyAbxhXdeVOits5W0/4Y3SJNHYkDZBmN6dr9wA4dBvq3cYrbNjgiLcKB+lQ2m+APj+Evj0DXRaL340k3AxSMpsUez1s99ZnhDxw5Ofv9EKQ0Vio3G+RL26VK6MwvJqWGQ9Ssn0BT6Vf4e8J2hr0Y+EX5IudTXaCBanNW9T8pat0maF0RE+Jtw2SFa63yRLj7ZEG+XBBg+ZLeurxFW2H0HRAoNOVfIA07PVLo4sTqq3UslTJ4eaAymk3f3MgaGkyHoYWd9P1R25MyxRX51p6yU2PW9OZ+B0PHQUbPpVF2oegkwFbS+t1CtAQzddtdmka2h2cmmf0VKtzdpkFr85amRWI4RTqbWCZZpEDF7qBeuj4/xeysvRnFwfn86CToN+VBrJVyKhX1o5p7X2t5+CF9mRWO8Cc6GWAbrX1YXs1nnk5Z9OBk6+BsPbZZTgdoE3gyT5UJz44d/+FJtehJQLmZYQqgpDCmZjxd0iijV6QT8o+y0wfIkPv43IMTN0T2MMA7EQ5vJ79rrcay/8dXWvGhb2Dng1WNkqsrv+lDbS7R+nEXzZOmKbXdnltwjaWxo8Y9+t7sy/cT6Ov9gY5GfqODIBfxULEZ9KHJ1rJVKlEOiJovt4FDk8FQc8o3GMBXLqoVjMuYPOSJNp7XnWpIe4ibwOU4DQlnDfuHix8MIughmoI6WCw/0lCQ9wFkXYa6Rp+1C8HsRbje1ouCKnwsc30I/orpYsaKjxZpjOVAyGsv6Lnl38e0OWsFtgwn4ToJtf5GVKiCPB67TEBNGlJANAuZUM3Gqu9B1Ji5GoiJ8UfQcs9gtVC7bokZ8NfepbZ3mGBriXoxMoElzx9ZGmvz9Em0JW6kPfPnCSIw/Yc/rKObHJIzQ6ajc3fW/BJRDtAVC4yV9BqYtuty/Dnd+g0/kwO1r5OOgdYtaJ61WAF7Xk5WH0pWtI/ioXaC3cdDC9wxM+2MKwwgwbVHq+Fbm8Jzy3/5PCAn8oV8g9XJEPCxFIIfoMwX3vUk53VwPw+ufj8yhLj30Jnpc7POTpYBmG7WOnBBZ49jOB/U746qpoSeahCVOJ8faT5Ik2MiCDTjNzvKFS+F+5ywHEhm//60p12c1HFSZ0Dd8Ocd9G3/HLohFV1P5OEZNxcz+NHhei9XcNz0ab6vNvpBfQ531rHB+H1ULzmlbWt9tfIM3u3MaVVifO9g4+RyobVzxLUksJSgh65unNTEYEDStNz0bjOYZ/5zryZrUIL3Rf49Kn13F2m9wBi6s5vp8ovyIeb+U6by6Ph+uA81E5+HLfU9bfaY9F0IoKZFI6aAXedaYU8lwF3Tp8zf9RVeI2MDf8BY9+IvJTnEA/r6vq6qMzYsrpjSwimXX46jq+16JcxjM7CuAU9OopxW7THc7Ast89wjp1LEfEuyKeaqEam6gUn5+MqqCwlylvlCBiB3jq03DXNjofivogGGITq1zdvnnMpenZwxcuti903icNRjtoPnPvS8kOn/qsib/DLHWHBUa4iT6TrD6yC6QaBjDLJOH3a7hlgtp4dwLVh0lAepafQE7Y5ZBr6hD1G6EvFyznz5P7p3QynpVByWfr9MlV8h7qJ8lux6rw0o/6PCvHMEO7AyvhGZaYwvrioH2H/PPN+Dj+Oo7G/6HxOV7W13GW4kJwEZCIC2KUyxpDbg1Clt8R+iDrysLCD0iatGe+u1A5L/f1GaZYBNhCbGA6xP+r9W6HJdkGgxu/UmAfZqOki3QI0liUC5x83I+xxULRKTVg4Sob1Dg+e9MQQyfZ430OdoXE/Jnn7zy66/Zivntz7fkv+UjJJLXLdlEnJFbqUQjx63ce59RMsxEfJUTxGyKDuwD72hMrYGNbeZnQCEY+bzuWx7PJ+UeuWUffwlx60tcWQrTa/V1FzJrW0w+DqmKyqmM/i7lFGsoCJWGApcPu/Lk8u45Vu3rszBTv1/w5SwQ0dOpi8YUSHlbDvlbLQJSjYfke/fxog+ed+hf622+pP8AHtRWusxz79syC6y1pOuto1pCjqBoA8gGEcqgZBqStePVt4OCH8IwB+qDHTy0JtzAbooSdVYPPlSesDEGYH0NTNuib2cs9cpfl6T+bjKrByrHmD3PBTSzuSpCZgKSdVsWg850IRYT3XNpQRY8Zoe+HY5tpwgWAL+OeUekF3BZ2MUPYJebKWvWYnE60jZkyyfa9JC1+cK7O6YUHecjOLp7Ja86wKGoKaCjDar2r5n0UNwXdI6FchPJTIG6LmWYVY6mN4fcsiZkDcgWCQC/1JN9tqJ1XCo7oG4bulIbBQdtA93JdAKntF+w8JIAtr5WZU5Il5Fy2Di8xRfrywktsAMtUWjhFg9UzpWHle/N6R/W18CzCTlzuIsi/j8f+KJbzQJXttNCiUULYuaWKwrXDZAgx9rVXzZ/1nEE0jNTTVaXqp3UebZwkkBwPiHN4QFh3c7xx8+XKHGRf6Y4UA7/HZhy3BWc4v2qCkbtjt2oeT58OLZL01yZPIacNX65x1hDnBC3ELc3gLBFupmfcHtC5GH0sDKhTG7DXYjT2ecsY6bAoLdFbPpmMUrQysLXOf/wfeuq0NIKiwz1NCMAnhx+4nqRmE83wxlK1dgINxW5mI47sfJ5le/nBFcF2XRsjMemKMXdZvZIQT/w6zWqcSFFUZBOVMUO24pC87RK+CEmjRjNnFwmn89LNkWVn+kisAwovmA/aSP3+Syqzq4s3K9d5WqZVzeISVAb+/SYSOhyxYRa/u/jtWhLjKH7MCjttTpl/HQV/kwHaYM4aeX4tMb17bbAPfS0B5c7DZHr7H7X87vL09JuOk66fD6NLuDnSGzJqSkqwNaQJ16+yTgWllNv+yzQoJY3jDA5NOl6bEWp73R+5KUhojvier9DhMQJubPgbMRJ4IpGgRf+h7dLg8ftJQAcdtBIOtJLuqROZxWmOyHbUCkfD52/lFO1tRal3xjCzwVopUu5UN5FbGfFXsHa6KFbbXAHWhamCMyy6pj58fKkZyJckQLwLKxUgq9iE0UCdzDQJNY1Z8L25Q3Z89I8MYaPYfGmn+QcYZrIjyeSf8BvJOU+dMGlVTIwslD82B4UDBXcDVsN9vvaov82sgf8lF3zd4nIOFIaB68swqOraC0D1DkzXw9CLxXbWFequL/piL3dWAPubjq2zM49KBvGHAmGsYmKkhVbXz1kQxZGshyeahLydiKARFnTQCLf7j2w7iwN1InIFl9viwLGDGA0OUWpHJfFHsLnBngR03F9GTpYPUlgngcebaimmw6g6bsiKhjScuZ6RwU91MNnWirDrqadvJXhDMNPNk+jBs+61fMN/wuK4LRvU8EDd4inhSwm25mxlfCzczKfMgfkAK/4wX8ki6STQXfJxAVu1QcLnm811zmMrTyOzrt+NXTcX/4+MCPlfSLq8tZCj28LZwsaAB3hJiLKHpUP3F34D6UeRCzkhMgFXgytzFpdloiX14Lr76ZDRLrXYtN4QMEZfqmm41jmm6kzzFkyCF4gXAnwi4P2NL505apBGPIl9Ft6lfOYtL741ZGdc15vm29V9xm0B53KFREjQOgaxwJi/8m5VT08f9v/cL/fXcHqQG+CBEgdE/wjj0ig0vZUWwOpPQhIFAXzoZfpLZS6hZdFx8yFyXz0hg9WYLLYwyqDUYnB/oaeZgmsRbeTZi+OBaCMZT1T4HTYJSUmsPegZSD5e3vpeduLwiPqg+TJ4182cH8uUap2c+Dtz+o5V0XA644Nw0Vm+tuFH8XthSr9Aac3vd7NT2uvgc3459k5q35P0QkmGTY1BT/k2kxbQwBZ5muTZN3p2wNnBJh8a9jE0KfA099k4ajkexwo4SdVF/zQ02emL20ysoM1Hyv5ZcMFhUXaTt+OxNP8dvK8iTp7NeB4uwVgfkMwi6XcxDfbzaMtPOoK7gVsBlzsGHRLH+mjrALgI/XU7xuZfcNBKlP7YQ/ztzevpQaN1Kifn6ZQSoT66sPeNWTSMQFG2gvm+9CNJMglejkvAC4DmNfNajwg6IwIvqqRkmGSEDO5eu250dAawUvqyi0bUj4sbRu4bpNdmQY9cohfaTEB/2QmVzee4jR1jgg/AsDojIENMvxteAqQ70D455H5eGr02scMdCHLogijTIBmEMY6yyix/Tj9M8cW76EymBsDScSVNC6Vb/F/nG3mJNchB1l4tMM9Kflk3kcbRAjX6sB2levopLXd6Tzi6CTWzlzDdVBlRyFnQuHzhiqiKxJeOtT/xiFe6OzL8u/ANhkxsoeT+fLpj7wpiystb9miDTWqURZZDkzWJ+rx6Om8Pg7AVOEgQTDCpGcXPEvBpQnkk1Qdczu9N3Sxf18HAG2raFovTMPYkQo/+EYaAlPuY1Y5rhHJr3pcF46KMz6kotrC7/ESdlBbBYaYGN59vZD/bT3LTyqgCkG00Qst1ZAPAo8km9Gq6+P9cRNmIr34GAIU9nGn4Qe5RmqTZGJf+xoBf6P7O/25aez9NnRUe3A56pZben5FyOovBgcXlQJKF/EXm2oXHtwk1IHhiejHW9ZWQIUEi+DjH1OWbnS8tRvXdQjOr8ulaJRtFRAUDLlj79V2gu9KsTHBpK6FGEU494dCbPrCjfNndhPZehKDkb2KJ/Yq0RWMt4sVpyF0Z/BzSqpJbQ9tcxh7UTTXJWKoJQ/qVgNxHmGPSWZUZoXQjl6TMh1WPRtSE2JDk7sORtHBRxV9AXTJvSp9Wx1WFvQMfyJL9yNWrWaEwEglkTvZxebIYccUHT+V251oTjV33jxjETE2pKsWMExusL8TGsImpSBny29bFdrlrfATsBYJJhw5/SqsyjuYU63wHuXMqQwJE8jPtFVTSnfgbvOOfhY7YAv7tIQjheZADqD50chNqK/AVLO0cat5Bym9KDs59/VcID8334bvOSDgOBEvGKglwWmeHJrWLG/DrbIqV+H5Suj1r4ZkYCGaSc+B4aXVZFuyxtc/buvsBiNWK+dpAfA/hKS228xqsmxjaiWvhZVW+f1rmnj93Tqw0ZTU8YcYrY3wLI5SindaIiAKSdQyzlTniXrxcTQHc322KV2Ei524dHyBAczBw0llWlJWi2TIwUl4zbm5kbfDLoGUkvWq88b+HW/lrDXclQWzj3C5kOyXXwOUkMOaMih/sMSplAqrppjK+3HLrRxMT/mu/hRFVbFkOUD22KoH7JXjI3PgoAV507wQmqOWQgIENRPk3fic7nG+kaafYA77sWeqL0D+Jq1KTmcOLIPZv0Wj6lRJ8GDbYCBxEpjSNdNEhtQPoGUgB96Pkcip+WcgbtDWuW67MEa9K20PyhFpJvHI9+zndR6RgCbCjkytHFgw3/XCj4i3UaFSvabK44CCBpWCoB9fwQhGEEvno9yoQqWrnyEJcc10AHLXPWhR0LfF6C1KDE5WIsHpUsq0riYyclNdptIDXM7i93feCMHUlAxTlvzL23lp2yLO9dWpp4/J39XVKmOEnRw/kLn6IKtc7mdb7261CNMB7eCf4EE3txH6kZUKPLceIHlyiGxzfiWQaVTqu+ITDviq8TLFUSKu7mqgVQFhfb5/yB+cS8W+H7OUwXBzGoNGqXJSSLaS/+i3WUe2ODt0RxxewRh2MaobhJ2NEZRA96rFqStz0N/AAMfXvRWDk51sYtASyt7Fv1MD6l2u4dRRkHVVk2+3rz2ENT9HDzDSZOgbC6aIRA1IH+8qyuSNXaF68Kts0QAB78h/djIh0cbAZPO/KtWRzEWh5yZ7qTTnsjX9B/rfy16Vxd+Ql/aHUUHwABitk8pQWcRBLdx4sg5vQFBF/XCKoLeb2PpUj7xzEq/xiCMyXgQjk4CyhhAHKoYxPMucooapoh+10JOeK3OJv39/38aowqH5lQhl2ipx1YXsfLbsZ0vtuQZ1Va66RYepVsjXGO+T2OYemDGsnsQxwQNzrABk68KbBpuzh3jsHBsdlnYCRmpACgoTfn8v5gscGMfDTpvnnJTun9Jy2+9xhpFUZ25a6wTXB9r57DGTbxcyZcgx5Zxt2hl6QubRHbU9s6zYY83UqChTNhlhJNgr+JujfcijYFum5d53piJBLIBizj6uUZ7An3VXw7oiBCY2n0N91nCxH8bmOeMhtdeGh/Y5tjWRU4DHJxRZ0t3RRt+HMwViAxOi03oHlyXu23R993BlEIPMDP35pLr/fgcSWIGmDEwiuDNOLLx2GykU9yf5wOKnUpCQl/mOPcUlS7yPJAxydgQcagKTJHF6cNv6aIVkvXtt85ckbINCfY1EaMshPNIbgqTLRcsPyV5lIOs+fSlpSFKM6iSIQaGh3RD/ymdhiCpLwfcDAre6MV2lJpBDgkgQSdDNh73JNuRH8s9/WG777KkX+yZkEC8ZLnajI0KLNlocYsu5RMzoJaBXz8LAwvZxH50Wfuj5BCdWoGG5kxb0It79VKTpuvBp3QZyFjPiIvYhPed8dsGj7mwm0ElGzYIa5oXzAQr9Zo83CSUg5VyRa15jk5Js6/nJfRZ5aeAFqS0kVP4B6qtvdeeFl3XMNNq458EZ5d81sGRvgpfkvRcxymAUTRjM2BTHcnCRIfnRhIEqRAo89n2OPeflH8AFZooaQBkMMyweZVnGXBJjy9ky5kGSwS6gr3Ek3LSTD7X+4+2MIS2UUmwJAq1BAuH7aN9TipcK9ZJrniN8vZsc2nQAxzhUdaRCstlc/9Ter+jIOAsIU4tx/ZftS+MRO34ooUtcX/J3gePS2/cke+fv6td0WKQebfjAH2AKKIDnRUcSFqXfy8BLrmhsB23c0yGQFQvuI8imDQP/f7rLqFswonIfEgjT8ucKUUnGuIXAMdtxjxVcH3SgLnR2yIFRxFBgdvSGPnLOlRAP+aIUUDDHO3qaP3frvtYDbVxuc+ntgFsm70whfoll5Ew4WRpQaIqVOmIN+In+GMWRnC3VMnIJZQEkNBkbNcRCUlZDMnFmMKY+DsPCoaMsodUiRTOiR1/LgI9a/N/8ypCDswGCRDduqRRVZXG1gC1yV3siJ+B9oPDPDr4Ek/bQBp4Z1R8uA6vUdSQq29fA13xYuM++zMAKRXNCDrcO7IUiAkcC32m4PVvhgaVtySUe/LaxEuOmqBbMzeRNdNocvVjIMXmZkLtvdy8pHrvxNBXFqLowe5epRATm6a7oT1v64BIO0sMOCbWVwfFOPxiJG8ft+Y7OfLottotPyuM7X8eR4n4VVLntRiKcNrigbRCXj0zScF4KcJSZUG1RRomjCnHD5W+/+Z7gzkIJf49sCAatk5E4sNgN6OJiLZfQiaOIQ6Q9+G36+GrmF9nNiGvVrt1rus8v6NvbhLl0Bc93Dg8tOTrzZMvbTBuTW+cmRVlmiZnXT+dBFxeUVaP5n5eUSP9bWDnDOAd87Cv6IBjlglGoYzgezeim1HQuEndG/GhREKxXQOI4z+owjYJ22rgwDWYLpi5F6iHoQKYVf2DpvU7fSHEo9ynIRun0aTDclBKXHIVf+09AroN1AHBjZx2W+7krPnij70ZRiE5S5HWD9i6gKyPMHTrNLOb51NnysSpvP5xC6zWlPxuXfP3m7PAWMgI+H4ZHPAEiU4+2WA4F0sZQia6f3wNBCp4crj1vpHMksuxlvJuwQYHdaNLqjVmyfg7PKgf69den4va8KqIsEftfYLkEg9QmcuT4Wkmp3Fjv3D5jxP/KBeL1Nvev2E6hFg4Yt1iUCuJBySCLGHxuWqcisgmghJ+BDGS+RaTNsf1fJTEthMJ/i0Zyn9/jnzck8I35h+EB2aTRAg+IUSa9BC1S6ivisvbBbgMjoSKmR6lBGZREmNfs9vOUu9oE6baKfOGCbxQOsdPMQgQQMW2IExZ2H4P4oiKe6q8SqkfvsCuyxUJ2ICAvR0DTDIGxsqqDSFL0TDQ2vcfZ80YXB0fUofFJvIFqX6YI84ML5/MSK0JU0cW0plAMbz3dDi437Fn+jzl1Q+e8zVrVOv+VZtXAevN7ETVywZ0q798VO9DtppNuz57GN49ExTCkunJzUzlym9dSBRRaWvpOSgojiIzlTjPoXj1V7JOqMx7JS/XtIe8C8WxqScO8y0lJEq/W6/N4azHGaCfmxQ1pilitMDeEY96ZuNvCtnfee+/aBV7ZXH5nSap+rlHwwUgIBU3TrFNwfGxDHd1IfJDhdPDkoTNhR/4ywTto6WHeQG2HDx/3vAHV9y89YabEE+aFI1wZkOmo5mEYb7wA+eYCkan1J8z3zvebPXRAegdMRGJb3FIh97hP3Z9DsJ2L6hOs80DRty4gvKyIHxj7W3nbHnDgsoD1HU2bE8k2lLm8WOxy8YHKu47kY3Qfeso6ONy8X1kEPKTBFK7Ttf5vItcY5lDZekAQ+HAtz2wcQkHEFdbzDSPQthK11h/t5Ym2uPbxyvk+SsHW5aWj+YJCuEefLCiag4RgsXFFKd837RLJFVNawa5blGN5NcrOXtrUXgJUCnhZQ1YtqVEYCXYX457d9FVLign1Kzfj2MX5UIJarBVLYiDo1JR/sgz98MKls+If3JTYYTsRi9hwbYgcqsYFMN1i7kYzX1kmvn5DEppSbmGGjBwKQNzjglTBadoG0Yf9ik666aiPyBMXetffE1JiQkffiaAC5jAWM4zh0bWgmW+jEMl1wT0m4lf7y1/g+Q9Zp/mEMWty4FEuavfyPBXXqc4v/5Et8nTi0OiTq2uUklPOMVllw4s4A3Ma80Snoczk6VhtAMvDgWum7Tr9k5JpbKTOwWuBN1B1j7nCpc7hBtT1hCUoAy6dplcdBaT8eqgz3OfxooPiitVjVbnu09wfNBNfJKDUntSYOBM/DlTiilwrGPpl9x5hQZympB2tDQgMoK2sjyvhWog6DAzaL8uaOr/rUKHIZUx6tCkob6/RmrhjcE2k3vnKuQOC5dMOwaha6Smb4Yb+v1Cvkfo1SSRktSvbv0vrWtJ9tBOydC7lY+aQovtvXp05OZQsboJTuiKGKnH/T/kC6cWPmYHFT+K+ZfVDnoGE8Xk/yhqZ88dDf0jClyoRQ0DAOQlSewTqRmxdZGb4gKpvFdKz04MilofbjpLmAeJUMsqb9+B4mbOsrPH5kan8C+FsNU5FTFWMHJPgWVeaSPZrmlBHms0pnLlOw5AXaES45AD1+3TFkCpBijkkpC1jFQXIvoFg1PI/dqxlKlkqWbvtkTCQUydcp7nF7ESj6RfwrLc4pWCbU5VWuXw3efgjc/Z9f5xPRdMqebl91EOZFYT4LdCkXwNRmuWl9PC4CY/XzTLkYlqlgCgKOim4KiiflHTtxMCCFo3hPJ1Of27y8EIxfa9aKteXUMS6E4EEnUIKH0dViPNkGs3XsR0Est4Wdh3n8jzTXshU05VuKUhFymjx4jC8ANuW5Jm8sIw4/loThHuSGE9pw5ID/H9oLcuPQjbJgYe180GrBFEuDq5V9LkYmWccqrf3XFSSkyMDC0xYYNqkKzLdA+PZOmOLpNtdEHVjBhVMHzPz/9fFlf4MqsDzRAqKnETJrlmqbh/fLgEev0wM5mUkkg0GG0qxK6y/k9zi2Vo0qtcgaptBUpwmZ7reLS7DATyhXtww0H1BDsagihqsktMHm6URQonaD5xSWfp290h3+0PUz4gRvOV4jT9nQX6dKx10T2LqKiopzEIEVQ9EZYaLZfBkg13PEQuKM/275lE9XkZrmc7T40ZeEDaOZRZAL1rVLVNtN8FM36oxd1FfuPrRTcseBlZRexLy2jky8ufp/809XdbHZBgGcl2fgTr0D+LADc48LCAAZkP8M+8fWOvmGEYiMuTXKXE4NM+boUQub7s38IHX9FXInHgFHRteNJ9ob+wPP8Ed2m0b0/6Fu4xTYOrAWk9/Fp76gqnfhnHtgxf//tF6OoPfBkNBB1PuEn//5mCUovCw+ViFY8AAIkGuNRd1xb2Fp8czwakxNcBdDba+AkQxWMJlkENDDMjErO/Zick3cuddEQofvEhyMkJv3jMhDUmeGpb8wwDuftPgKwNsMg2FFxBZCG9e9d+ANEhqTIPN9M9pNp6WjzdT0sQx+1JhqNzbgAAAAAAAAAA',
  menu: 'data:image/webp;base64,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',
  profile: 'data:image/webp;base64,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',
  rewards: 'data:image/webp;base64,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',
  gift_cards: 'data:image/webp;base64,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',
};
const OCCASION_BARS = {
  ramadan: { icons: RAMADAN_NAV },
};

function FestiveMenu({ occasion, ...props }) {
  const occ = OCCASIONS[occasion] || OCCASIONS.eidfitr;
  const base = normalizeFooterItems(props.design?.footer_menu_items);
  const bar = OCCASION_BARS[occasion];
  let design;
  if (bar) {
    // Full ornate festive bar: swap every nav icon for the occasion's artwork
    // and switch the bottom bar to the 'festive' renderer. The vendor's item
    // order, labels and any custom items are preserved.
    const slotOf = (it) => (it.system === 'cart' ? 'cart'
      : ({ menu: 'menu', profile: 'profile', rewards: 'rewards', gift_cards: 'gift_cards' })[it.destination && it.destination.type]);
    const items = base.items.map((it) => {
      const url = bar.icons[slotOf(it)];
      return url ? { ...it, icon: { type: 'upload', url, opaque: true } } : it;
    });
    design = {
      ...(props.design || {}),
      primary_color: occ.primary,
      accent_color: occ.accent === '#FFFFFF' ? occ.primary2 : occ.accent,
      footer_menu_style: 'festive',
      // The bar follows the occasion's own theme so it always matches the
      // header/category colours (panel = theme primary, gold = theme accent).
      footer_bg_color: occ.primary,
      footer_active_color: occ.accent === '#FFFFFF' ? occ.primary2 : occ.accent,
      footer_show_labels: true,
      footer_menu_items: { version: 3, items },
    };
  } else {
    const cartUpload = festiveCartUpload(occasion);
    const items = cartUpload
      ? base.items.map((it) => (it.system === 'cart' ? { ...it, icon: cartUpload } : it))
      : base.items;
    design = {
      ...(props.design || {}),
      primary_color: occ.primary,
      accent_color: occ.accent === '#FFFFFF' ? occ.primary2 : occ.accent,
      footer_active_color: occ.primary,
      footer_menu_items: { version: 3, items },
    };
  }
  return <ClassicDesignShell {...props} design={design} renderBody={(ctx) => <FestiveBody {...ctx} occ={occ} />} />;
}

export function ClassicDesignRamadanMenu(props) { return <FestiveMenu {...props} occasion="ramadan" />; }
export function ClassicDesignEidFitrMenu(props) { return <FestiveMenu {...props} occasion="eidfitr" />; }
export function ClassicDesignEidAdhaMenu(props) { return <FestiveMenu {...props} occasion="eidadha" />; }
export function ClassicDesignIndependenceMenu(props) { return <FestiveMenu {...props} occasion="independence" />; }
export function ClassicDesignMiladMenu(props) { return <FestiveMenu {...props} occasion="milad" />; }
export function ClassicDesignShabeBaratMenu(props) { return <FestiveMenu {...props} occasion="shabebarat" />; }
export function ClassicDesignMuharramMenu(props) { return <FestiveMenu {...props} occasion="muharram" />; }