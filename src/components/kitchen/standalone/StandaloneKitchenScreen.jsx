import React, { useEffect, useState } from 'react';
import { MonitorSmartphone, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import KitchenAlertBanner from '@/components/kitchen/KitchenAlertBanner';
import StandaloneKitchenTicket from './StandaloneKitchenTicket';

// The two-metre layout needs tablet width — below this, say so instead of
// rendering an unusable shrunken wall display.
const TABLET_MIN_WIDTH = 768;

// Standalone Kitchen Display (?app=1): a wall-mounted tablet screen, read from
// two metres. High contrast (near-black room, white tickets), very large type,
// TWO columns instead of the dashboard's three, and one giant action per
// ticket. No header navigation, no route switching. The parent (KitchenDisplay)
// keeps the full-rate 15s background poll AND the realtime subscription — this
// screen is a pure render over that data, so a dropped WebSocket can never
// stall the kitchen silently.
export default function StandaloneKitchenScreen({
  user, openOrders, completedOrders, isLoading, isPending,
  isNewOrder, alertActive, newOrderIds, soundEnabled, toggleSound, acknowledge,
  onMarkReady,
}) {
  const [width, setWidth] = useState(() => window.innerWidth);
  const [tab, setTab] = useState('open');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    // Elapsed-age ticker so ticket times advance without waiting for a poll.
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.removeEventListener('resize', onResize);
      clearInterval(t);
    };
  }, []);

  if (width < TABLET_MIN_WIDTH) {
    return (
      <div className="fixed inset-0 bg-gray-950 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-gray-900 rounded-2xl border border-gray-800 p-8 text-center">
          <MonitorSmartphone className="w-12 h-12 text-gray-700 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-white">Kitchen Display needs a tablet</h1>
          <p className="text-sm text-gray-400 mt-2">
            This screen is built to be read from two metres — open it on a tablet or larger display (768px or wider).
          </p>
        </div>
      </div>
    );
  }

  const display = tab === 'open' ? openOrders : completedOrders;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-950 text-white">
      {/* Header — compact, no navigation. Open/Ready tabs and the new-order
          alarm are the only controls, and both are oversized for touch. */}
      <header className="shrink-0 border-b border-gray-800 bg-gray-900" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="h-16 px-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight leading-none">Kitchen Display</h1>
            <p className="text-sm text-gray-400 truncate">{user?.vendor_store_name || ''}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setTab('open')}
              className={cn(
                'h-12 px-6 rounded-xl text-lg font-bold transition',
                tab === 'open' ? 'bg-white text-gray-900' : 'bg-gray-800 text-gray-300 border border-gray-700 active:bg-gray-700'
              )}
            >
              {openOrders.length} Open
            </button>
            <button
              onClick={() => setTab('completed')}
              className={cn(
                'h-12 px-6 rounded-xl text-lg font-bold transition',
                tab === 'completed' ? 'bg-white text-gray-900' : 'bg-gray-800 text-gray-300 border border-gray-700 active:bg-gray-700'
              )}
            >
              {completedOrders.length} Ready
            </button>
          </div>
          <div className="shrink-0">
            <KitchenAlertBanner
              alertActive={alertActive}
              newCount={newOrderIds.size}
              soundEnabled={soundEnabled}
              onToggleSound={toggleSound}
              onAcknowledge={acknowledge}
            />
          </div>
        </div>
      </header>

      {/* Tickets — two columns of large cards. */}
      <main
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        {isLoading && display.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-10 h-10 animate-spin text-gray-600" />
          </div>
        ) : display.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <p className="text-2xl font-bold text-gray-500">
              {tab === 'open' ? 'No open tickets' : 'Nothing ready yet'}
            </p>
            <p className="text-lg text-gray-600 mt-2">
              New orders appear here the moment they arrive.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-5">
            {[0, 1].map((col) => (
              <div key={col} className="space-y-5">
                {display
                  .filter((_, i) => i % 2 === col)
                  .map((order) => (
                    <StandaloneKitchenTicket
                      key={`${order.id}-${order._roundKey ?? 'all'}`}
                      order={order}
                      now={now}
                      isNew={isNewOrder(order.id)}
                      tab={tab}
                      isPending={isPending}
                      onMarkReady={onMarkReady}
                    />
                  ))}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}