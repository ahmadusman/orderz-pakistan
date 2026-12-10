import React, { useEffect, useMemo, useState } from 'react';
import { DragDropContext } from '@hello-pangea/dnd';
import { Loader2 } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import StatusBoardColumn from './StatusBoardColumn';
import { BOARD_COLUMNS, BOARD_STATUSES, dropTargetStatus } from './boardConfig';

const MOVE_HIGHLIGHT_MS = 2500;

// Status board for Order Management: four columns, cards flow left to right.
// Desktop (≥768px) shows the grid with drag-and-drop; mobile shows a status
// selector plus a single column. The page feeds this component live data via
// its full-rate poll + realtime subscription — this only renders what it gets.
export default function OrderStatusBoard({
  orders, currency, isLoading, onStatusChange, onView, onCancel,
}) {
  const isMobile = useIsMobile();
  const [now, setNow] = useState(Date.now());
  const [mobileColumn, setMobileColumn] = useState(BOARD_COLUMNS[0].id);
  const [recentlyMovedIds, setRecentlyMovedIds] = useState({});

  // Elapsed time is the operative number during service — keep it fresh.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const boardOrders = useMemo(
    () => (orders || []).filter((o) => BOARD_STATUSES.includes(o.status)),
    [orders]
  );

  const byColumn = useMemo(() => {
    const map = {};
    BOARD_COLUMNS.forEach((c) => { map[c.id] = []; });
    boardOrders.forEach((o) => {
      const col = BOARD_COLUMNS.find((c) => c.statuses.includes(o.status));
      if (col) map[col.id].push(o);
    });
    return map;
  }, [boardOrders]);

  const advance = (order, next) => {
    if (!next || next === order.status) return;
    // Track the move so the card briefly glows in its new column — staff see
    // what changed instead of an instant jump.
    setRecentlyMovedIds((prev) => ({ ...prev, [order.id]: Date.now() }));
    window.setTimeout(() => {
      setRecentlyMovedIds((prev) => {
        if (!prev[order.id]) return prev;
        const nextMap = { ...prev };
        delete nextMap[order.id];
        return nextMap;
      });
    }, MOVE_HIGHLIGHT_MS);
    onStatusChange(order.id, next);
  };

  const handleDragEnd = (result) => {
    if (!result.destination) return;
    const order = boardOrders.find((o) => o.id === result.draggableId);
    if (!order) return;
    advance(order, dropTargetStatus(order, result.destination.droppableId));
  };

  if (isLoading && boardOrders.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-green-600" />
      </div>
    );
  }

  if (boardOrders.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <p className="text-lg font-semibold mb-1">No orders to show</p>
        <p className="text-sm">New orders will appear here the moment they arrive.</p>
      </div>
    );
  }

  const columnProps = {
    currency, now, recentlyMovedIds,
    onAdvance: advance, onView, onCancel,
  };

  // Mobile: four columns don't fit — a status selector with counts reads better
  // than horizontal swipe (nothing is hidden and no accidental swipes).
  if (isMobile) {
    const active = BOARD_COLUMNS.find((c) => c.id === mobileColumn) || BOARD_COLUMNS[0];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5">
          {BOARD_COLUMNS.map((col) => (
            <button
              key={col.id}
              onClick={() => setMobileColumn(col.id)}
              className={`px-1 py-1.5 rounded-lg border text-xs font-bold transition ${
                mobileColumn === col.id
                  ? `${col.accentBg} text-white border-transparent`
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
              }`}
            >
              <span className="block truncate">{col.short}</span>
              <span className="text-[11px] font-semibold">{byColumn[col.id].length}</span>
            </button>
          ))}
        </div>
        <StatusBoardColumn
          column={active}
          orders={byColumn[active.id]}
          enableDrag={false}
          scrollable={false}
          {...columnProps}
        />
      </div>
    );
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      {/* Four columns keep a comfortable fixed width: on mid-size desktops
          (roughly 1024-1200px) the board scrolls horizontally instead of
          crushing the cards. */}
      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-start lg:min-w-[1080px]">
          {BOARD_COLUMNS.map((col) => (
          <StatusBoardColumn
            key={col.id}
            column={col}
            orders={byColumn[col.id]}
            enableDrag
            scrollable
            {...columnProps}
          />
          ))}
        </div>
      </div>
    </DragDropContext>
  );
}