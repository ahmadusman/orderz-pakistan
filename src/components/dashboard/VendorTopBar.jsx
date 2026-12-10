import React, { useRef, useState } from 'react';
import { ChevronDown, ExternalLink, Moon, MoreHorizontal } from 'lucide-react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import PauseOrderingControl from '@/components/dashboard/PauseOrderingControl';
import OutOfStockQuickAction, { OutOfStockList } from '@/components/dashboard/OutOfStockQuickAction';
import FirebaseNotificationManager from '@/components/notifications/FirebaseNotificationManager';
import AccountDropdown from '@/components/dashboard/AccountDropdown';

// Shared outline-button shape for the bar's action buttons: 36px tall, card
// surface, 1px border token, 9px radius, 13px/600 label, 15px icon.
const BAR_BTN = 'h-9 px-3 inline-flex items-center gap-2 rounded-vd-control border border-vd-border bg-vd-card text-[13px] font-semibold text-vd-body hover:border-vd-accent transition whitespace-nowrap shrink-0';
// Three-tier layout, measured from Geist font metrics (widest item is the
// PAUSED pill with a clock resume time, 307.4px — not the open state).
//   ≥1400px   all seven items, full text labels (needs a 1299px viewport)
//   1200–1399 View menu + Day End go icon-only (36px square, aria-label +
//              title tooltip); Mark item unavailable keeps its full label.
//              Needs 1157px, so 1200 keeps ~44px slack at the floor.
//   <1200px   the three actions collapse into the ⋯ overflow (needs 925px).
// A 1150 floor is not possible: at 1152 the mid tier misses by ~4px against
// the paused worst case, so the ⋯ tier starts at 1200 where slack is ≥40px.
const COLLAPSE = 'max-[1199px]:hidden';

function initialsOf(user) {
  const name = user?.full_name || user?.vendor_store_name || 'U';
  return (name.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('')) || 'U';
}

// Consolidated desktop top bar (≥821px): 68px tall, page background, 32px side
// padding, 10px gaps, never wraps. Left → right: store-status pill, mark-item-
// unavailable, spacer, order-alerts pill, View menu, Day End, avatar. Between
// 1200–1399px View menu and Day End are icon-only; below 1200px the three
// action buttons collapse into a ⋯ overflow menu placed just before the
// avatar — it reuses the same actions and handlers, never duplicates them.
// The ≤820px mobile header lives in VendorDashboard and is untouched.
export default function VendorTopBar({ user, menuUrl, onDayEnd, onRefresh, onLogout }) {
  const [stockOpen, setStockOpen] = useState(false);
  const overflowRef = useRef(null);

  return (
    <div className="hidden min-[821px]:flex sticky top-0 z-30 h-[68px] shrink-0 flex-nowrap items-center gap-2.5 whitespace-nowrap border-b border-vd-border bg-vd-page px-8">
      {/* 1. Store status pill (pause / resume) */}
      <PauseOrderingControl vendorId={user.id} />

      {/* 2. Mark item unavailable */}
      <div className={`${COLLAPSE} shrink-0`}>
        <OutOfStockQuickAction vendorId={user.id} />
      </div>

      {/* 3. Spacer — min-w-1 (not min-w-2) buys 4px at the mid tier's floor */}
      <div className="flex-grow min-w-1" />

      {/* 4. Order alerts pill */}
      <FirebaseNotificationManager vendorId={user.id} />

      {/* 5. View menu — icon-only (36px square) in the 1200–1399 tier */}
      <a
        href={menuUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="View menu"
        title="View menu"
        className={`${BAR_BTN} ${COLLAPSE} max-[1399px]:w-9 max-[1399px]:px-0`}
      >
        <ExternalLink className="w-[15px] h-[15px]" />
        <span className="max-[1399px]:hidden">View menu</span>
      </a>

      {/* 6. Day End — icon-only (36px square) in the 1200–1399 tier */}
      <button
        onClick={onDayEnd}
        aria-label="Day End"
        title="Day End"
        className={`${BAR_BTN} ${COLLAPSE} max-[1399px]:w-9 max-[1399px]:px-0`}
      >
        <Moon className="w-[15px] h-[15px]" />
        <span className="max-[1399px]:hidden">Day End</span>
      </button>

      {/* Overflow (below 1200px only) — the collapsed actions, same handlers */}
      <div className="hidden max-[1199px]:inline-flex shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button ref={overflowRef} className={BAR_BTN} aria-label="More actions">
              <MoreHorizontal className="w-[15px] h-[15px]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => setStockOpen(true)} className="text-sm">
              Mark item unavailable
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.open(menuUrl, '_blank')} className="text-sm">
              View menu
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDayEnd} className="text-sm">
              Day End
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* The availability popover opened from the overflow menu, anchored to
          the ⋯ button — same OutOfStockList component, no second copy of the
          toggle logic. */}
      <Popover open={stockOpen} onOpenChange={setStockOpen}>
        <PopoverAnchor virtualRef={overflowRef} />
        <PopoverContent className="w-72" align="end">
          <OutOfStockList vendorId={user.id} />
        </PopoverContent>
      </Popover>

      {/* 7. Avatar → shared account dropdown (same component as the sidebar) */}
      <AccountDropdown user={user} onRefresh={onRefresh} onLogout={onLogout} align="end">
        <button
          className="h-[34px] w-[34px] rounded-vd-control bg-vd-accent text-white flex items-center justify-center gap-0.5 shrink-0"
          aria-label="Account"
        >
          <span className="text-[14px] font-semibold leading-none">{initialsOf(user)}</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </AccountDropdown>
    </div>
  );
}