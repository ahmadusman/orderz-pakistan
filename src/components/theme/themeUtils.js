// Pure helpers for the OrderFlow theme system. No React, no DOM writes except
// the Google Font <link> injection (deduped per page).

// Appended to every Google Font so there is always a usable face while the
// web font loads (and if it ever fails to load).
const SYSTEM_FONTS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// The only font weights the theme ever renders (body, medium UI, heading).
// Google Fonts is asked for exactly these — never the whole family.
export const DECLARED_WEIGHTS = [400, 500, 700];

// Major-third scale; the type ramp is base_size * ratio^n.
export const TYPE_SCALE_RATIO = 1.25;

// density token → space-unit multiplier. Every padding/gap multiplies this.
export const DENSITY_UNIT = { compact: 0.85, normal: 1.0, roomy: 1.2 };

const injectedFonts = new Set();

// Skip generic / system family names — they need no network request.
function isWebFont(family) {
  if (!family || family.includes(',')) return false;
  return !/^(system|arial|helvetica|sans-serif|serif|monospace|times|courier|georgia|verdana|tahoma)$/i.test(
    family.trim(),
  );
}

// Injects a Google Fonts <link> once per family per page. Declared weights only.
export function injectGoogleFont(family) {
  if (!isWebFont(family)) return;
  if (injectedFonts.has(family)) return;
  injectedFonts.add(family);
  const familyParam = encodeURIComponent(family.trim()).replace(/%20/g, '+');
  const weights = DECLARED_WEIGHTS.join(';');
  const href = `https://fonts.googleapis.com/css2?family=${familyParam}:wght@${weights}&display=swap`;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.ofFont = family;
  document.head.appendChild(link);
}

// Returns "<family>, <system stack>". Pass-through for existing stacks.
export function fontStack(family) {
  if (!family) return SYSTEM_FONTS;
  if (family.includes(',')) return family;
  return `'${family.trim()}', ${SYSTEM_FONTS}`;
}

// WCAG 2.x relative luminance → readable black or white for a given background.
// Accepts #hex, #rgb(short), rgb()/rgba(), or null.
export function readableOn(bg) {
  if (!bg) return '#000000';
  let r, g, b;
  const rgbMatch = String(bg).match(/rgba?\(([^)]+)\)/);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(',').map((p) => parseFloat(p.trim()));
    [r, g, b] = parts;
    if ([r, g, b].some((v) => Number.isNaN(v))) return '#000000';
    r /= 255;
    g /= 255;
    b /= 255;
  } else {
    let hex = String(bg).replace('#', '').trim();
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length < 6 || /[^0-9a-fA-F]/.test(hex)) return '#000000';
    r = parseInt(hex.slice(0, 2), 16) / 255;
    g = parseInt(hex.slice(2, 4), 16) / 255;
    b = parseInt(hex.slice(4, 6), 16) / 255;
  }
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.179 ? '#000000' : '#ffffff';
}