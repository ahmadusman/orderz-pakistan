import React, { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, Map as MapIcon, Loader2, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  hasFloorPlan, activeOrderByTable, reservationForTable,
} from '@/components/tables/floorPlanConfig';
import FloorPlanView from '@/components/tables/FloorPlanView';
import FloorPlanTableDialog from '@/components/tables/FloorPlanTableDialog';
import StandaloneTableCard from './StandaloneTableCard';

// Below this width the floor plan is too cramped to read — the grid takes over.
const FLOOR_MIN_WIDTH = 768;

// Standalone Table Management (?app=1): the whole viewport is the floor.
// Tablet-first: the floor plan fills the screen; phones (or vendors with no
// plan yet) get the status-card grid. No header navigation, no route
// switching — tapping a table opens the action dialog in place. The parent
// (DiningTableManager) supplies the full-rate polled tables/orders/reservations.
export default function StandaloneTablesScreen({
  user, tables, orders, reservations, currency, isLoading,
}) {
  const [width, setWidth] = useState(() => window.innerWidth);
  // null = auto: floor plan on wide screens when the vendor has laid one out.
  const [forceMode, setForceMode] = useState(null);
  const [dialogTable, setDialogTable] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    // Elapsed-time ticker so seated durations advance without a refetch.
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.removeEventListener('resize', onResize);
      clearInterval(t);
    };
  }, []);

  const planReady = hasFloorPlan(tables);
  const mode = forceMode || (width >= FLOOR_MIN_WIDTH && planReady ? 'floor' : 'grid');

  const positioned = useMemo(
    () => tables.filter((t) => Number.isFinite(t.x) && Number.isFinite(t.y)),
    [tables]
  );
  const orderByTable = useMemo(() => activeOrderByTable(orders), [orders]);
  const reservationByTable = useMemo(() => {
    const map = {};
    for (const t of tables) {
      const r = reservationForTable(t, reservations, now);
      if (r) map[t.id] = r;
    }
    return map;
  }, [tables, reservations, now]);

  const counts = useMemo(() => ({
    free: tables.filter((t) => t.status === 'available').length,
    seated: tables.filter((t) => t.status === 'occupied').length,
    bill: tables.filter((t) => t.status === 'needs_bill').length,
    booked: Object.keys(reservationByTable).length,
  }), [tables, reservationByTable]);

  const COUNT_CHIPS = [
    { label: 'Free', value: counts.free, cls: 'text-emerald-600' },
    { label: 'Seated', value: counts.seated, cls: 'text-blue-600' },
    { label: 'Needs bill', value: counts.bill, cls: 'text-amber-600' },
    { label: 'Booked', value: counts.booked, cls: 'text-sky-600' },
  ];

  const showToggle = planReady && width >= FLOOR_MIN_WIDTH;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-50">
      {/* Header — compact, no navigation. Store name tells staff whose shop it is. */}
      <header className="bg-white border-b border-gray-200 shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="h-14 flex items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-600 flex items-center justify-center shrink-0">
              <MapIcon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-gray-900 leading-tight">Tables</h1>
              <p className="text-xs text-gray-500 truncate">{user?.vendor_store_name || ''}</p>
            </div>
          </div>
          {showToggle && (
            <div className="flex gap-1 bg-gray-100 rounded-xl p-1 shrink-0">
              <button
                onClick={() => setForceMode('grid')}
                aria-label="Grid view"
                className={cn(
                  'h-11 w-11 rounded-lg flex items-center justify-center',
                  mode === 'grid' ? 'bg-white shadow text-amber-600' : 'text-gray-500 active:bg-gray-200'
                )}
              >
                <LayoutGrid className="w-5 h-5" />
              </button>
              <button
                onClick={() => setForceMode('floor')}
                aria-label="Floor plan view"
                className={cn(
                  'h-11 w-11 rounded-lg flex items-center justify-center',
                  mode === 'floor' ? 'bg-white shadow text-amber-600' : 'text-gray-500 active:bg-gray-200'
                )}
              >
                <MapIcon className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Status chips — every count always visible. */}
      <div className="grid grid-cols-4 gap-1.5 px-3 py-2 shrink-0">
        {COUNT_CHIPS.map((c) => (
          <div key={c.label} className="h-12 rounded-xl bg-white border border-gray-200 flex flex-col items-center justify-center">
            <span className={cn('text-lg font-extrabold leading-none', c.cls)}>{c.value}</span>
            <span className="text-[11px] text-gray-500 font-medium">{c.label}</span>
          </div>
        ))}
      </div>

      <main
        className="flex-1 min-h-0 flex flex-col px-3"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {isLoading && tables.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
          </div>
        ) : tables.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
            <Users className="w-14 h-14 text-gray-200 mb-3" />
            <p className="text-base font-semibold text-gray-500">No tables yet</p>
            <p className="text-sm text-gray-400 mt-1">
              Add tables from the OrderFlow dashboard, then open this app to work the floor.
            </p>
          </div>
        ) : mode === 'floor' ? (
          <FloorPlanView
            user={user}
            tables={positioned}
            orders={orders}
            reservations={reservations}
            currency={currency}
            standalone
            fillHeight
          />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 pb-1">
              {tables.map((t) => (
                <StandaloneTableCard
                  key={t.id}
                  table={t}
                  order={orderByTable[t.id]}
                  reservation={reservationByTable[t.id]}
                  currency={currency}
                  onOpen={setDialogTable}
                />
              ))}
            </div>
          </div>
        )}
      </main>

      {dialogTable && (
        <FloorPlanTableDialog
          table={dialogTable}
          order={orderByTable[dialogTable.id]}
          reservation={reservationByTable[dialogTable.id]}
          user={user}
          currency={currency}
          onClose={() => setDialogTable(null)}
          standalone
        />
      )}
    </div>
  );
}