import React from 'react';

// iPhone 17 Pro Max device chrome for the Design Studio mobile preview.
// The screen is a TRUE 440×956 CSS-pixel viewport: the menu lays out at real
// device width (the content itself is never transformed), and the caller
// scales the ENTIRE frame to fit the preview pane so layout breakpoints
// behave exactly as on the real handset.
//
// Geometry (CSS px):
//   screen  440 × 956, radius 43
//   bezel   12 (screen inset) → outer shell 464 × 980, radius 55
//   island  125 × 36, centred, 11px below the screen's top edge
//   home    140 × 5, centred, ~9px above the bottom edge
//
// The Dynamic Island occupies the top 47px of the screen (11px inset + 36px
// pill); the scrollable area starts BELOW it, so the menu's own header can
// never sit underneath the pill. The scrollable screen shows no scrollbar
// (.no-scrollbar) but scrolls normally via touch/trackpad.
export const PHONE_SCREEN = { w: 440, h: 956 };
export const PHONE_BEZEL = 12;
export const PHONE_OUTER = { w: 440 + PHONE_BEZEL * 2, h: 956 + PHONE_BEZEL * 2 };

// Bottom edge of the Dynamic Island inside the screen (11 + 36).
export const PHONE_SAFE_TOP = 47;

export default function PhoneFrame({ children, scale = 1 }) {
  return (
    // Layout box reserves the scaled footprint so the pane flows around it.
    <div style={{ width: PHONE_OUTER.w * scale, height: PHONE_OUTER.h * scale }}>
      {/* The whole device (bezel + true-size screen) is scaled as one unit. */}
      <div
        style={{
          width: PHONE_OUTER.w,
          height: PHONE_OUTER.h,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Outer titanium shell: dark bezel, radius 55, subtle outer shadow. */}
        <div
          className="relative rounded-[55px] p-3 bg-gradient-to-b from-neutral-700 via-neutral-900 to-black ring-1 ring-white/10 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)]"
          style={{ width: PHONE_OUTER.w, height: PHONE_OUTER.h }}
        >
          {/* decorative side buttons (action/volume left, power right) */}
          <div className="absolute -left-[3px] top-[128px] h-7 w-[3px] rounded-l bg-neutral-600" />
          <div className="absolute -left-[3px] top-[176px] h-12 w-[3px] rounded-l bg-neutral-600" />
          <div className="absolute -left-[3px] top-[248px] h-12 w-[3px] rounded-l bg-neutral-600" />
          <div className="absolute -right-[3px] top-[200px] h-20 w-[3px] rounded-r bg-neutral-600" />

          {/* Screen: true 440×956 viewport, inset 12 by the bezel padding. */}
          <div
            className="relative overflow-hidden rounded-[43px] bg-white"
            style={{ width: PHONE_SCREEN.w, height: PHONE_SCREEN.h }}
          >
            {/* Dynamic Island — rounded black pill centred at the top. */}
            <div className="pointer-events-none absolute left-1/2 top-[11px] z-20 h-9 w-[125px] -translate-x-1/2 rounded-full bg-black" />

            {/* Scrollable screen area — starts BELOW the island so menu header
                content can never sit under the pill. No visible scrollbar. */}
            <div
              className="of-preview-scope no-scrollbar absolute inset-x-0 bottom-0 overflow-y-auto"
              style={{ top: PHONE_SAFE_TOP }}
            >
              {children}
            </div>

            {/* Home indicator bar — light, centred, 140×5. */}
            <div className="pointer-events-none absolute bottom-[9px] left-1/2 z-20 h-[5px] w-[140px] -translate-x-1/2 rounded-full bg-white/90 shadow-[0_1px_3px_rgba(0,0,0,0.4)]" />
          </div>
        </div>
      </div>
    </div>
  );
}