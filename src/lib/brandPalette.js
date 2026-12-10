// ONE vendor colour drives the whole app: `primary_color` on design_config.
// Every layout (Classic, Foodgo, web) reads it, so nothing here introduces a
// second colour — this module is the single place that colour is validated and
// turned into its supporting brand tokens. The manual picker, the presets and
// the AI palette generator all call deriveBrandTokens(), so contrast is
// computed exactly once and the three can never disagree.
//
//   --brand     the vendor's primary colour
//   --brand-2   primary darkened 22% (gradient / pressed states)
//   --on-brand  #ffffff on a dark brand, #241a05 on a light one

export const BRAND_PRESETS = [
  { name: 'Ocean', hex: '#2e6be6' },
  { name: 'Chilli', hex: '#e23744' },
  { name: 'Tangerine', hex: '#f2681f' },
  { name: 'Saffron', hex: '#e2a200' },
  { name: 'Basil', hex: '#1f8a4c' },
  { name: 'Grape', hex: '#7c3aed' },
];

const rgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const lum = (h) => {
  const c = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const darken = (h, f) => '#' + rgb(h).map((v) => ('0' + Math.round(v * (1 - f)).toString(16)).slice(-2)).join('');

// Accepts #RRGGBB, #RGB, or the same without '#'; anything else is rejected
// (returns null) so an invalid colour can never reach the draft or a preview.
export function normalizeHex(value) {
  const raw = String(value ?? '').trim();
  const six = raw.match(/^#?([0-9a-fA-F]{6})$/);
  if (six) return `#${six[1].toLowerCase()}`;
  const three = raw.match(/^#?([0-9a-fA-F]{3})$/);
  if (three) {
    const h = three[1];
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase();
  }
  return null;
}

// The ONE derive step. Feed it a primary colour, get the three brand tokens.
// Returns null for an invalid colour — callers must fall back, never guess.
export function deriveBrandTokens(primaryColor) {
  const brand = normalizeHex(primaryColor);
  if (!brand) return null;
  return {
    brand,
    brand2: darken(brand, 0.22),
    onBrand: lum(brand) > 0.45 ? '#241a05' : '#ffffff',
  };
}

// Human label for a colour, used where a generator returned none (logo mode).
export function colorName(hex) {
  const h = normalizeHex(hex) || '#000000';
  const [r, g, b] = rgb(h).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 'Neutral';
  let hue;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const BANDS = [[15, 'Red'], [40, 'Orange'], [65, 'Amber'], [90, 'Lime'], [150, 'Green'],
    [190, 'Teal'], [230, 'Blue'], [265, 'Indigo'], [300, 'Violet'], [335, 'Pink'], [360, 'Red']];
  return (BANDS.find(([limit]) => hue < limit) || BANDS[BANDS.length - 1])[1];
}

// Dominant colours of a logo, read in the browser: downscale to 32px, bucket
// the pixels, drop neutrals and near-white/black, keep the most saturated
// buckets. No model call — the vendor's own artwork is the source.
export async function colorsFromImage(url, limit = 6) {
  if (!url) return [];
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('image unavailable'));
    el.src = url;
  });
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, size, size);
  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch {
    // A logo served from a host without CORS cannot be read back.
    throw new Error('image not readable');
  }

  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max - min < 25) continue;          // grey / neutral
    if (min > 235) continue;               // white
    if (max < 30) continue;                // black
    const key = `${r >> 4}|${g >> 4}|${b >> 4}`;
    const entry = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    entry.n += 1;
    entry.r += r;
    entry.g += g;
    entry.b += b;
    buckets.set(key, entry);
  }

  const toHex = (v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2);
  const candidates = [...buckets.values()]
    .map((e) => {
      const r = e.r / e.n;
      const g = e.g / e.n;
      const b = e.b / e.n;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const saturation = max === 0 ? 0 : (max - min) / max;
      return { hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`, score: saturation * Math.sqrt(e.n), saturation };
    })
    .sort((a, b) => b.score - a.score);

  const picked = [];
  candidates.forEach((c) => {
    if (picked.length >= limit) return;
    const [r, g, b] = rgb(c.hex);
    const clash = picked.some((p) => {
      const [pr, pg, pb] = rgb(p.hex);
      return Math.abs(pr - r) + Math.abs(pg - g) + Math.abs(pb - b) < 60;
    });
    if (!clash) picked.push({ name: colorName(c.hex), hex: c.hex });
  });
  return picked;
}