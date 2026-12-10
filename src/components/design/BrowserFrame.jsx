import React from 'react';
import { Lock } from 'lucide-react';

// Browser-chrome frame for the Design Studio desktop preview. The screen is a
// TRUE 1280×800 CSS-pixel viewport: the menu lays out at real desktop width
// (the content itself is never transformed) and the caller scales the ENTIRE
// frame (chrome bar + screen) to fit the preview pane.
//
// The address bar shows the vendor's real menu URL — custom domain when
// configured, otherwise their orderz.online slug URL. Never a placeholder.
export const BROWSER_SCREEN = { w: 1280, h: 800 };
export const BROWSER_CHROME_H = 44;
export const BROWSER_OUTER = { w: BROWSER_SCREEN.w, h: BROWSER_SCREEN.h + BROWSER_CHROME_H };

export default function BrowserFrame({ children, scale = 1, url }) {
  return (
    // Layout box reserves the scaled footprint so the pane flows around it.
    <div style={{ width: BROWSER_OUTER.w * scale, height: BROWSER_OUTER.h * scale }}>
      <div
        style={{
          width: BROWSER_OUTER.w,
          height: BROWSER_OUTER.h,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <div className="overflow-hidden rounded-xl bg-gray-100 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.4)] ring-1 ring-black/10">
          {/* Chrome bar: traffic lights + rounded address bar with padlock */}
          <div
            className="flex items-center gap-3 border-b border-gray-200 bg-gray-100 px-4"
            style={{ height: BROWSER_CHROME_H }}
          >
            <div className="flex shrink-0 items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
              <span className="h-3 w-3 rounded-full bg-[#28C840]" />
            </div>
            <div className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-3 shadow-sm ring-1 ring-gray-200">
              <Lock className="h-3 w-3 shrink-0 text-gray-500" />
              <span className="truncate text-xs text-gray-600">{url}</span>
            </div>
            <div className="w-14 shrink-0" />
          </div>
          {/* Screen: true 1280×800 viewport, scrolls with no visible scrollbar. */}
          <div
            className="of-preview-scope no-scrollbar relative overflow-y-auto bg-white"
            style={{ width: BROWSER_SCREEN.w, height: BROWSER_SCREEN.h }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}