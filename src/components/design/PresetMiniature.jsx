import React from 'react';
import { WebMenuThemeProvider, useWebMenuTheme } from '@/components/theme/WebMenuThemeProvider';
import { mapDesignToTheme } from '@/lib/themeBridge';

// A compact, fully token-driven miniature of a preset: hero + category row +
// one item card + a button. Every value comes from the preset's resolved theme
// (colour, type, shape, layout) via the --of-* custom properties the provider
// writes — so the card renders in the preset's ACTUAL tokens, never a static
// image. Used by the Design Studio preset gallery.

function CategoryRow() {
  const { theme: t } = useWebMenuTheme();
  const style = t.category_style;
  const muted = 'var(--of-color-text-muted)';
  const primary = 'var(--of-color-primary)';
  const card = 'var(--of-color-card)';
  const border = 'var(--of-color-card-border)';

  if (style === 'text_tabs') {
    return (
      <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              fontSize: 'var(--of-text-xs)', fontWeight: 600, padding: '2px 0',
              color: i === 0 ? primary : muted,
              borderBottom: i === 0 ? `2px solid ${primary}` : '2px solid transparent',
            }}
          >
            {['Burgers', 'Pizza', 'Drinks'][i]}
          </span>
        ))}
      </div>
    );
  }
  if (style === 'grid_cards') {
    return (
      <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ flex: 1, height: 22, background: card, border: `1px solid ${border}`, borderRadius: 4 }} />
        ))}
      </div>
    );
  }
  if (style === 'list_rows') {
    return (
      <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', background: card, border: `1px solid ${border}`, borderRadius: 'var(--of-radius-card)', overflow: 'hidden' }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 6px', borderTop: i ? `1px solid var(--of-color-card-border)` : 'none' }}>
            <div style={{ width: 16, height: 16, borderRadius: 3, background: i === 0 ? primary : muted, flexShrink: 0 }} />
            <span style={{ fontFamily: 'var(--of-font-display)', fontWeight: 700, fontSize: 'var(--of-text-xs)', color: i === 0 ? primary : 'var(--of-color-text)', flex: 1 }}>{['Burgers', 'Sides', 'Drinks'][i]}</span>
            <span style={{ color: muted, fontSize: 9 }}>›</span>
          </div>
        ))}
      </div>
    );
  }
  if (style === 'sidebar_list') {
    return (
      <div style={{ marginTop: 8, display: 'flex', gap: 4, alignItems: 'stretch' }}>
        <div style={{ width: 52, display: 'flex', flexDirection: 'column', gap: 2, justifyContent: 'center' }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                fontSize: 9, fontWeight: i === 0 ? 700 : 400,
                color: i === 0 ? primary : muted,
                borderBottom: i === 0 ? `2px solid ${primary}` : '2px solid transparent',
              }}
            >
              {['Burgers', 'Pizza', 'Drinks'][i]}
            </span>
          ))}
        </div>
        <div style={{ flex: 1, background: card, border: `1px solid ${border}`, borderRadius: 4 }} />
      </div>
    );
  }
  // circle_thumbs (default)
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ width: 26, height: 26, borderRadius: '50%', background: card, border: `1px solid ${border}` }} />
      ))}
    </div>
  );
}

