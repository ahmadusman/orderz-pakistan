import React, { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Users, UserCheck, Receipt } from 'lucide-react';

// Table tiles for the waiter tablet. The badge under each table shows the open
// check's running total so a waiter can see at a glance which tables are
// mid-meal.
export default function WaiterTableGrid({ tables, checks, myTableIds, selectedTableId, onSelect, onOpenActions, onFreeTable }) {
  const checkByTable = useMemo(() => {
    const map = {};
    (checks || []).forEach((c) => { map[c.table_id] = c; });
    return map;
  }, [checks]);

  if (!tables || tables.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <Users className="w-12 h-12 mx-auto mb-2 text-gray-300" />
        <p className="text-sm">No tables set up yet</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 md:grid-cols-4 gap-4">
      {tables.map((table) => {
        const check = checkByTable[table.id];
        const isMine = myTableIds?.includes(table.id);
        return (
          <div key={table.id} className="relative">
            <button
              onClick={() => onSelect(table)}
              onContextMenu={(e) => {
                e.preventDefault();
                onOpenActions(table);
              }}
              className={`w-full p-4 rounded-lg border-2 transition ${
                selectedTableId === table.id
                  ? 'border-blue-600 bg-blue-50 shadow-lg'
                  : table.status === 'available'
                  ? 'border-green-200 bg-green-50 hover:border-green-400'
                  : table.status === 'occupied'
                  ? 'border-red-200 bg-red-50'
                  : table.status === 'cleaning'
                  ? 'border-orange-200 bg-orange-50'
                  : table.status === 'needs_bill'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-yellow-200 bg-yellow-50'
              }`}
            >
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <div className="font-bold text-lg">T{table.table_number}</div>
                  {isMine && <UserCheck className="w-3 h-3 text-blue-600" />}
                </div>
                <div className="text-xs mt-1">
                  {table.status === 'available' && '🟢 Available'}
                  {table.status === 'occupied' && '🔴 Occupied'}
                  {table.status === 'reserved' && '🟡 Reserved'}
                  {table.status === 'cleaning' && '🟠 Cleaning'}
                  {table.status === 'needs_bill' && '🧾 Needs Bill'}
                </div>
                {check && (
                  <div className="mt-2">
                    <Badge className={`text-xs ${
                      check.status === 'ready'
                        ? 'bg-green-500'
                        : check.status === 'preparing'
                        ? 'bg-orange-500'
                        : 'bg-blue-500'
                    }`}>
                      <Receipt className="w-3 h-3 mr-1" />
                      {check.order_number} · {(check.total_amount || 0).toFixed(2)}
                    </Badge>
                  </div>
                )}
                {table.capacity && (
                  <div className="text-xs text-gray-500 mt-1">
                    <Users className="w-3 h-3 inline mr-1" />
                    {table.capacity}
                  </div>
                )}
              </div>
            </button>
            {/* One-tap Free: clears an occupied / needs-bill / cleaning table
                for the next guest without opening the actions menu. Sibling of
                the tile button (not nested) so it stays a valid click target. */}
            {onFreeTable && table.status !== 'available' && table.status !== 'reserved' && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onFreeTable(table); }}
                className="absolute top-1 right-1 px-1.5 py-0.5 rounded-md bg-white/90 border border-gray-300 text-[10px] font-semibold text-gray-700 shadow-sm hover:bg-green-100 hover:border-green-400 hover:text-green-700"
                title={`Free table ${table.table_number}`}
              >
                Free
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}