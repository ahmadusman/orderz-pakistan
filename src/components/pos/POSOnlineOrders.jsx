import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { X, Check, Ban, Phone, Clock, ShoppingBag } from 'lucide-react';

export default function POSOnlineOrders({ terminalToken, orders, onRefresh, onClose }) {
  const [processing, setProcessing] = useState(null);

  const handleAction = async (orderId, status) => {
    setProcessing(orderId);
    try {
      await base44.functions.invoke('managePOSTerminal', {
        action: 'update_order_status',
        terminal_token: terminalToken,
        order_id: orderId,
        status,
      });
      onRefresh();
    } catch {
      // ignore
    } finally {
      setProcessing(null);
    }
  };

  const getElapsedTime = (date) => {
    const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-2xl max-w-lg w-full border border-gray-700 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">Incoming Online Orders</p>
              <p className="text-xs text-gray-400">{orders.length} pending</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {orders.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No pending online orders</p>
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
                <div className="p-3 border-b border-gray-700">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-white font-semibold text-sm">{order.customer_name}</p>
                      <p className="text-gray-500 text-xs">#{order.order_number?.slice(-6)}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full capitalize">
                        {order.order_type}
                      </span>
                      <p className="text-gray-500 text-[10px] mt-1 flex items-center gap-1 justify-end">
                        <Clock className="w-2.5 h-2.5" />
                        {getElapsedTime(order.created_date)}
                      </p>
                    </div>
                  </div>
                  {order.customer_phone && (
                    <p className="text-gray-400 text-xs flex items-center gap-1 mt-1">
                      <Phone className="w-2.5 h-2.5" />
                      {order.customer_phone}
                    </p>
                  )}
                </div>

                <div className="p-3 space-y-1">
                  {order.items?.map((item, i) => (
                    <div key={i} className="flex gap-2 text-xs">
                      <span className="text-gray-400 font-bold w-6">{item.quantity}×</span>
                      <span className="text-gray-300 flex-1">{item.name}</span>
                    </div>
                  ))}
                  {order.notes && (
                    <p className="text-[10px] text-orange-300 mt-1 italic">"{order.notes}"</p>
                  )}
                </div>

                <div className="px-3 pb-3 flex items-center justify-between">
                  <span className="text-white font-bold text-sm">
                    {order.total_amount?.toFixed(2)}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAction(order.id, 'cancelled')}
                      disabled={processing === order.id}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 text-xs font-medium disabled:opacity-40"
                    >
                      <Ban className="w-3 h-3" />
                      Reject
                    </button>
                    <button
                      onClick={() => handleAction(order.id, 'confirmed')}
                      disabled={processing === order.id}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-500 text-xs font-medium disabled:opacity-40"
                    >
                      {processing === order.id ? (
                        <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      Accept
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}