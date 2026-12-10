import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ArrowLeft, Truck, Package, Wallet, Bike, CheckCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import RiderFlowStats from '@/components/riderflow/RiderFlowStats';
import ActiveDeliveryCard from '@/components/riderflow/ActiveDeliveryCard';
import RiderCashCard from '@/components/riderflow/RiderCashCard';
import CashRecordsTable from '@/components/riderflow/CashRecordsTable';
import { riderFloats } from '@/lib/cashCompute';

export default function DeliveryRiderFlow() {
  const [user, setUser] = useState(null);
  const [selectedRider, setSelectedRider] = useState(null);
  const [cashSummary, setCashSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [showSummaryDialog, setShowSummaryDialog] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const currency = user?.vendor_currency || 'USD';

  // Fetch riders
  const { data: riders = [], isLoading: loadingRiders } = useQuery({
    queryKey: ['rider-flow-riders', user?.id],
    queryFn: () => base44.entities.DeliveryRider.filter({ vendor_id: user?.id }, '-created_date', 100),
    enabled: !!user?.id,
    ...visibilityPollOptions(15000),
  });

  // Fetch active dispatches (non-delivered, non-cancelled)
  const { data: dispatches = [] } = useQuery({
    queryKey: ['rider-flow-dispatches', user?.id],
    queryFn: () => base44.entities.DeliveryDispatch.filter({ vendor_id: user?.id }, '-created_date', 100),
    enabled: !!user?.id,
    ...visibilityPollOptions(15000),
  });

  // Cash-ledger inputs for derived rider floats (all recent orders + movements)
  const { data: cashLedgerOrders = [] } = useQuery({
    queryKey: ['rider-flow-cash-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id }, '-created_date', 2000),
    enabled: !!user?.id,
    ...visibilityPollOptions(30000),
  });
  const { data: cashMovements = [] } = useQuery({
    queryKey: ['rider-flow-cash-movements', user?.id],
    queryFn: () => base44.entities.CashMovement.filter({ vendor_id: user?.id }, '-created_date', 1000),
    enabled: !!user?.id,
    ...visibilityPollOptions(30000),
  });

  // Fetch delivery orders (for pending assignment + order details)
  const { data: deliveryOrders = [] } = useQuery({
    queryKey: ['rider-flow-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id, delivery_type: 'delivery' }, '-created_date', 50),
    enabled: !!user?.id,
    ...visibilityPollOptions(15000),
  });

  const activeDispatches = dispatches.filter(d => !['delivered', 'cancelled'].includes(d.status));
  const completedDispatches = dispatches.filter(d => d.status === 'delivered');
  const pendingOrders = deliveryOrders.filter(o => ['confirmed', 'preparing', 'ready'].includes(o.status));

  // Derived rider floats (orders − settlements − write-offs) — never the
  // legacy cash_in_hand counter.
  const floats = riderFloats(riders, cashLedgerOrders, cashMovements);
  const floatByRider = Object.fromEntries(floats.map((f) => [f.id, Math.max(0, f.outstanding)]));
  const totalCashInHand = floats.reduce((sum, f) => sum + Math.max(0, f.outstanding), 0);
  const totalDepositedToday = riders.reduce((sum, r) => {
    if (!r.last_deposit_date) return sum;
    const today = new Date();
    const depDate = new Date(r.last_deposit_date);
    if (depDate.toDateString() === today.toDateString()) {
      return sum + (r.total_cash_deposited || 0);
    }
    return sum;
  }, 0);

  // Backend action handler
  const handleAction = async (action, payload) => {
    try {
      await base44.functions.invoke('manageRiderDelivery', { action, ...payload });
      queryClient.invalidateQueries({ queryKey: ['rider-flow-dispatches'] });
      queryClient.invalidateQueries({ queryKey: ['rider-flow-riders'] });
      queryClient.invalidateQueries({ queryKey: ['rider-flow-orders'] });
      const labels = {
        assign_rider: 'Rider assigned',
        mark_picked_up: 'Marked as picked up',
        mark_delivered: 'Delivery completed',
        cancel_dispatch: 'Delivery cancelled',
      };
      toast.success(labels[action] || 'Action completed');
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Action failed');
    }
  };

  // Assign rider
  const handleAssignRider = (orderId, riderId) => {
    handleAction('assign_rider', { order_id: orderId, rider_id: riderId });
  };

  // Deposit cash
  const handleDeposit = async (riderId, amount) => {
    try {
      await base44.functions.invoke('manageRiderDelivery', {
        action: 'deposit_cash',
        rider_id: riderId,
        amount,
      });
      queryClient.invalidateQueries({ queryKey: ['rider-flow-riders'] });
      queryClient.invalidateQueries({ queryKey: ['rider-flow-dispatches'] });
      toast.success(`Cash deposited — cash in hand reset to zero`);
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Deposit failed');
    }
  };

  // Fetch cash summary
  const handleSummary = async (rider) => {
    setSelectedRider(rider);
    setShowSummaryDialog(true);
    setSummaryLoading(true);
    setCashSummary(null);
    try {
      const res = await base44.functions.invoke('manageRiderDelivery', {
        action: 'get_cash_summary',
        rider_id: rider.id,
      });
      setCashSummary(res.data);
    } catch (err) {
      toast.error('Failed to load cash records');
    } finally {
      setSummaryLoading(false);
    }
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const activeRiders = riders.filter(r => r.is_active);

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))} className="flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Delivery Rider Flow</h1>
          <p className="text-gray-500 text-sm">Track deliveries from pickup to delivery with cash management</p>
        </div>
      </div>

      {/* Stats */}
      <RiderFlowStats
        riders={riders}
        activeDeliveries={activeDispatches.length}
        totalCashInHand={totalCashInHand}
        totalDepositedToday={totalDepositedToday}
        currency={currency}
      />

      <Tabs defaultValue="active" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="active" className="flex items-center gap-2">
            <Truck className="w-4 h-4" />
            Active Deliveries ({activeDispatches.length})
          </TabsTrigger>
          <TabsTrigger value="assign" className="flex items-center gap-2">
            <Package className="w-4 h-4" />
            Pending ({pendingOrders.length})
          </TabsTrigger>
          <TabsTrigger value="cash" className="flex items-center gap-2">
            <Wallet className="w-4 h-4" />
            Rider Cash ({riders.length})
          </TabsTrigger>
          <TabsTrigger value="completed" className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4" />
            Completed ({completedDispatches.length})
          </TabsTrigger>
        </TabsList>

        {/* Active Deliveries */}
        <TabsContent value="active" className="space-y-4">
          {activeDispatches.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Truck className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>No active deliveries</p>
              <p className="text-sm">Assign riders from the Pending tab</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeDispatches.map(dispatch => {
                const order = deliveryOrders.find(o => o.id === dispatch.order_id);
                return (
                  <ActiveDeliveryCard
                    key={dispatch.id}
                    dispatch={dispatch}
                    order={order}
                    currency={currency}
                    onAction={handleAction}
                  />
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Pending Assignment */}
        <TabsContent value="assign" className="space-y-4">
          {pendingOrders.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>No pending delivery orders</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingOrders.map(order => (
                <div key={order.id} className="border rounded-lg p-4 bg-white">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="font-semibold">#{order.order_number}</span>
                        <Badge>{order.status}</Badge>
                        <Badge variant="outline">{order.payment_method}</Badge>
                      </div>
                      <p className="text-sm text-gray-600">{order.customer_name} — {order.customer_phone}</p>
                      <p className="text-sm text-gray-500">{order.customer_address}</p>
                      <p className="text-sm font-bold text-green-600 mt-1">{currency} {order.total_amount?.toFixed(2)}</p>
                    </div>
                    <div className="w-full md:w-56">
                      <Select onValueChange={(riderId) => handleAssignRider(order.id, riderId)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Assign Rider" />
                        </SelectTrigger>
                        <SelectContent>
                          {activeRiders.filter(r => r.current_status !== 'on_delivery').map(rider => (
                            <SelectItem key={rider.id} value={rider.id}>
                              {rider.name} — {rider.vehicle_type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Rider Cash */}
        <TabsContent value="cash" className="space-y-4">
          {loadingRiders ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : riders.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Bike className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>No riders yet</p>
              <Button className="mt-4" onClick={() => navigate(createPageUrl('DeliveryManagement'))}>
                Manage Riders
              </Button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {riders.map(rider => (
                <RiderCashCard
                  key={rider.id}
                  rider={rider}
                  outstanding={floatByRider[rider.id] || 0}
                  currency={currency}
                  onDeposit={handleDeposit}
                  onSummary={handleSummary}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Completed */}
        <TabsContent value="completed" className="space-y-4">
          {completedDispatches.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <CheckCircle className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>No completed deliveries yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {completedDispatches.map(dispatch => {
                const order = deliveryOrders.find(o => o.id === dispatch.order_id);
                return (
                  <div key={dispatch.id} className="border rounded-lg p-4 bg-green-50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <CheckCircle className="w-5 h-5 text-green-600" />
                        <div>
                          <span className="font-semibold">#{dispatch.order_number}</span>
                          {dispatch.rider_name && <span className="text-sm text-gray-500 ml-2">— {dispatch.rider_name}</span>}
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge className="bg-green-600">Delivered</Badge>
                        {dispatch.cash_collected && (
                          <p className="text-xs text-green-700 mt-1">Cash: {currency} {dispatch.cash_on_delivery_amount?.toFixed(2)}</p>
                        )}
                      </div>
                    </div>
                    {dispatch.actual_delivery_time && (
                      <p className="text-xs text-gray-400 mt-1">
                        {new Date(dispatch.actual_delivery_time).toLocaleString()}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Cash Summary Dialog */}
      <Dialog open={showSummaryDialog} onOpenChange={setShowSummaryDialog}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Cash Records — {selectedRider?.name}</DialogTitle>
            <DialogDescription>All-time, daily, and weekly cash breakdown</DialogDescription>
          </DialogHeader>
          {summaryLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : (
            <CashRecordsTable summary={cashSummary} rider={selectedRider} currency={currency} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}