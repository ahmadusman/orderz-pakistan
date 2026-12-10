import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

// The six tax call sites that pass a 0 discount — each is an assertion that
// its surface cannot carry a coupon. This file enforces the coupling:
//
//   managePOSTerminal  2036 (table-check create)   TABLE-CHECK DISCOUNT marker
//   managePOSTerminal  1295 (QR round append)      TABLE-CHECK DISCOUNT marker
//   managePOSTerminal  2226 (waiter round append)  TABLE-CHECK DISCOUNT marker
//   managePOSTerminal  2357 (line void)            VOID MIRROR marker
//   KioskView.jsx      265  (kiosk cart)           KIOSK DISCOUNT marker
//   WebMenu.jsx        346  (web cart)             WEB DISCOUNT marker
//
// If a surface GAINS a discount, this test fails — the developer must rewire
// the tax call to the real discount variable (and for the void, to the
// prorated charge actually levied), then update these markers.

const read = (p) => readFileSync(new URL(`../${p.replace(/^\.\.\//, '')}`, import.meta.url), 'utf8');

// Every `taxAmountFor(<base>, 0, ...)` line must be immediately preceded by
// its reason marker. Bare 0 with no marker = the assertion was removed.
function assertMarked(source, path) {
  const lines = source.split('\n');
  const marked = [];
  const MARKER = /TABLE-CHECK DISCOUNT|VOID MIRROR|KIOSK DISCOUNT|WEB DISCOUNT/;
  lines.forEach((line, i) => {
    if (/taxAmountFor\(/.test(line) && /,\s*0,/.test(line)) {
      // The reason marker must sit within the 5 lines above the call (the
      // table-check sites put it above the subtotal reduce that feeds it).
      const lookback = lines.slice(Math.max(0, i - 5), i).join('\n');
      expect(lookback, `${path}:${i + 1} taxes an undiscounted base without its reason marker:\n  ${line.trim()}`)
        .toMatch(MARKER);
      marked.push(i + 1);
    }
  });
  return marked;
}

describe('undiscounted tax sites stay deliberate (marker + guard coupling)', () => {
  const entry = read('base44/functions/managePOSTerminal/entry.ts');

  it('all four table-check tax sites carry their reason marker', () => {
    expect(assertMarked(entry, 'managePOSTerminal/entry.ts').length).toBe(4);
  });

  it('the server still REFUSES a discount on a table-check round — the guard that makes the 0 correct', () => {
    expect(entry).toContain('A discount cannot be applied to a round added to a table check');
  });

  it('kiosk: tax site marked, and the kiosk surface still has no cart-level coupon', () => {
    const src = read('src/pages/KioskView.jsx');
    expect(assertMarked(src, 'KioskView.jsx').length).toBe(1);
    expect(src, 'KioskView gained a coupon — wire it into the tax base at the marked call, then update this test')
      .not.toMatch(/coupon_code|CouponDialog/i);
  });

  it('web: tax site marked, and the web surface still has no cart-level coupon (gift card is applied after tax, as a payment)', () => {
    const src = read('src/pages/WebMenu.jsx');
    expect(assertMarked(src, 'WebMenu.jsx').length).toBe(1);
    expect(src, 'WebMenu gained a coupon — wire it into the tax base at the marked call, then update this test')
      .not.toMatch(/coupon_code|CouponDialog/i);
    const dialog = read('src/components/webmenu/WebMenuCheckoutDialog.jsx');
    expect(dialog, 'WebMenuCheckoutDialog gained a coupon — wire it into WebMenu tax base')
      .not.toMatch(/coupon_code/);
  });
});