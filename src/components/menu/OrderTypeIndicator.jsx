import React, { useState } from 'react';
import { ShoppingBag, Bike, Clock, ChevronDown } from 'lucide-react';
import { parseISO, isValid, format } from 'date-fns';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import OrderTypeTabs from '@/components/webmenu/variants/OrderTypeTabs';
import useSharedOrderType from '@/hooks/useSharedOrderType';

// Always-visible order-type indicator for the customer menu.
//
// A floating brand-blue pill pinned above the bottom navigation, so the current
// choice stays on screen while the customer scrolls and adds items. Tapping it
// opens the same Pickup / Delivery / Schedule selector in a bottom sheet.
//
// It reads and writes the shared order-type store (lib/orderTypeStore), so it
// always agrees with the menu selectors and the cart. Table-QR menus never
// render it: the parent only mounts it when there is no table id.
//
// The sheet renders in a portal, outside the themed menu wrapper, so the pill
// and the sheet carry the brand values inline instead of relying on --of-*.

const BRAND = '#1870B0';

const MODES = {
  pickup: { label: 'Pickup', Icon: ShoppingBag },
  delivery: { label: 'Delivery', Icon: Bike },
  schedule: { label: 'Scheduled', Icon: Clock },
};

// "Wed, Dec 3 · 7:30 PM" — the scheduled slot, when one has been chosen.
function formatSlot(iso) {
  if (!iso) return '';
  try {
    const date = parseISO(iso);
    return isValid(date) ? format(date, 'EEE, MMM d · h:mm a') : '';
  } catch {
    return '';
  }
}

// Spacer that closes out a menu list so the last item (and its price) always
// scrolls clear of the pinned pill. The layouts already reserve room for their
// own fixed bottom bar (96–112px); the pill sits above that bar, so this adds
// the difference plus a small gap. Rendered only where the pill is.
export function OrderTypeIndicatorSpacer() {
  return <div aria-hidden="true" style={{ height: 72, flexShrink: 0 }} />;
}

export default function OrderTypeIndicator({
  orderTypes = ['pickup', 'delivery'],
  scheduleEnabled = true,
  scheduledFor = null,
}) {
  const { value, slot: storedSlot, setType } = useSharedOrderType();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');

  // Only the modes this restaurant actually offers — the store refuses the rest
  // anyway, so the sheet never shows a choice that cannot be applied.
  const offered = (orderTypes.length ? orderTypes : ['pickup', 'delivery'])
    .filter((t) => t === 'pickup' || t === 'delivery');

  const { label, Icon } = MODES[value] || MODES.pickup;
  const slot = value === 'schedule' ? formatSlot(storedSlot || scheduledFor) : '';
  const display = value === 'schedule' ? (slot ? `Scheduled · ${slot}` : 'Scheduled · Set time') : label;

  return (
    <>
      <button
        type="button"
        onClick={() => { setNotice(''); setOpen(true); }}
        aria-label={`Order type: ${display}. Tap to change`}
        style={{
          position: 'fixed',
          right: 12,
          // Clears every bottom bar the layouts use — the footer nav (62px + 28
          // container) and Foodgo's 64px bar with its 36px cart FAB notch — with
          // a real gap, so the pill never sits on the cart button.
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 112px)',
          zIndex: 60,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          maxWidth: 'calc(100vw - 24px)',
          background: BRAND,
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.28)',
          borderRadius: 999,
          padding: '10px 14px',
          fontWeight: 700,
          fontSize: 14,
          lineHeight: 1.2,
          boxShadow: '0 6px 20px rgba(16,24,40,0.28)',
          cursor: 'pointer',
        }}
      >
        <Icon className="w-4 h-4 shrink-0" strokeWidth={2.4} />
        <span className="truncate">{display}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>How would you like your order?</SheetTitle>
          </SheetHeader>
          <div
            className="pt-4 pb-2"
            style={{
              '--of-color-primary': BRAND,
              '--of-color-on-primary': '#ffffff',
              '--of-color-card': '#ffffff',
              '--of-color-body': '#1f2733',
              '--of-color-border': '#e5e7eb',
              '--of-radius-pill': '999px',
              '--of-fs-body': '15px',
            }}
          >
            <OrderTypeTabs
              style="pills"
              orderTypes={offered}
              activeType={value}
              scheduleEnabled={scheduleEnabled}
              onSelect={(type) => {
                const applied = setType(type);
                if (!applied) {
                  setNotice(type === 'schedule'
                    ? 'No scheduled times are available right now. Your previous choice is kept.'
                    : 'That order type is not available.');
                  return;
                }
                setNotice('');
                setOpen(false);
              }}
            />
            {notice && (
              <p className="text-xs pt-3" style={{ color: '#B42318' }}>{notice}</p>
            )}
          </div>
          <p className="text-xs pb-4" style={{ color: '#6b7482' }}>
            Your choice applies to the whole menu and the cart.
          </p>
        </SheetContent>
      </Sheet>
    </>
  );
}