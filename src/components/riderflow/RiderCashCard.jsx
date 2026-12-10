import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Wallet, Banknote, TrendingUp, Bike, User } from 'lucide-react';

export default function RiderCashCard({ rider, outstanding, currency, onDeposit, onSummary }) {
  const [showDeposit, setShowDeposit] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [loading, setLoading] = useState(false);

  // Derived float (orders − settlements − write-offs), passed by the page —
  // the legacy cash_in_hand counter is not a source of truth.
  const cashInHand = Number(outstanding ?? rider.cash_in_hand ?? 0);
  const totalCollected = rider.total_cash_collected || 0;
  const totalDeposited = rider.total_cash_deposited || 0;

  const handleDeposit = async () => {
    const amt = parseFloat(depositAmount) || 0;
    if (amt <= 0) return;
    setLoading(true);
    await onDeposit(rider.id, amt);
    setLoading(false);
    setShowDeposit(false);
    setDepositAmount('');
  };

  const statusColors = {
    available: 'bg-green-100 text-green-700',
    on_delivery: 'bg-amber-100 text-amber-700',
    offline: 'bg-gray-100 text-gray-500',
  };

  return (
    <Card className={!rider.is_active ? 'opacity-60' : ''}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
              <User className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">{rider.name}</h3>
              <p className="text-xs text-gray-400">{rider.phone}</p>
            </div>
          </div>
          <Badge className={statusColors[rider.current_status] || statusColors.available}>
            {rider.current_status?.replace('_', ' ') || 'available'}
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className={`rounded-lg p-2 ${cashInHand > 0 ? 'bg-amber-50' : 'bg-gray-50'}`}>
            <Wallet className="w-4 h-4 mx-auto text-amber-600 mb-1" />
            <p className="text-xs text-gray-500">In Hand</p>
            <p className="text-sm font-bold text-amber-700">{currency} {cashInHand.toFixed(2)}</p>
          </div>
          <div className="rounded-lg p-2 bg-green-50">
            <TrendingUp className="w-4 h-4 mx-auto text-green-600 mb-1" />
            <p className="text-xs text-gray-500">Collected</p>
            <p className="text-sm font-bold text-green-700">{currency} {totalCollected.toFixed(2)}</p>
          </div>
          <div className="rounded-lg p-2 bg-teal-50">
            <Banknote className="w-4 h-4 mx-auto text-teal-600 mb-1" />
            <p className="text-xs text-gray-500">Deposited</p>
            <p className="text-sm font-bold text-teal-700">{currency} {totalDeposited.toFixed(2)}</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <Bike className="w-3 h-3" />
            {rider.total_deliveries || 0} deliveries
          </span>
          {rider.last_deposit_date && (
            <span>Last deposit: {new Date(rider.last_deposit_date).toLocaleDateString()}</span>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            className="flex-1 bg-teal-600 hover:bg-teal-700"
            disabled={cashInHand <= 0 || loading}
            onClick={() => { setDepositAmount(cashInHand.toFixed(2)); setShowDeposit(true); }}
          >
            <Banknote className="w-4 h-4 mr-1" />
            Deposit Cash
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onSummary(rider)}
          >
            Records
          </Button>
        </div>
      </CardContent>

      {/* Deposit Dialog */}
      <Dialog open={showDeposit} onOpenChange={setShowDeposit}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deposit Cash — {rider.name}</DialogTitle>
            <DialogDescription>
              Record cash deposited back to the restaurant. Cash in hand will reset to zero.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-amber-50 rounded-lg p-3 text-center">
              <p className="text-xs text-gray-500">Current Cash In Hand</p>
              <p className="text-2xl font-bold text-amber-700">{currency} {cashInHand.toFixed(2)}</p>
            </div>
            <div className="space-y-2">
              <Label>Deposit Amount</Label>
              <Input
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="0.00"
              />
              <p className="text-xs text-gray-400">
                Entering more than cash in hand will only deposit the available amount.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowDeposit(false)}>
                Cancel
              </Button>
              <Button
                className="flex-1 bg-teal-600 hover:bg-teal-700"
                disabled={loading || !parseFloat(depositAmount)}
                onClick={handleDeposit}
              >
                {loading ? 'Processing...' : 'Confirm Deposit'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}