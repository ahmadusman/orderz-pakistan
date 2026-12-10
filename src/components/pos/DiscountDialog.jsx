import React, { useState, useEffect } from 'react';
import { X, Percent, DollarSign, ScanLine } from 'lucide-react';
import PosLoyaltyRedeem from './PosLoyaltyRedeem';

/**
 * The till's discount step. Two ways to take money off a sale:
 *   - Manual: a free-text percentage / fixed amount (unchanged).
 *   - Loyalty card: scan the customer's member barcode and redeem one of their
 *     rewards — held and committed server-side, never priced here.
 */
export default function DiscountDialog({
  open,
  onClose,
  onApply,
  currency,
  currentDiscount,
  subtotal,
  terminalToken,
  kioskVendorId,
  items = [],
  loyalty = null,
  onLoyaltyApplied,
  onLoyaltyCleared,
  loyaltyDisabled = false,
}) {
  const [tab, setTab] = useState('manual');
  const [type, setType] = useState(currentDiscount?.type || 'percentage');
  const [value, setValue] = useState(currentDiscount?.value?.toString() || '');
  const [reason, setReason] = useState(currentDiscount?.reason || '');

  useEffect(() => {
    if (open) {
      setType(currentDiscount?.type || 'percentage');
      setValue(currentDiscount?.value?.toString() || '');
      setReason(currentDiscount?.reason || '');
      // Land on the loyalty tab when a reward is already on the sale.
      setTab(loyalty ? 'loyalty' : 'manual');
    }
  }, [open, currentDiscount, loyalty]);

  if (!open) return null;

  const numericValue = parseFloat(value) || 0;
  const previewAmount =
    type === 'percentage'
      ? Math.round(subtotal * (numericValue / 100) * 100) / 100
      : Math.min(numericValue, subtotal);

  const isPercentageValid = type === 'percentage' && numericValue > 0 && numericValue <= 100;
  const isFixedValid = type === 'fixed' && numericValue > 0 && numericValue <= subtotal;
  const canApply = isPercentageValid || isFixedValid;

  const handleApply = () => {
    if (!canApply) return;
    onApply({
      type,
      value: numericValue,
      reason: reason.trim() || (type === 'percentage' ? `${numericValue}% discount` : `${currency}${numericValue.toFixed(2)} discount`),
      amount: previewAmount,
    });
    onClose();
  };

  const handleRemove = () => {
    onApply(null);
    onClose();
  };

  const quickPercents = [5, 10, 15, 20, 25, 50];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="font-bold text-gray-900 text-sm">Apply Discount</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!loyaltyDisabled && (
          <div className="px-5 pt-4">
            <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setTab('manual')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                  tab === 'manual' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'
                }`}
              >
                <Percent className="w-3.5 h-3.5" />
                Manual
              </button>
              <button
                onClick={() => setTab('loyalty')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                  tab === 'loyalty' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'
                }`}
              >
                <ScanLine className="w-3.5 h-3.5" />
                Loyalty card
              </button>
            </div>
          </div>
        )}

        {tab === 'loyalty' && !loyaltyDisabled ? (
          <div className="p-5">
            <PosLoyaltyRedeem
              terminalToken={terminalToken}
              kioskVendorId={kioskVendorId}
              items={items}
              currency={currency}
              applied={loyalty}
              onApplied={(applied) => {
                onLoyaltyApplied?.(applied);
              }}
              onCleared={() => {
                onLoyaltyCleared?.();
              }}
            />
          </div>
        ) : (
          <>
            <div className="p-5 space-y-4">
              {/* Discount Type Toggle */}
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => setType('percentage')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                    type === 'percentage' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'
                  }`}
                >
                  <Percent className="w-3.5 h-3.5" />
                  Percentage
                </button>
                <button
                  onClick={() => setType('fixed')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                    type === 'fixed' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  Fixed Amount
                </button>
              </div>

              {/* Value Input */}
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                  {type === 'percentage' ? 'Discount Percentage' : 'Discount Amount'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step={type === 'percentage' ? '1' : '0.01'}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={type === 'percentage' ? 'e.g. 10' : 'e.g. 5.00'}
                    className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none"
                    autoFocus
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">
                    {type === 'percentage' ? '%' : currency}
                  </span>
                </div>
                {type === 'fixed' && numericValue > subtotal && (
                  <p className="text-[10px] text-red-500 mt-1">
                    Amount exceeds subtotal ({currency} {subtotal.toFixed(2)})
                  </p>
                )}
                {type === 'percentage' && numericValue > 100 && (
                  <p className="text-[10px] text-red-500 mt-1">Percentage cannot exceed 100%</p>
                )}
              </div>

              {/* Quick Percent Buttons */}
              {type === 'percentage' && (
                <div className="grid grid-cols-6 gap-1.5">
                  {quickPercents.map((p) => (
                    <button
                      key={p}
                      onClick={() => setValue(p.toString())}
                      className={`py-1.5 rounded-md text-xs font-semibold transition ${
                        value === p.toString()
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              )}

              {/* Reason */}
              <div>
                <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
                  Reason <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Staff discount, Loyalty, Comped item"
                  className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none"
                />
              </div>

              {/* Preview */}
              {canApply && (
                <div className="bg-blue-50 rounded-lg p-3 flex items-center justify-between">
                  <span className="text-xs text-blue-700 font-medium">Discount Applied</span>
                  <span className="text-sm font-bold text-blue-700">
                    −{currency} {previewAmount.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-2 px-5 py-4 border-t border-gray-200">
              {currentDiscount && (
                <button
                  onClick={handleRemove}
                  className="px-4 py-2.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition"
                >
                  Remove
                </button>
              )}
              <button
                onClick={onClose}
                className="flex-1 py-2.5 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleApply}
                disabled={!canApply}
                className="flex-1 py-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                Apply Discount
              </button>
            </div>
          </>
        )}

        {tab === 'loyalty' && !loyaltyDisabled && (
          <div className="px-5 py-4 border-t border-gray-200">
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-50 transition"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}