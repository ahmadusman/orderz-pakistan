import React from 'react';
import ClassicDesignShell from './ClassicDesignShell';
import ClassicBanner from './shell/ClassicBanner';
import { EmptyMenu } from './shell/classicBodyParts';
import { AddButton, ItemPrice, ItemTags } from './classicDesignParts';

// Stories — a reel of circular category bubbles (gradient brand ring, the
// category's first dish inside) that jump to a section, then a vertical feed of
// large dish photos with the store avatar, text and a round add button.
export default function ClassicDesignStoriesMenu(props) {
  return <ClassicDesignShell {...props} renderBody={(ctx) => <StoriesBody {...ctx} />} />;
}

function StoryBubble({ section, onJump }) {
  const { cat, items } = section;
  const photo = cat.image_url || items[0]?.image_url;
  return (
    <button
      type="button"
      onClick={() => onJump(cat.id)}
      aria-label={`Jump to ${cat.name}`}
      style={{ background: 'none', border: 'none', padding: 0, width: 68, flexShrink: 0, textAlign: 'center', cursor: 'pointer' }}
    >
      <span
        style={{
          display: 'block', width: 66, height: 66, borderRadius: '50%', padding: 3, margin: '0 auto',
          background: 'linear-gradient(135deg, var(--brand) 0%, var(--brand-2) 100%)',
        }}
      >
        <span style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', backgroundColor: 'var(--c1-chip)', padding: 2, background: '#fff' }}>
          {photo ? (
            <img
              src={photo}
              alt=""
              style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <span style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🍽️</span>
          )}
        </span>
      </span>
      <span
        style={{
          display: 'block', marginTop: 6, fontSize: 10.5, fontWeight: 700, color: 'var(--c1-ink)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}
      >
        {cat.name}
      </span>
    </button>
  );
}

function StoreAvatar({ logoUrl, storeName }) {
  return (
    <span
      style={{
        width: 30, height: 30, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
        background: 'linear-gradient(135deg, var(--brand) 0%, var(--brand-2) 100%)',
        color: 'var(--on-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12.5, fontWeight: 800, border: '2px solid #fff',
      }}
    >
      {logoUrl ? (
        <img src={logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        (storeName || 'R').trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

function FeedItem({ item, currency, design, profile, storeName, disabled, onOpen, onAdd }) {
  return (
    <article style={{ paddingTop: 16 }}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen?.(item)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(item); } }}
        style={{
          position: 'relative', borderRadius: 16, overflow: 'hidden', height: 180,
          backgroundColor: 'var(--c1-chip)', cursor: 'pointer',
        }}
      >
        {item.image_url ? (
          <img src={item.image_url} alt={item.name || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 38 }}>🍽️</div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingTop: 9 }}>
        <StoreAvatar logoUrl={profile?.vendor_logo_url} storeName={storeName} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--c1-ink)', lineHeight: 1.3 }}>{item.name}</p>
          {design?.show_item_description !== false && item.description && (
            <p
              style={{
                fontSize: 11.5, color: 'var(--c1-soft)', marginTop: 2,
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
              }}
            >
              {item.description}
            </p>
          )}
          <div style={{ marginTop: 4 }}><ItemPrice item={item} currency={currency} size={12.5} /></div>
          <ItemTags item={item} design={design} />
        </div>
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', paddingTop: 2 }}>
          <AddButton size={30} disabled={disabled} onClick={() => onAdd?.(item)} label={`Add ${item.name || 'item'} to cart`} />
        </span>
      </div>
    </article>
  );
}

function StoriesBody({
  sections, currency, design, profile, storeName, menuBanners, disabled, onOpen, onAdd, hasFilters,
}) {
  if (!sections.length) return <EmptyMenu hasFilters={hasFilters} />;

  const jumpTo = (categoryId) => {
    const el = document.getElementById(`cst-cat-${categoryId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div style={{ paddingBottom: 12 }}>
      <div
        className="c1-noscroll"
        style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '14px 16px 4px' }}
      >
        {sections.map((section) => (
          <StoryBubble key={section.cat.id} section={section} onJump={jumpTo} />
        ))}
      </div>

      {sections.map(({ cat, items }, si) => (
        <React.Fragment key={cat.id}>
          <section id={`cst-cat-${cat.id}`} style={{ padding: '14px 16px 0', scrollMarginTop: 60 }}>
            <h2 style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--c1-ink)' }}>{cat.name}</h2>
            {cat.description && (
              <p style={{ fontSize: 11, color: 'var(--c1-soft)', marginTop: 2 }}>{cat.description}</p>
            )}
            {items.map((item) => (
              <FeedItem
                key={item.id}
                item={item}
                currency={currency}
                design={design}
                profile={profile}
                storeName={storeName}
                disabled={disabled}
                onOpen={onOpen}
                onAdd={onAdd}
              />
            ))}
          </section>
          {si % 2 === 1 && <ClassicBanner banners={menuBanners} index={Math.floor(si / 2)} />}
        </React.Fragment>
      ))}
    </div>
  );
}