import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { X, Loader2, RotateCcw, Trash2, PauseCircle, Star } from 'lucide-react';

/**
 * Held sales at the till. A suspended transaction stores its cart, its
 * table / take-out context and the attached loyalty customer — nothing is paid
 * and nothing is credited while it sits here. Resuming hands the sale back to
 * the order screen, where the pending points are recomputed from the cart and
 * are awarded by the order path only when the sale is finally paid in full.
 */
export default function SuspendedSalesDialog({
  terminalToken,
  currency = 'CAD',
  onResume,
  onClose,
}) {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const invoke = async (payload) => {
    const res = await base44.functions.invoke('managePOSTerminal', {
      terminal_token: terminalToken,
      ...payload,
    });
    const data = res?.data || {};
    if (data.error) throw new Error(data.error);
    return data;
  };

  const load = async () => {
    setError(null);
    try {
      const data = await invoke({ action: 'list_suspended' });
      setSales(Array.isArray(data.sales) ? data.sales : []);
    } catch (e) {
      setError(e?.message || 'Suspended orders could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resume = async (sale) => {
    setBusyId(sale.id);
    setError(null);
    try {
      const data = await invoke({ action: 'resume_suspended', sale_id: sale.id });
      if (!data.sale) throw new Error('That suspended order is no longer available.');
      onResume?.(data.sale);
    } catch (e) {
      setError(e?.message || 'That order could not be resumed.');
      setBusyId(null);
      load();
    }
  };

  const discard = async (sale) => {
    setBusyId(sale.id);
    setError(null);
    try {
      await invoke({ action: 'delete_suspended', sale_id: sale.id });
      setSales((prev) => prev.filter((s) => s.id !== sale.id));
    } catch (e) {
      setError(e?.message || 'That order could not be discarded.');
    } finally {
      setBusyId(null);
    }
  };

  const contextLabel = (sale) => {
    if (sale.order_type === 'dine_in') {
      return sale.table_number ? `Table ${sale.table_number}` : 'No Table Order';
    }
    if (sale.order_type === 'pickup') return 'Take Out';
    return 'Counter';
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 shrink-0">
          <div>
            <h2 className="text-gray-900 font-bold text-base">Suspended Orders</h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Held without payment — no points are awarded until the sale is paid in full.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading && (
            <div className="flex items-center justify-center py-10 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          )}

          {!loading && sales.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                <PauseCircle className="w-6 h-6 text-gray-300" />
              </div>
              <p className="text-sm font-medium text-gray-500">No suspended orders</p>
              <p className="text-xs text-gray-400 mt-1">
                Suspend an order from the order screen to hold it here.
              </p>
            </div>
          )}

          {sales.map((sale) => {
            const member = sale.loyalty_customer || null;
            const busy = busyId === sale.id;
            return (
              <div key={sale.id} className="border border-gray-200 rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {contextLabel(sale)}
                      <span className="text-gray-400 font-normal">
                        {' '}
                        · {sale.items?.length || 0} item{sale.items?.length === 1 ? '' : 's'}
                      </span>
                    </p>
                    <p className="text-[11px] text-gray-500 truncate">
                      {sale.customer_name || 'Walk-in Customer'}
                      {sale.customer_phone ? ` · ${sale.customer_phone}` : ''}
                    </p>
                    {member && (
                      <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-1">
                        <Star className="w-3 h-3 text-amber-500" />
                        <span className="truncate">
                          {member.name || 'Loyalty member'} · {member.available_points || 0} pts
                        </span>
                      </p>
                    )}
                    <p className="text-[10px] text-gray-400 mt-1">
                      {sale.suspended_at
                        ? new Date(sale.suspended_at).toLocaleString()
                        : ''}
                      {sale.terminal_name ? ` · ${sale.terminal_name}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-gray-900">
                      {currency} {Number(sale.subtotal || 0).toFixed(2)}
                    </p>
                    <p className="text-[10px] text-gray-400">subtotal</p>
                  </div>
                </div>

                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => resume(sale)}
                    disabled={busy}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-40"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    Resume
                  </button>
                  <button
                    onClick={() => discard(sale)}
                    disabled={busy}
                    title="Discard this held order"
                    className="px-3 py-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {error && <p className="text-xs text-red-600 px-1">{error}</p>}
        </div>
      </div>
    </div>
  );
}