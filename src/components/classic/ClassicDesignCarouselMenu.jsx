import React, { useState } from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { AddButton, ItemPrice, ItemPhoto, ItemTags, displayPrice, formatMoney } from './classicDesignParts';
import ClassicCategoryChips, { categorySectionId, scrollToCategory } from './shell/ClassicCategoryChips';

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
