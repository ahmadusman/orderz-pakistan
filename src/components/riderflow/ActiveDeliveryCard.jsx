import { confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Truck, MapPin, User, Phone, DollarSign, Package, CheckCircle, Clock } from 'lucide-react';

const STATUS_CONFIG = {
  driver_assigned: { label: 'Assigned', color: 'bg-blue-100 text-blue-700', icon: User },
  picked_up: { label: 'Picked Up', color: 'bg-amber-100 text-amber-700', icon: Package },
  in_transit: { label: 'In Transit', color: 'bg-purple-100 text-purple-700', icon: Truck },
  delivered: { label: 'Delivered', color: 'bg-green-100 text-green-700', icon: CheckCircle },
  cancelled: { label: 'Cancelled', color: 'bg-red-100 text-red-700', icon: Clock },
};

export default function ActiveDeliveryCard({ dispatch, order, onAction, currency }) {
  const [showCashInput, setShowCashInput] = useState(false);
  const [cashAmount, setCashAmount] = useState(order?.total_amount?.toString() || '');
  const [shortfallReason, setShortfallReason] = useState('');
  const [loading, setLoading] = useState(false);

  const total = Number(order?.total_amount) || 0;
  const enteredAmount = parseFloat(cashAmount) || 0;
  // A short collection (some cash, less than the total) requires a reason —
  // the server refuses the collection without one, and the gap is recorded
  // against the customer's order, never against the rider.
  const isShort = enteredAmount > 0 && enteredAmount < total - 0.005;

  const statusInfo = STATUS_CONFIG[dispatch.status] || STATUS_CONFIG.driver_assigned;
  const StatusIcon = statusInfo.icon;

  const handleAction = async (action, extra = {}) => {
    setLoading(true);
    await onAction(action, { dispatch_id: dispatch.id, ...extra });
    setLoading(false);
    setShowCashInput(false);
    setShortfallReason('');
  };

  const handleDeliver = () => {
    if (showCashInput) {
      if (isShort && !shortfallReason.trim()) return;
      handleAction('mark_delivered', {
        cash_collected: enteredAmount > 0,
        cash_amount: enteredAmount,
        ...(isShort ? { shortfall_reason: shortfallReason.trim() } : {}),
      });
    } else {
      setShowCashInput(true);
    }
  };

  return (
    <Card className={`border-l-4 ${dispatch.status === 'delivered' ? 'border-l-green-500 opacity-75' : dispatch.status === 'picked_up' ? 'border-l-amber-500' : 'border-l-blue-500'}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StatusIcon className="w-4 h-4 text-gray-500" />
            <span className="font-semibold">#{dispatch.order_number}</span>
          </div>
          <Badge className={statusInfo.color}>{statusInfo.label}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-gray-400" />
            <span className="truncate">{dispatch.customer_name || order?.customer_name || 'N/A'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-gray-400" />
            <span className="truncate">{dispatch.customer_phone || order?.customer_phone || 'N/A'}</span>
          </div>
          {dispatch.rider_name && (
            <div className="flex items-center gap-2 col-span-2">
              <Truck className="w-4 h-4 text-gray-400" />
              <span className="font-medium">{dispatch.rider_name}</span>
            </div>
          )}
          {dispatch.dropoff_address && (
            <div className="flex items-center gap-2 col-span-2">
              <MapPin className="w-4 h-4 text-gray-400" />
              <span className="text-gray-600 truncate">{dispatch.dropoff_address}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-500">
            Order Total: <span className="font-bold text-gray-700">{currency} {(order?.total_amount || 0).toFixed(2)}</span>
          </span>
          <span className="text-gray-500">
            Payment: <span className="font-medium">{order?.payment_method || 'N/A'}</span>
          </span>
        </div>

        {dispatch.actual_pickup_time && (
          <div className="text-xs text-gray-400">
            Picked up: {new Date(dispatch.actual_pickup_time).toLocaleTimeString()}
          </div>
        )}
        {dispatch.actual_delivery_time && (
          <div className="text-xs text-gray-400">
            Delivered: {new Date(dispatch.actual_delivery_time).toLocaleTimeString()}
          </div>
        )}

        {/* Action buttons */}
        {dispatch.status !== 'delivered' && dispatch.status !== 'cancelled' && (
          <div className="pt-2 border-t space-y-2">
            {showCashInput && dispatch.status !== 'picked_up' && (
              <div className="bg-amber-50 rounded-lg p-3 space-y-2">
                <Label className="text-xs">Cash Collected from Customer?</Label>
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-green-600" />
                  <Input
                    type="number"
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value)}
                    placeholder="0.00"
                    className="h-8"
                  />
                  <span className="text-xs text-gray-400">or 0 for prepaid</span>
                </div>
                {isShort && (
                  <div className="space-y-1">
                    <Label className="text-xs text-red-700">
                      Short collection — {currency} {(total - enteredAmount).toFixed(2)} short. A reason is required.
                    </Label>
                    <Input
                      value={shortfallReason}
                      onChange={(e) => setShortfallReason(e.target.value)}
                      placeholder="e.g. customer short of cash"
                      className="h-8"
                    />
                    <p className="text-[11px] text-gray-500">
                      The gap is recorded against the customer's order — never against the rider.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {dispatch.status === 'driver_assigned' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  disabled={loading}
                  onClick={() => handleAction('mark_picked_up')}
                >
                  <Package className="w-4 h-4 mr-1" />
                  Mark Picked Up
                </Button>
              )}
              {(dispatch.status === 'picked_up' || dispatch.status === 'in_transit' || dispatch.status === 'driver_assigned') && (
                <Button
                  size="sm"
                  className="flex-1 bg-green-600 hover:bg-green-700"
                  disabled={loading || (showCashInput && isShort && !shortfallReason.trim())}
                  onClick={handleDeliver}
                >
                  <CheckCircle className="w-4 h-4 mr-1" />
                  {showCashInput ? 'Confirm Delivery' : 'Mark Delivered'}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="text-red-600"
                disabled={loading}
                onClick={async () => {
                  if (await confirmDialog({ title: 'Delete?', body: 'Cancel this delivery? Order will return to confirmed.', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
                    handleAction('cancel_dispatch', { reason: 'Cancelled by vendor' });
                  }
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}