function ItemCard() {
  const { theme: t } = useWebMenuTheme();
  const style = t.item_card_style;
  const cardBg = 'var(--of-color-card)';
  const border = `var(--of-border-width) solid var(--of-color-card-border)`;
  const radius = 'var(--of-radius-card)';
  const shadow = 'var(--of-shadow-card)';
  const pad = 'var(--of-card-padding)';
  const photoBg = 'linear-gradient(135deg, var(--of-color-accent), var(--of-color-primary))';
  const imgRadius = 'var(--of-radius-image)';
  const title = { fontSize: 'var(--of-text-sm)', fontWeight: 600, color: 'var(--of-color-text)' };
  const price = { fontSize: 'var(--of-text-xs)', fontWeight: 600, color: 'var(--of-color-primary)' };

  const cardStyle = { background: cardBg, border, borderRadius: radius, boxShadow: shadow, padding: pad, fontFamily: 'var(--of-font-body)' };

  if (style === 'image_top') {
    return (
      <div style={{ ...cardStyle, marginTop: 8 }}>
        <div style={{ height: 38, borderRadius: imgRadius, background: photoBg, marginBottom: 6 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={title}>Classic Burger</span>
          <span style={price}>$9.90</span>
        </div>
      </div>
    );
  }
  if (style === 'large_photo') {
    return (
      <div style={{ ...cardStyle, marginTop: 8, padding: 0, overflow: 'hidden' }}>
        <div style={{ height: 54, background: photoBg }} />
        <div style={{ padding: pad, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={title}>Signature Plate</span>
          <span style={price}>$14.50</span>
        </div>
      </div>
    );
  }
  if (style === 'text_compact') {
    return (
      <div style={{ ...cardStyle, marginTop: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={title}>House Salad</span>
          <span style={price}>$7.00</span>
        </div>
      </div>
    );
  }
  // image_right (default)
  return (
    <div style={{ ...cardStyle, marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={title}>Chicken Tikka</span>
        <span style={{ fontSize: 'var(--of-text-xs)', color: 'var(--of-color-text-muted)' }}>Spiced, grilled</span>
        <span style={price}>$11.20</span>
      </div>
      <div style={{ width: 46, height: 46, borderRadius: imgRadius, background: photoBg, flexShrink: 0 }} />
    </div>
  );
}

function RealButton({ config }) {
  // button_style / button_shape are design_config fields the theme bridge does
  // not expose as --of-* tokens, so read them straight off the source config.
  const shape = config?.button_shape;
  const radius = shape === 'pill' ? 999 : shape === 'square' ? 0 : 'var(--of-radius-button)';
  const outline = config?.button_style === 'outline';
  return (
    <div
      style={{
        display: 'inline-flex', alignItems: 'center', marginTop: 8,
        padding: '5px 12px', borderRadius: radius,
        background: outline ? 'transparent' : 'var(--of-color-primary)',
        color: outline ? 'var(--of-color-primary)' : 'var(--of-color-on-primary)',
        border: outline ? '1px solid var(--of-color-primary)' : 'none',
        fontSize: 'var(--of-text-xs)', fontWeight: 600, fontFamily: 'var(--of-font-body)',
      }}
    >
      Order Now
    </div>
  );
}

function MiniInner({ config }) {
  const { theme: t } = useWebMenuTheme();
  const hero = t.hero_style;
  const displayFont = 'var(--of-font-display)';
  const headlineWeight = 'var(--of-font-weight-display)';

  let heroEl;
  if (hero === 'solid_band') {
    heroEl = (
      <div style={{ height: 46, background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: displayFont, fontWeight: Number(headlineWeight) || 700, fontSize: 'var(--of-text-lg)', borderRadius: 'var(--of-radius-card)' }}>
        Today&rsquo;s Menu
      </div>
    );
  } else if (hero === 'gradient') {
    heroEl = (
      <div style={{ height: 46, background: 'linear-gradient(135deg, var(--of-color-primary), var(--of-color-accent))', color: 'var(--of-color-on-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: displayFont, fontWeight: Number(headlineWeight) || 700, fontSize: 'var(--of-text-lg)', borderRadius: 'var(--of-radius-card)' }}>
        Today&rsquo;s Menu
      </div>
    );
  } else if (hero === 'minimal') {
    heroEl = (
      <div style={{ height: 34, background: 'var(--of-color-bg)', borderBottom: '1px solid var(--of-color-card-border)', color: 'var(--of-color-text)', display: 'flex', alignItems: 'center', fontFamily: displayFont, fontWeight: Number(headlineWeight) || 700, fontSize: 'var(--of-text-base)' }}>
        Today&rsquo;s Menu
      </div>
    );
  } else {
    // photo (default) — a gradient "photo" with an overlay tint.
    heroEl = (
      <div style={{ height: 46, borderRadius: 'var(--of-radius-card)', background: 'linear-gradient(135deg, var(--of-color-accent), var(--of-color-primary))', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: displayFont, fontWeight: Number(headlineWeight) || 700, fontSize: 'var(--of-text-lg)' }}>
        Today&rsquo;s Menu
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--of-color-bg)', padding: 'var(--of-page-padding)', color: 'var(--of-color-text)', fontFamily: 'var(--of-font-body)' }}>
      {heroEl}
      <CategoryRow />
      <ItemCard />
      <RealButton config={config} />
    </div>
  );
}

export default function PresetMiniature({ config, className = '' }) {
  const theme = mapDesignToTheme(config || {});
  return (
    <WebMenuThemeProvider theme={theme} className={`of-preset-mini ${className}`.trim()}>
      <MiniInner config={config} />
    </WebMenuThemeProvider>
  );
}