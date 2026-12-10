import React from 'react';

// Seasonal banner rendered at the top of the customer menu when an in-season
// overlay is active. The overlay's accent/primary already flow into the
// --of-color-* tokens (and their readable on-* foregrounds) via buildTokens, so
// this stays fully tokenized — no hardcoded colours. Shows a flourish motif +
// the optional banner line.

const FLOURISH_EMOJI = {
  snowflakes: '❄️',
  confetti: '🎉',
  hearts: '❤️',
  leaves: '🍂',
  stars: '⭐',
};

export default function SeasonalBanner({ overlay }) {
  if (!overlay) return null;
  const c = overlay.config || {};
  const banner = typeof c.banner_line === 'string' ? c.banner_line.trim() : '';
  const flourish = c.flourish && c.flourish !== 'none' ? c.flourish : null;
  if (!banner && !flourish) return null;

  const useAccent = !!c.accent_color;
  const bg = useAccent ? 'var(--of-color-accent)' : (c.primary_color ? 'var(--of-color-primary)' : 'var(--of-color-accent)');
  const fg = useAccent ? 'var(--of-color-on-accent)' : (c.primary_color ? 'var(--of-color-on-primary)' : 'var(--of-color-on-accent)');
  const emoji = flourish ? FLOURISH_EMOJI[flourish] || '✨' : null;

  return (
    <div
      style={{ background: bg, color: fg }}
      className="px-4 py-2 text-center text-sm font-medium flex items-center justify-center gap-2"
    >
      {emoji && <span aria-hidden="true">{emoji}</span>}
      {banner && <span>{banner}</span>}
      {emoji && <span aria-hidden="true">{emoji}</span>}
    </div>
  );
}