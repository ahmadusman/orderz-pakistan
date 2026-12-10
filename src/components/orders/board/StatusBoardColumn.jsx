import React from 'react';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { motion } from 'framer-motion';
import StatusBoardCard from './StatusBoardCard';

// One board column: coloured header with the count, an internally scrolling
// stack of cards, and a quiet empty line instead of blank space. Cards mount
// with a brief entrance transition so a move between columns is visible,
// not an instant jump.
export default function StatusBoardColumn({
  column, orders, currency, now, recentlyMovedIds = {},
  enableDrag = false, scrollable = true,
  onAdvance, onView, onCancel,
}) {
  const renderCard = (order, idx) => {
    const card = (isDragging) => (
      <StatusBoardCard
        order={order}
        currency={currency}
        now={now}
        isDragging={isDragging}
        recentlyMoved={!!recentlyMovedIds[order.id]}
        onAdvance={onAdvance}
        onView={onView}
        onCancel={onCancel}
      />
    );

    if (!enableDrag) {
      return (
        <motion.div
          key={order.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          {card(false)}
        </motion.div>
      );
    }

    return (
      <Draggable key={order.id} draggableId={order.id} index={idx}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            {...provided.dragHandleProps}
          >
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              {card(snapshot.isDragging)}
            </motion.div>
          </div>
        )}
      </Draggable>
    );
  };

  const emptyLine = (
    <p className="text-sm text-gray-400 italic text-center py-8 border-2 border-dashed border-gray-200 rounded-lg mx-1">
      {column.empty}
    </p>
  );

  const body = enableDrag ? (
    <Droppable droppableId={column.id}>
      {(provided) => (
        <div
          ref={provided.innerRef}
          {...provided.droppableProps}
          className="space-y-2 min-h-[60px]"
        >
          {orders.map(renderCard)}
          {orders.length === 0 && emptyLine}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  ) : (
    <div className="space-y-2 min-h-[60px]">
      {orders.map(renderCard)}
      {orders.length === 0 && emptyLine}
    </div>
  );

  return (
    <div className={`flex flex-col rounded-xl border overflow-hidden ${column.accentBorder} ${column.accentSoft}`}>
      <div className={`${column.accentBg} text-white px-3 py-2 flex items-center justify-between gap-2`}>
        <span className="text-xs font-bold uppercase tracking-wide truncate">{column.title}</span>
        <span className="text-xs font-bold bg-white/25 rounded-full px-2 py-0.5 shrink-0">{orders.length}</span>
      </div>
      <div className={`p-2 flex-1 ${scrollable ? 'md:max-h-[calc(100vh-20rem)] md:overflow-y-auto' : ''}`}>
        {body}
      </div>
    </div>
  );
}