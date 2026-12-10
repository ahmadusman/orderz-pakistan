// ESC/POS command builder for thermal printers.
//
// Phase 1 produces raw ESC/POS bytes for text-mode printing plus structural
// commands (init, feed, cut, cash-drawer kick, real-time status query).
// Image mode (raster GS v 0) is supported as a command scaffold: rasterization
// of text/Urdu to a 1-bit bitmap is performed by the local bridge (Phase 2) or,
// for the browser fallback path, is not needed — the browser renders any
// script natively via the HTML receipt renderer.
//
// This module is pure and dependency-free so it runs in both the edge function
// runtime and the browser bundle.

export const ESC = 0x1b;
export const GS = 0x1d;
export const DLE = 0x10;

export function bytes(...arr: number[]): Uint8Array { return Uint8Array.from(arr); }
export function fromText(str: string): Uint8Array { return new TextEncoder().encode(str); }

export function init(): Uint8Array { return bytes(ESC, 0x40); }
export function feed(n = 1): Uint8Array { return bytes(ESC, 0x4a, n & 0xff); }
export function lineFeed(): Uint8Array { return bytes(0x0a); }
export function align(n: 0 | 1 | 2): Uint8Array { return bytes(ESC, 0x61, n); }
export function bold(on: boolean): Uint8Array { return bytes(ESC, 0x45, on ? 1 : 0); }
export function underline(on: boolean): Uint8Array { return bytes(ESC, 0x2d, on ? 1 : 0); }
// w,h in 0..7 → double width / double height bits
export function size(w: number, h: number): Uint8Array { return bytes(GS, 0x21, ((w & 7) << 4) | (h & 7)); }
export function cut(partial = false): Uint8Array { return bytes(GS, 0x56, partial ? 1 : 0); }
// Pulse drawer kick. pin 0 = pin 2 (default), pin 1 = pin 5. t1/t2 are the
// on/off pulse times; defaults 25/250 match the common ESC/POS drawer.
export function drawerKick(pin: 0 | 1 = 0, t1 = 25, t2 = 250): Uint8Array {
  return bytes(ESC, 0x70, pin ? 1 : 0, t1 & 0xff, t2 & 0xff);
}
// Standalone drawer-kick bytes (no print content) — init + kick.
export function drawerKickBytes(pin: 0 | 1 = 0, t1 = 25, t2 = 250): Uint8Array {
  return concat([init(), drawerKick(pin, t1, t2)]);
}
export function setCodepage(n: number): Uint8Array { return bytes(ESC, 0x74, n & 0xff); }
// Real-time status: DLE EOT n  (1=printer, 2=offline cause, 3=error, 4=paper)
export function realtimeStatus(n: number): Uint8Array { return bytes(DLE, 0x04, n); }

export function concat(chunks: Uint8Array[]): Uint8Array {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function toBase64(data: Uint8Array): string {
  let s = "";
  for (let i = 0; i < data.length; i++) s += String.fromCharCode(data[i]);
  return btoa(s);
}

// Returns true when a string contains characters outside the basic Latin /
// Latin-1 Supplement range — i.e. Arabic, Urdu, CJK, emoji, etc. Such text
// cannot be rendered by a printer's built-in code pages and must use image mode.
export function hasNonLatin(str: string | null | undefined): boolean {
  if (!str) return false;
  // Allow Latin-1 (0000-00FF) and common punctuation/dashes (2010-2027).
  for (const ch of str) {
    const code = ch.codePointAt(0)!;
    if (code > 0x00ff && !(code >= 0x2010 && code <= 0x2027)) return true;
  }
  return false;
}

// Encode a receipt line as text-mode bytes given alignment + emphasis.
export function textLine(str: string): Uint8Array { return fromText(str); }

// Encode a full ReceiptDoc to ESC/POS text-mode bytes. Non-Latin characters
// that a code page cannot render should instead use image mode (rasterized by
// the bridge); this text encoder still emits the bytes for the bridge to send.
import type { ReceiptDoc } from "./receiptLayout.ts";

export function encodeDoc(doc: ReceiptDoc, drawerOpts?: { pin?: 0 | 1; pulseOn?: number; pulseOff?: number }): Uint8Array {
  const chunks: Uint8Array[] = [init()];
  for (const ln of doc.lines) {
    if (ln.drawer) chunks.push(drawerKick(drawerOpts?.pin ?? 0, drawerOpts?.pulseOn ?? 25, drawerOpts?.pulseOff ?? 250));
    chunks.push(align(ln.align || 0));
    if (ln.bold) chunks.push(bold(true));
    if (ln.size === "tall" || ln.size === "xl") chunks.push(size(0, 1));
    if (ln.size === "wide" || ln.size === "xl") chunks.push(size(1, 0));
    chunks.push(fromText(ln.text || ""));
    chunks.push(lineFeed());
    if (ln.size) chunks.push(size(0, 0));
    if (ln.bold) chunks.push(bold(false));
    if (ln.feed) for (let i = 0; i < ln.feed; i++) chunks.push(lineFeed());
    if (ln.cut) { chunks.push(feed(3)); chunks.push(cut(false)); }
  }
  return concat(chunks);
}