import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { orderFulfilment } from '@/lib/fulfilment';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import RiderGateDialog from '@/components/orders/RiderGateDialog';
import { 
  Package, Clock, CheckCircle, Truck, X, RefreshCw, 
  MessageCircle, Phone, MapPin, AlertCircle, Flame
} from 'lucide-react';

export default function OrderManagementMobile() {
  const [user, setUser] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [riderGate, setRiderGate] = useState(null);
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: orders = [], refetch } = useQuery({
    queryKey: ['mobile-orders', user?.id, statusFilter],
    queryFn: async () => {
      const allOrders = await base44.entities.Order.filter(
        { vendor_id: user?.id },
        '-created_date',
        100
      );
      if (statusFilter === 'all') return allOrders;
      return allOrders.filter(o => o.status === statusFilter);
    },
    enabled: !!user?.id,
    ...visibilityPollOptions(15000)
  });

  const updateOrderMutation = useMutation({
    // Status changes route through the backend rider gate (updateOrderStatus):
    // a self-fulfilled delivery can't be delivered without a rider on record.
    mutationFn: async ({ orderId, status }) => {
      const res = await base44.functions.invoke('updateOrderStatus', {
        action: 'set_status', order_id: orderId, status,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      setSelectedOrder(null);
    },
    onError: (error) => {
      const gate = error?.response?.data;
      if (gate?.code === 'rider_required') { setRiderGate(gate); return; }
      toast.error(gate?.error || 'Failed to update order');
    }
  });

  const sendWhatsApp = (order) => {
    const message = `*${user.vendor_store_name}*\n\n📋 Order #${order.order_number}\n\n✅ Status Update\n\nThank you! 🙏`;
    const whatsappUrl = `https://wa.me/${order.customer_phone?.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  if (resolvingVendor || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';
  const statuses = [
    { value: 'all', label: 'All', count: orders.length },
    { value: 'pending', label: 'Pending', count: orders.filter(o => o.status === 'pending').length },
    { value: 'preparing', label: 'Cooking', count: orders.filter(o => o.status === 'preparing').length },
    { value: 'ready', label: 'Ready', count: orders.filter(o => o.status === 'ready').length }
  ];

  return (
    <div className="min-h-screen bg-gray-50 pb-4">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-600 to-blue-600 text-white p-4 sticky top-0 z-50 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Package className="w-8 h-8" />
            <div>
              <h1 className="text-xl font-bold">Orders</h1>
              <p className="text-xs text-purple-100">{user.vendor_store_name}</p>
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => refetch()} className="text-white">
            <RefreshCw className="w-5 h-5" />
          </Button>
        </div>

        {/* Status Tabs */}
        <div className="grid grid-cols-4 gap-2">
          {statuses.map(status => (
            <button
              key={status.value}
              onClick={() => setStatusFilter(status.value)}
              className={`py-2 px-2 rounded-lg text-center transition ${
                statusFilter === status.value ? 'bg-white text-purple-600 shadow-md' : 'bg-white/20'
              }`}
            >
              <p className="text-lg font-bold">{status.count}</p>
              <p className="text-xs">{status.label}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="p-4 space-y-3">
        {orders.length === 0 ? (
          <div className="text-center py-20">
            <Package className="w-20 h-20 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No orders</p>
          </div>
        ) : (
          orders.map(order => {
            const age = Math.floor((Date.now() - new Date(order.created_date)) / 60000);
            const statusConfig = {
              pending: { label: 'Pending', color: 'bg-yellow-500', icon: Clock },
              confirmed: { label: 'Confirmed', color: 'bg-blue-500', icon: CheckCircle },
              preparing: { label: 'Cooking', color: 'bg-purple-500', icon: Flame },
              ready: { label: 'Ready', color: 'bg-green-500', icon: CheckCircle },
              out_for_delivery: { label: 'Delivering', color: 'bg-indigo-500', icon: Truck },
              delivered: { label: 'Done', color: 'bg-gray-500', icon: CheckCircle }
            }[order.status] || { label: order.status, color: 'bg-gray-500', icon: Package };

            const StatusIcon = statusConfig.icon;

            return (
              <Card key={order.id} className="shadow-md" onClick={() => setSelectedOrder(order)}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-bold text-lg">#{order.order_number}</p>
                        <Badge className={`${statusConfig.color} text-white`}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          {statusConfig.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500">{age}m ago • {orderFulfilment(order)}</p>
                    </div>
                    <p className="text-xl font-bold text-blue-600">{currency} {order.total_amount?.toFixed(2)}</p>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-2 mb-3">
                    <p className="font-medium text-sm">{order?.customer_name}</p>
                    <p className="text-xs text-gray-600">{(order?.items ?? []).length} items</p>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex gap-2">
                    {order.status === 'pending' && (
                      <Button
                        size="sm"
                        className="flex-1 bg-blue-600 h-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateOrderMutation.mutate({ orderId: order.id, status: 'confirmed' });
                        }}
                      >
                        Confirm
                      </Button>
                    )}
                    {order.status === 'confirmed' && (
                      <Button
                        size="sm"
                        className="flex-1 bg-purple-600 h-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateOrderMutation.mutate({ orderId: order.id, status: 'preparing' });
                        }}
                      >
                        <Flame className="w-4 h-4 mr-1" />
                        Start
                      </Button>
                    )}
                    {order.status === 'preparing' && (
                      <Button
                        size="sm"
                        className="flex-1 bg-green-600 h-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateOrderMutation.mutate({ orderId: order.id, status: 'ready' });
                        }}
                      >
                        <CheckCircle className="w-4 h-4 mr-1" />
                        Ready
                      </Button>
                    )}
                    {order.status === 'ready' && (
                      <Button
                        size="sm"
                        className="flex-1 bg-green-700 h-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateOrderMutation.mutate({ orderId: order.id, status: 'delivered' });
                        }}
                      >
                        Complete
                      </Button>
                    )}
                    {order.customer_phone && order.customer_phone !== 'N/A' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          sendWhatsApp(order);
                        }}
                      >
                        <MessageCircle className="w-4 h-4 text-green-600" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Rider gate resolution (delivery with no rider on record) */}
      <RiderGateDialog
        gate={riderGate}
        currency={currency}
        onResolved={() => { queryClient.invalidateQueries({ queryKey: ['mobile-orders'] }); setRiderGate(null); }}
        onClose={() => setRiderGate(null)}
      />

      {/* Order Detail Dialog */}
      {selectedOrder && (
        <Dialog open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Order #{selectedOrder.order_number}</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Customer Info */}
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Customer</p>
                <p className="font-semibold">{selectedOrder?.customer_name}</p>
                <p className="text-sm text-gray-600">{selectedOrder?.customer_phone}</p>
                {selectedOrder?.customer_address && (
                  <p className="text-xs text-gray-500 mt-1 flex items-start gap-1">
                    <MapPin className="w-3 h-3 mt-0.5" />
                    {selectedOrder.customer_address}
                  </p>
                )}
              </div>

              {/* Items */}
              <div>
                <p className="font-semibold mb-2">Items</p>
                <div className="space-y-2">
                  {(selectedOrder?.items ?? []).map((item, idx) => (
                    <div key={idx} className="bg-gray-50 rounded-lg p-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-medium">{item?.quantity}x {item?.name}</p>
                          {item?.variation && <p className="text-xs text-gray-600">{item.variation}</p>}
                        </div>
                        <p className="font-bold">{currency} {(item?.subtotal ?? 0).toFixed(2)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total */}
              <div className="border-t pt-3 flex justify-between items-center">
                <span className="font-bold text-lg">Total</span>
                <span className="text-2xl font-bold text-blue-600">{currency} {(selectedOrder?.total_amount ?? 0).toFixed(2)}</span>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2">
                {selectedOrder?.customer_phone && selectedOrder.customer_phone !== 'N/A' && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => window.open(`tel:${selectedOrder.customer_phone}`)}
                    >
                      <Phone className="w-4 h-4 mr-2" />
                      Call
                    </Button>
                    <Button
                      className="bg-green-600 hover:bg-green-700"
                      onClick={() => sendWhatsApp(selectedOrder)}
                    >
                      <MessageCircle className="w-4 h-4 mr-2" />
                      WhatsApp
                    </Button>
                  </>
                )}
              </div>

              {/* Status Update */}
              <div className="space-y-2">
                <p className="font-semibold">Update Status</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant={selectedOrder?.status === 'confirmed' ? 'default' : 'outline'}
                    onClick={() => updateOrderMutation.mutate({ orderId: selectedOrder?.id, status: 'confirmed' })}
                  >
                    Confirm
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedOrder?.status === 'preparing' ? 'default' : 'outline'}
                    className={selectedOrder?.status === 'preparing' ? 'bg-purple-600' : ''}
                    onClick={() => updateOrderMutation.mutate({ orderId: selectedOrder?.id, status: 'preparing' })}
                  >
                    Prepare
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedOrder?.status === 'ready' ? 'default' : 'outline'}
                    className={selectedOrder?.status === 'ready' ? 'bg-green-600' : ''}
                    onClick={() => updateOrderMutation.mutate({ orderId: selectedOrder?.id, status: 'ready' })}
                  >
                    Ready
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedOrder?.status === 'delivered' ? 'default' : 'outline'}
                    onClick={() => updateOrderMutation.mutate({ orderId: selectedOrder?.id, status: 'delivered' })}
                  >
                    Delivered
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}