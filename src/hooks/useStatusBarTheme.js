import { useEffect } from 'react';

// Keeps the browser's own top chrome in step with whatever the active menu
// design paints at the very top of the page.
//
// - theme-color: Android Chrome and iOS Safari tint the address bar with it, so
//   a dark header gets a dark bar instead of the default white one.
// - apple-mobile-web-app-status-bar-style: an installed iOS app only draws its
//   clock and battery in white over the page with black-translucent. A light
//   header keeps 'default' so the time stays legible.
//
// Both are restored on unmount, so leaving a design hands the chrome back to
// whatever the next screen sets.

const HEX = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i;

/** True when text/icons drawn over `color` should be white. */
export function isDarkColor(color) {
  const match = HEX.exec(String(color || '').trim());
  if (!match) return false;
  const [r, g, b] = match.slice(1).map((hex) => parseInt(hex, 16) / 255);
  // Perceived brightness (ITU-R BT.601) — close enough to choose the ink colour.
  return (0.299 * r + 0.587 * g + 0.114 * b) < 0.55;
}

function metaElement(name) {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
    return { el, created: true };
  }
  return { el, created: false };
}

export default function useStatusBarTheme(color, { statusBarStyle } = {}) {
  // A design that pads for the inset (so nothing hides behind the clock) asks
  // for light icons explicitly; otherwise the icon colour follows the surface.
  const style = statusBarStyle || (isDarkColor(color) ? 'black-translucent' : 'default');
  useEffect(() => {
    if (!color) return undefined;
    const targets = [
      { ...metaElement('theme-color'), value: color },
      { ...metaElement('apple-mobile-web-app-status-bar-style'), value: style },
    ];
    const previous = targets.map(({ el }) => el.getAttribute('content'));
    targets.forEach(({ el, value }) => el.setAttribute('content', value));

    // The vendor's PWA manifest tags also write these while the menu is on
    // screen, and they may re-run after the menu mounts. Put our own values back
    // so the dark header always keeps its dark chrome.
    const observer = new MutationObserver(() => {
      targets.forEach(({ el, value }) => {
        if (el.getAttribute('content') !== value) el.setAttribute('content', value);
      });
    });
    targets.forEach(({ el }) => observer.observe(el, { attributes: true, attributeFilter: ['content'] }));

    return () => {
      observer.disconnect();
      targets.forEach(({ el, created }, i) => {
        if (created) el.remove();
        else if (previous[i] == null) el.removeAttribute('content');
        else el.setAttribute('content', previous[i]);
      });
    };
  }, [color, style]);
}