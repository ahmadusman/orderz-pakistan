// Client-side ESC/POS encoder — the browser twin of base44/shared/escpos.ts.
// Produces the same byte stream the server encodes for network printers, so a
// Bluetooth/USB printer receives identical output. Pure and dependency-free.
//
// Two paths:
//  - encodeDoc: text mode (printer's built-in code pages — Latin scripts).
//  - rasterDoc: image mode (canvas-rasterized GS v 0) — any script, incl.
//    Urdu/Arabic, matching the server's "image mode" contract. Rasterization
//    belongs to the local/browser bridge by design (see shared/escpos.ts).
const ESC = 0x1b;
const GS = 0x1d;

const b = (...arr) => Uint8Array.from(arr);
const fromText = (str) => new TextEncoder().encode(str);

const init = () => b(ESC, 0x40);
const feed = (n = 1) => b(ESC, 0x4a, n & 0xff);
const lineFeed = () => b(0x0a);
const alignCmd = (n) => b(ESC, 0x61, n);
const boldCmd = (on) => b(ESC, 0x45, on ? 1 : 0);
const sizeCmd = (w, h) => b(GS, 0x21, ((w & 7) << 4) | (h & 7));
const cutCmd = (partial = false) => b(GS, 0x56, partial ? 1 : 0);
const drawerKick = (pin = 0, t1 = 25, t2 = 250) =>
  b(ESC, 0x70, pin ? 1 : 0, t1 & 0xff, t2 & 0xff);

export function concat(chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// Standalone drawer-kick bytes (no print content) — init + kick.
export function drawerKickBytes(pin = 0, t1 = 25, t2 = 250) {
  return concat([init(), drawerKick(pin, t1, t2)]);
}

// True when a string contains characters a printer code page cannot render
// (Arabic, Urdu, CJK, emoji…) — mirrors shared/escpos.ts hasNonLatin.
export function hasNonLatin(str) {
  if (!str) return false;
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code > 0x00ff && !(code >= 0x2010 && code <= 0x2027)) return true;
  }
  return false;
}

// Text-mode encoder — mirrors shared/escpos.ts encodeDoc byte for byte.
export function encodeDoc(doc, drawerOpts) {
  const chunks = [init()];
  for (const ln of doc.lines || []) {
    if (ln.drawer) {
      chunks.push(drawerKick(drawerOpts?.pin ?? 0, drawerOpts?.pulseOn ?? 25, drawerOpts?.pulseOff ?? 250));
    }
    chunks.push(alignCmd(ln.align || 0));
    if (ln.bold) chunks.push(boldCmd(true));
    if (ln.size === 'tall' || ln.size === 'xl') chunks.push(sizeCmd(0, 1));
    if (ln.size === 'wide' || ln.size === 'xl') chunks.push(sizeCmd(1, 0));
    chunks.push(fromText(ln.text || ''));
    chunks.push(lineFeed());
    if (ln.size) chunks.push(sizeCmd(0, 0));
    if (ln.bold) chunks.push(boldCmd(false));
    if (ln.feed) for (let i = 0; i < ln.feed; i++) chunks.push(lineFeed());
    if (ln.cut) { chunks.push(feed(3)); chunks.push(cutCmd(false)); }
  }
  return concat(chunks);
}

// ── Image mode: canvas rasterizer (GS v 0) ──
const DOTS = { '80mm': 576, '58mm': 384 };

function surfaceFor(dots, height) {
  let canvas = surfaceFor._cache;
  if (!canvas) {
    canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    surfaceFor._cache = canvas;
  }
  if (!canvas) return null; // no DOM (tests/workers) — caller falls back
  if (canvas.width !== dots) { canvas.width = dots; canvas.height = 0; }
  if (canvas.height < height) canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return { canvas, ctx };
}

const RASTER_FONT = { normal: 22, wide: 26, tall: 44, xl: 44 };
const PLACEHOLDER_TEXT = {
  '[logo]': '',
  '[review-qr]': 'Leave us a review',
};

// Rasterize one receipt line to a GS v 0 block. Returns null when the line has
// no visible pixels (feed only). The canvas renders any script natively —
// this is the path that makes Urdu menus printable.
function rasterLine(line, dots) {
  let text = line.text || '';
  if (PLACEHOLDER_TEXT[text] !== undefined) text = PLACEHOLDER_TEXT[text];
  if (text.startsWith('[maps-qr:')) text = text.slice('[maps-qr:'.length, -1);
  const fontSize = RASTER_FONT[line.size || 'normal'] || 22;
  const height = Math.ceil(fontSize * 1.35);
  const surf = surfaceFor(dots, height);
  if (!surf) return null;
  const { canvas, ctx } = surf;
  ctx.clearRect(0, 0, dots, height);
  ctx.fillStyle = '#000';
  ctx.font = `${line.bold ? 'bold ' : ''}${fontSize}px "Courier New", monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  const al = line.rtl ? 2 : line.align || 0;
  const x = al === 1 ? dots / 2 : al === 2 ? dots - 2 : 2;
  ctx.direction = line.rtl ? 'rtl' : 'ltr';
  ctx.fillText(text, x, 0, dots - 4);

  const img = ctx.getImageData(0, 0, dots, height).data;
  const bytesPerRow = dots / 8;
  const data = new Uint8Array(bytesPerRow * height);
  let any = false;
  for (let y = 0; y < height; y++) {
    for (let x2 = 0; x2 < dots; x2++) {
      // alpha channel; threshold at 64 (any real ink)
      if (img[(y * dots + x2) * 4 + 3] > 64) {
        data[y * bytesPerRow + (x2 >> 3)] |= 0x80 >> (x2 & 7);
        any = true;
      }
    }
  }
  if (!any) return null;
  return concat([
    b(GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, height & 0xff, height >> 8),
    data,
  ]);
}

// Rasterize a full ReceiptDoc (image mode).
export function rasterDoc(doc, drawerOpts) {
  const dots = DOTS[doc.width] || DOTS['80mm'];
  const chunks = [init()];
  for (const ln of doc.lines || []) {
    if (ln.drawer) {
      chunks.push(drawerKick(drawerOpts?.pin ?? 0, drawerOpts?.pulseOn ?? 25, drawerOpts?.pulseOff ?? 250));
    }
    const block = rasterLine(ln, dots);
    if (block) chunks.push(block);
    else chunks.push(lineFeed());
    if (ln.feed) for (let i = 0; i < ln.feed; i++) chunks.push(lineFeed());
    if (ln.cut) { chunks.push(feed(3)); chunks.push(cutCmd(false)); }
  }
  return concat(chunks);
}

// Choose the path for a job: image mode when the printer is configured for it
// or the content contains non-Latin text (mirrors the server's needsImage rule).
export function encodeJob(doc, { imageMode = false, drawerOpts } = {}) {
  const text = (doc.lines || []).map((l) => l.text || '').join(' ');
  if (imageMode || hasNonLatin(text)) return rasterDoc(doc, drawerOpts);
  return encodeDoc(doc, drawerOpts);
}