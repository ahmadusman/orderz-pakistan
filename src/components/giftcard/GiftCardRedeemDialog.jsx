import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Ticket, CheckCircle, AlertCircle, Lock } from 'lucide-react';

const PIN_RE = /^\d{4,6}$/;

export default function GiftCardRedeemDialog({ open, onClose, currency, onRedeemed }) {
  const [code, setCode] = useState('');
  const [amount, setAmount] = useState('');
  const [orderId, setOrderId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  // PIN flow: 'none' until the server tells us this card needs one, then
  // 'enter' (card already has a PIN) or 'setup' (first use — set one now).
  const [pinMode, setPinMode] = useState('none');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');

  const handleRedeem = async () => {
    if (!code.trim()) { setError('Please enter a gift card code'); return; }
    if (!amount || parseFloat(amount) <= 0) { setError('Please enter a valid amount'); return; }

    if (pinMode === 'setup') {
      if (!PIN_RE.test(pin)) { setError('PIN must be 4 to 6 digits'); return; }
      if (pin !== pinConfirm) { setError('The two PINs do not match'); return; }
    }
    if (pinMode === 'enter' && !PIN_RE.test(pin)) { setError('Enter the 4 to 6 digit PIN'); return; }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const { base44 } = await import('@/api/base44Client');
      const response = await base44.functions.invoke('redeemGiftCard', {
        code: code.trim().toUpperCase(),
        amount: parseFloat(amount),
        order_id: orderId || null,
        order_number: orderId || null,
        customer_name: customerName,
        notes,
        pin: pinMode === 'none' ? undefined : pin,
      });
      setResult(response.data);
      onRedeemed?.();
    } catch (err) {
      const data = err?.response?.data || {};
      if (data.needs_pin_setup) {
        setPinMode('setup');
        setError('This card has no PIN yet. Ask the customer to set one to redeem.');
      } else if (data.needs_pin) {
        setPinMode('enter');
        setError('This card is PIN-protected. Enter the PIN to redeem.');
      } else {
        // pin_wrong / pin_locked / anything else — show the message, stay put.
        setError(data.error || 'Failed to redeem gift card');
        if (data.pin_wrong) { setPin(''); }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setCode(''); setAmount(''); setOrderId(''); setCustomerName(''); setNotes('');
    setResult(null); setError(null);
    setPinMode('none'); setPin(''); setPinConfirm('');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-green-600" />
            Redeem Gift Card
          </DialogTitle>
          <DialogDescription>Process a gift card payment at this branch</DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4 text-center py-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-10 h-10 text-green-600" />
            </div>
            <div>
              <p className="text-lg font-semibold text-green-700">
                {currency} {result.redeemed_amount?.toFixed(2)} Redeemed
              </p>
              <p className="text-sm text-gray-500 mt-1">Code: {result.code}</p>
              <p className="text-sm text-gray-600 mt-2">
                Remaining Balance: <span className="font-semibold">{result.currency} {result.remaining_balance?.toFixed(2)}</span>
              </p>
              <Badge className={`mt-2 ${result.status === 'used' ? 'bg-gray-500' : 'bg-green-500'}`}>
                {result.status === 'used' ? 'Fully Used' : 'Active'}
              </Badge>
            </div>
            <Button onClick={handleClose} className="w-full">Done</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 rounded-lg text-sm text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Gift Card Code *</Label>
              <Input
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="ABCD-EFGH-JKLM"
                className="font-mono uppercase tracking-wider text-center text-lg"
                maxLength={14}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Redemption Amount ({currency}) *</Label>
              <Input
                type="number"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="e.g. 25"
                min="0"
                step="0.01"
              />
            </div>

            {/* ── PIN step — appears once the server asks for it ── */}
            {pinMode !== 'none' && (
              <div className="space-y-2 p-3 rounded-lg bg-amber-50 border border-amber-100">
                <Label className="flex items-center gap-1.5 text-amber-800">
                  <Lock className="w-4 h-4" />
                  {pinMode === 'setup' ? 'Set a PIN for this card' : 'Enter gift card PIN'}
                </Label>
                <p className="text-xs text-gray-600">
                  {pinMode === 'setup'
                    ? 'This card has no PIN yet. The customer sets one now (4–6 digits); it will be required every time the card is used.'
                    : 'This card is protected by a PIN the customer set. Ask the customer to enter it.'}
                </p>
                <Input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="PIN (4–6 digits)"
                  className="text-center text-lg tracking-widest"
                  maxLength={6}
                />
                {pinMode === 'setup' && (
                  <Input
                    type="password"
                    inputMode="numeric"
                    value={pinConfirm}
                    onChange={e => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Confirm PIN"
                    className="text-center text-lg tracking-widest"
                    maxLength={6}
                  />
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Order # (optional)</Label>
              <Input
                value={orderId}
                onChange={e => setOrderId(e.target.value)}
                placeholder="Link to an order"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Customer Name (optional)</Label>
              <Input
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Customer name"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Any notes..."
                rows={2}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>Cancel</Button>
              <Button onClick={handleRedeem} disabled={loading} className="bg-green-600 hover:bg-green-700">
                {loading
                  ? 'Processing...'
                  : pinMode === 'setup'
                    ? 'Set PIN & Redeem'
                    : pinMode === 'enter'
                      ? 'Confirm PIN & Redeem'
                      : 'Redeem'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}