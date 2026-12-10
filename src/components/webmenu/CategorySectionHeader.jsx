import React from 'react';

// Category section header. The default (plain) reproduces today's text heading
// exactly: an h2 + optional description + a 12px spacer when there's no
// description. banner_band renders a full-width filled band with the category
// name in large uppercase.
//
// Reads colours/radii/fonts from the active --of-* tokens (inside the
// provider). The plain branch keeps today's Tailwind classes so it is
// pixel-identical to the current menu.

export default function CategorySectionHeader({ variant, name, description }) {
  if (variant === 'banner_band') {
    return (
      <div style={{ margin: '0 0 12px' }}>
        <div
          style={{
            background: 'var(--of-color-primary)',
            color: 'var(--of-color-on-primary)',
            padding: '10px 16px',
            borderRadius: 'var(--of-radius-card)',
            fontFamily: 'var(--of-font-display)',
            fontWeight: 'var(--of-font-weight-display)',
            textTransform: 'uppercase',
            letterSpacing: 'var(--of-letter-spacing)',
            fontSize: 'var(--of-text-xl)',
          }}
        >
          {name}
        </div>
        {description && (
          <p style={{ color: 'var(--of-color-text-muted)', fontSize: 'var(--of-text-sm)', margin: '6px 0 0' }}>{description}</p>
        )}
      </div>
    );
  }

  // plain = today's rendering. Font family/weight/colour read the active --of-*
  // tokens so typography settings reach the heading and the colour follows the
  // theme instead of a hardcoded gray (which broke dark themes). Size is a
  // calc() off --of-text-base so the default stays today's 20px (16 × 1.25).
  return (
    <>
      <h2
        style={{
          fontFamily: 'var(--of-font-display)',
          fontWeight: 'var(--of-font-weight-display)',
          fontSize: 'calc(var(--of-text-base, 16px) * 1.25)',
          color: 'var(--of-color-text)',
        }}
      >{name}</h2>
      {description && <p className="text-sm mt-0.5 mb-3" style={{ color: 'var(--of-color-text-muted)' }}>{description}</p>}
      {!description && <div className="mt-3" />}
    </>
  );
}