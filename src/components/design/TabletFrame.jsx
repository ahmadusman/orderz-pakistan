import React from 'react';

// iPad Pro 13" device frame for the Design Studio tablet preview. The screen
// is a TRUE 1024×1366 CSS-pixel viewport: the menu lays out at real tablet
// width (the content itself is never transformed) and the caller scales the
// ENTIRE frame to fit the preview pane. Modern iPads have no notch and no home
// button — just a thin uniform bezel with an ~18px corner radius. The screen
// scrolls with no visible scrollbar (.no-scrollbar).
export const TABLET_SCREEN = { w: 1024, h: 1366 };
export const TABLET_BEZEL = 10;
export const TABLET_OUTER = { w: TABLET_SCREEN.w + TABLET_BEZEL * 2, h: TABLET_SCREEN.h + TABLET_BEZEL * 2 };

export default function TabletFrame({ children, scale = 1 }) {
  return (
    // Layout box reserves the scaled footprint so the pane flows around it.
    <div style={{ width: TABLET_OUTER.w * scale, height: TABLET_OUTER.h * scale }}>
      <div
        style={{
          width: TABLET_OUTER.w,
          height: TABLET_OUTER.h,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Space-gray shell: thin uniform bezel, 18px radius, soft shadow. */}
        <div
          className="relative rounded-[18px] bg-gradient-to-b from-neutral-700 via-neutral-800 to-neutral-900 p-[10px] ring-1 ring-white/10 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.55)]"
          style={{ width: TABLET_OUTER.w, height: TABLET_OUTER.h }}
        >
          <div
            className="of-preview-scope no-scrollbar relative overflow-y-auto rounded-[10px] bg-white"
            style={{ width: TABLET_SCREEN.w, height: TABLET_SCREEN.h }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}