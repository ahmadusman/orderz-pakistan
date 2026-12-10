import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Package, SlidersHorizontal, PauseCircle, PlayCircle,
  History as HistoryIcon, Search, Loader2,
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BOARD_COLUMNS, ORDER_STATUSES } from '@/components/orders/board/boardConfig';
import StandaloneOrderCard from './StandaloneOrderCard';
import PauseOrdersSheet from './PauseOrdersSheet';

const TYPE_CHIPS = [
  { value: 'all', label: 'All types' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'pickup', label: 'Pickup' },
  { value: 'dine_in', label: 'Dine-in' },
];

const SORT_CHIPS = [
  { label: 'Newest', sortBy: 'date', sortOrder: 'desc' },
  { label: 'Oldest', sortBy: 'date', sortOrder: 'asc' },
  { label: 'Highest total', sortBy: 'total', sortOrder: 'desc' },
  { label: 'Lowest total', sortBy: 'total', sortOrder: 'asc' },
];

// Standalone Order Management (?app=1): the whole viewport is the board.
// No OrderFlow header, no back button, no route switching — filters, history
// and pause live in bottom sheets instead of bars. One status column fills
// the screen; swipe between columns, with every column's count always
// visible in the chip row. Cards and actions are sized for one thumb.
export default function StandaloneOrdersScreen({
  user, orders, pastOrders, currency, isLoading,
  search, orderType, sortBy, sortOrder,
  onSearchChange, onOrderTypeChange, onSortChange,
  onStatusChange, onView, onCancel, onVendorUpdate, onAcceptFailed, onFailCancel,
}) {
  const [now, setNow] = useState(Date.now());
  const [activeCol, setActiveCol] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const panelsRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const byColumn = useMemo(() => {
    const map = {};
    BOARD_COLUMNS.forEach((c) => { map[c.id] = []; });
    (orders || []).forEach((o) => {
      const col = BOARD_COLUMNS.find((c) => c.statuses.includes(o.status));
      if (col) map[col.id].push(o);
    });
    return map;
  }, [orders]);

  // While swiping, highlight the chip of the panel nearest the left edge.
  const handlePanelsScroll = () => {
    const el = panelsRef.current;
    if (!el) return;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, i) => {
      const d = Math.abs(child.offsetLeft - el.offsetLeft - el.scrollLeft);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    setActiveCol(best);
  };

  const scrollToPanel = (idx) => {
    const el = panelsRef.current;
    if (!el || !el.children[idx]) return;
    el.scrollTo({ left: el.children[idx].offsetLeft - el.offsetLeft, behavior: 'smooth' });
  };

  const paused = !!(user?.orders_paused_until && new Date(user.orders_paused_until) > new Date());
  const activeFilterCount =
    (search ? 1 : 0) +
    (orderType !== 'all' ? 1 : 0) +
    (sortBy !== 'date' || sortOrder !== 'desc' ? 1 : 0);
  const totalActive = (orders || []).length;
  const loadingBoard = isLoading && totalActive === 0;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-50">
      {/* Header — compact, no navigation. Store name tells the staff whose shop it is. */}
      <header className="bg-white border-b border-gray-200 shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="h-14 flex items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-gray-900 leading-tight truncate">Orders</h1>
              <p className="text-xs text-gray-500 truncate">{user?.vendor_store_name || ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowHistory(true)}
              aria-label="Past orders"
              className="relative h-11 w-11 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center active:bg-gray-200"
            >
              <HistoryIcon className="w-5 h-5" />
              {pastOrders.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-gray-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
                  {pastOrders.length > 99 ? '99+' : pastOrders.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowFilters(true)}
              aria-label="Filters"
              className="relative h-11 w-11 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center active:bg-gray-200"
            >
              <SlidersHorizontal className="w-5 h-5" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowPause(true)}
              aria-label={paused ? 'Ordering paused — manage' : 'Pause online ordering'}
              className={`h-11 w-11 rounded-xl flex items-center justify-center active:opacity-80 ${
                paused ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-700'
              }`}
            >
              <PauseCircle className="w-5 h-5" />
            </button>
          </div>
        </div>
        {paused && (
          <div className="bg-orange-50 border-t border-orange-100 px-4 py-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-orange-800 truncate">
              Paused until {new Date(user.orders_paused_until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </p>
            <button
              onClick={() => setShowPause(true)}
              className="h-9 px-3 rounded-lg bg-green-600 text-white text-xs font-bold flex items-center gap-1 active:bg-green-700"
            >
              <PlayCircle className="w-4 h-4" /> Resume
            </button>
          </div>
        )}
      </header>

      {/* Column chips — every count always visible; tap to jump. */}
      <div className="grid grid-cols-4 gap-1.5 px-3 py-2 shrink-0 bg-gray-50">
        {BOARD_COLUMNS.map((col, i) => (
          <button
            key={col.id}
            onClick={() => { setActiveCol(i); scrollToPanel(i); }}
            className={`h-11 rounded-xl border text-xs font-bold transition ${
              activeCol === i
                ? `${col.accentBg} text-white border-transparent`
                : 'bg-white text-gray-600 border-gray-200 active:bg-gray-50'
            }`}
          >
            <span className="block leading-tight">{col.short}</span>
            <span className={`block text-[11px] ${activeCol === i ? 'text-white/90' : 'text-gray-400'}`}>
              {byColumn[col.id].length}
            </span>
          </button>
        ))}
      </div>

      {/* Swipeable status columns. */}
      {loadingBoard ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        </div>
      ) : totalActive === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
          <Package className="w-14 h-14 text-gray-200 mb-3" />
          <p className="text-base font-semibold text-gray-500">
            {activeFilterCount > 0 ? 'No orders match your filters' : 'No active orders right now'}
          </p>
          <p className="text-sm text-gray-400 mt-1">
            {activeFilterCount > 0
              ? 'Adjust or clear the filters to see the board.'
              : 'New orders appear here the moment they arrive.'}
          </p>
        </div>
      ) : (
        <div
          ref={panelsRef}
          onScroll={handlePanelsScroll}
          className="flex-1 flex gap-3 px-3 overflow-x-auto overscroll-x-contain snap-x snap-mandatory no-scrollbar"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          {BOARD_COLUMNS.map((col) => (
            <section
              key={col.id}
              className={`w-[85vw] sm:w-[46%] lg:w-[31%] flex-none snap-center flex flex-col rounded-2xl border overflow-hidden ${col.accentBorder} ${col.accentSoft}`}
            >
              <div className={`${col.accentBg} text-white px-4 py-3 flex items-center justify-between shrink-0`}>
                <span className="text-sm font-bold uppercase tracking-wide truncate">{col.title}</span>
                <span className="text-sm font-bold bg-white/25 rounded-full px-2.5 py-0.5 shrink-0">
                  {byColumn[col.id].length}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain p-2 space-y-2">
                {byColumn[col.id].map((order) => (
                  <StandaloneOrderCard
                    key={order.id}
                    order={order}
                    currency={currency}
                    now={now}
                    onAdvance={(o, next) => onStatusChange(o.id, next)}
                    onAcceptFailed={(o, next) => onAcceptFailed?.(o, next)}
                    onFailCancel={onFailCancel}
                    onView={onView}
                    onCancel={onCancel}
                  />
                ))}
                {byColumn[col.id].length === 0 && (
                  <p className="text-sm text-gray-400 italic text-center py-10">{col.empty}</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Filters sheet — no fixed filter bar. */}
      <Sheet open={showFilters} onOpenChange={setShowFilters}>
        <SheetContent side="bottom" className="rounded-t-2xl p-5 space-y-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <SheetHeader className="text-left">
            <SheetTitle className="text-left">Filters</SheetTitle>
          </SheetHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search order, customer, phone…"
              className="h-12 pl-11 text-base rounded-xl"
            />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-700 mb-2">Order type</p>
            <div className="grid grid-cols-2 gap-2">
              {TYPE_CHIPS.map((t) => (
                <button
                  key={t.value}
                  onClick={() => onOrderTypeChange(t.value)}
                  className={`h-11 rounded-xl text-sm font-semibold border transition ${
                    orderType === t.value
                      ? 'bg-blue-600 text-white border-transparent'
                      : 'bg-white text-gray-700 border-gray-200 active:bg-gray-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-700 mb-2">Sort</p>
            <div className="grid grid-cols-2 gap-2">
              {SORT_CHIPS.map((s) => (
                <button
                  key={s.label}
                  onClick={() => onSortChange(s.sortBy, s.sortOrder)}
                  className={`h-11 rounded-xl text-sm font-semibold border transition ${
                    sortBy === s.sortBy && sortOrder === s.sortOrder
                      ? 'bg-blue-600 text-white border-transparent'
                      : 'bg-white text-gray-700 border-gray-200 active:bg-gray-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          {activeFilterCount > 0 && (
            <Button
              variant="outline"
              className="w-full h-12"
              onClick={() => { onSearchChange(''); onOrderTypeChange('all'); onSortChange('date', 'desc'); }}
            >
              Clear all filters
            </Button>
          )}
          <Button className="w-full h-12 text-base font-bold" onClick={() => setShowFilters(false)}>
            Show orders
          </Button>
        </SheetContent>
      </Sheet>

      {/* Past orders sheet. */}
      <Sheet open={showHistory} onOpenChange={setShowHistory}>
        <SheetContent side="bottom" className="rounded-t-2xl p-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          <SheetHeader className="text-left">
            <SheetTitle className="text-left">Past orders</SheetTitle>
          </SheetHeader>
          <div className="mt-3 space-y-2 max-h-[60vh] overflow-y-auto overscroll-contain">
            {pastOrders.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">Delivered and cancelled orders will appear here.</p>
            ) : pastOrders.map((order) => {
              const statusInfo = ORDER_STATUSES.find((s) => s.value === order.status);
              return (
                <button
                  key={order.id}
                  onClick={() => { onView(order); setShowHistory(false); }}
                  className="w-full min-h-14 rounded-xl bg-white border border-gray-200 p-3 flex items-center justify-between gap-3 text-left active:bg-gray-50"
                >
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-bold text-sm text-gray-700">#{order.order_number}</span>
                    <Badge className={`${statusInfo?.color || 'bg-gray-500'} text-white text-xs px-1.5 py-0`}>
                      {statusInfo?.label || order.status}
                    </Badge>
                    <span className="text-xs text-gray-500 truncate">{order.customer_name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold text-gray-700">{currency} {order.total_amount?.toFixed(2)}</span>
                  </div>
                </button>
              );
            })}
          </div>
          <Button variant="outline" className="w-full h-12 mt-4" onClick={() => setShowHistory(false)}>
            Close
          </Button>
        </SheetContent>
      </Sheet>

      {/* Pause / resume sheet */}
      <PauseOrdersSheet
        open={showPause}
        onOpenChange={setShowPause}
        user={user}
        onVendorUpdate={onVendorUpdate}
      />
    </div>
  );
}