import React, { useState } from 'react';
import { X, Users, CheckCircle, Receipt } from 'lucide-react';

// Table picker for the POS dine-in flow.
// - Available table → starts a cart on it (unchanged behavior).
// - Occupied table WITH an open check → the cashier chooses: ring items onto
//   that check (checkout appends a new round, so the table still settles one
//   bill with everything on it) or jump to it to settle / print.
// - Occupied table WITHOUT a check (e.g. paid but guests still seated) →
//   starting a new order there is a deliberate confirm, not a tap.
export default function POSTableSelector({ tables, selectedTable, onSelect, onOpenCheck, onClose, onNoTable, currency = '$' }) {
  const [confirmTable, setConfirmTable] = useState(null);
  const [checkTable, setCheckTable] = useState(null);

  const sorted = [...tables].sort((a, b) => {
    const aNum = parseInt(a.table_number) || 0;
    const bNum = parseInt(b.table_number) || 0;
    return aNum - bNum;
  });

  const handleTap = (table) => {
    if (selectedTable?.id === table.id) {
      onSelect(table);
      return;
    }
    if (table.status === 'available') {
      onSelect(table);
      return;
    }
    // Only an OPEN (unpaid) check offers join-or-settle. A table whose pointer
    // is a paid-but-still-seated order has no bill to settle.
    if (table.has_open_check) {
      setCheckTable(table);
      return;
    }
    setConfirmTable(table);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-gray-200 max-h-[80vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-gray-200 shrink-0">
          <div>
            <p className="font-bold text-gray-900 text-sm">Select Table</p>
            <p className="text-xs text-gray-500">
              Available tables start an order · occupied tables join or settle their check
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {sorted.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p className="text-sm">No tables available</p>
              <p className="text-xs mt-1">Add tables from your dashboard</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {sorted.map((table) => {
                const isAvailable = table.status === 'available';
                const isSelected = selectedTable?.id === table.id;
                const hasCheck = !!table.has_open_check;
                return (
                  <button
                    key={table.id}
                    onClick={() => handleTap(table)}
                    className={`rounded-xl p-3 text-center transition border-2 ${
                      isSelected
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : hasCheck
                        ? 'bg-amber-50 border-amber-300 text-amber-800 hover:border-amber-400'
                        : isAvailable
                        ? 'bg-gray-50 border-gray-200 text-gray-700 hover:border-blue-500'
                        : 'bg-gray-100 border-gray-200 text-gray-500 hover:border-blue-500'
                    }`}
                  >
                    <div className="font-bold text-lg mb-1">{table.table_number}</div>
                    <div className="flex items-center justify-center gap-1 text-[10px] opacity-70">
                      <Users className="w-3 h-3" />
                      {table.capacity}
                    </div>
                    {isSelected ? (
                      <div className="text-[9px] mt-1 text-blue-200 flex items-center justify-center gap-0.5">
                        <CheckCircle className="w-2.5 h-2.5" /> Selected
                      </div>
                    ) : hasCheck ? (
                      <>
                        <div className="text-[9px] mt-1 text-amber-700 flex items-center justify-center gap-0.5 font-bold">
                          <Receipt className="w-2.5 h-2.5" /> check open
                        </div>
                        {table.check_total != null && (
                          <div className="text-[11px] mt-0.5 font-bold text-amber-800">
                            {currency} {table.check_total.toFixed(2)}
                          </div>
                        )}
                      </>
                    ) : !isAvailable ? (
                      <div className="text-[9px] mt-1 capitalize text-orange-500">
                        {table.status}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {checkTable ? (
          <div className="p-4 border-t border-gray-200 shrink-0">
            <p className="text-xs text-gray-600 mb-2.5">
              Table {checkTable.table_number} has an open check
              {checkTable.check_total != null && ` (${currency} ${checkTable.check_total.toFixed(2)})`}
              . Ringing items here adds them to that bill — or settle it now.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setCheckTable(null)}
                className="flex-1 py-2.5 rounded-lg border border-gray-200 text-gray-600 hover:text-gray-900 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onOpenCheck?.(checkTable);
                  setCheckTable(null);
                }}
                className="flex-1 py-2.5 rounded-lg border border-amber-300 text-amber-700 font-semibold text-sm hover:bg-amber-50"
              >
                Settle / print
              </button>
              <button
                onClick={() => {
                  onSelect(checkTable);
                  setCheckTable(null);
                }}
                className="flex-1 py-2.5 rounded-lg bg-blue-600 text-white font-semibold text-sm hover:bg-blue-500"
              >
                Add items to check
              </button>
            </div>
          </div>
        ) : confirmTable ? (
          <div className="p-4 border-t border-gray-200 shrink-0">
            <p className="text-xs text-gray-600 mb-2.5">
              Table {confirmTable.table_number} is occupied. Start a new order
              here anyway?
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmTable(null)}
                className="flex-1 py-2.5 rounded-lg border border-gray-200 text-gray-600 hover:text-gray-900 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onSelect(confirmTable);
                  setConfirmTable(null);
                  onClose();
                }}
                className="flex-1 py-2.5 rounded-lg bg-blue-600 text-white font-semibold text-sm hover:bg-blue-500"
              >
                Start new order
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 border-t border-gray-200 flex gap-2 shrink-0">
            {onNoTable && (
              <button
                onClick={() => {
                  onNoTable();
                  onClose();
                }}
                className="flex-1 py-2.5 rounded-lg border border-gray-200 text-gray-700 hover:border-blue-500 hover:text-blue-600 text-sm font-semibold"
              >
                No Table Order
              </button>
            )}
            {selectedTable && (
              <button
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
                className="flex-1 py-2.5 rounded-lg border border-gray-200 text-gray-600 hover:text-gray-900 text-sm"
              >
                Clear Table
              </button>
            )}
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg bg-blue-600 text-white font-semibold text-sm hover:bg-blue-500"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}