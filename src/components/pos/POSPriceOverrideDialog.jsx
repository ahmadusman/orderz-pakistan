import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { orderErrorMessage } from '@/lib/orderErrorMessage';
import PinPad from './PinPad';
import { ShieldAlert, CheckCircle2, PencilLine } from 'lucide-react';

// Cashier-facing price override for one cart line. Three gates before the
// adjustment lands:
//   1. a new unit price (must differ from the current one),
//   2. a reason — required, stored on the POSPriceOverride audit record,
//   3. a manager PIN (role 'manager' or the edit-orders permission), verified
//      server-side via verify_override_pin. Checkout re-verifies the same PIN,
//      so this dialog is UX, not the security boundary.
// Offline the control is unavailable: the PIN cannot be verified without a
// connection, and a queued offline sale is re-priced from the stored menu.
export default function POSPriceOverrideDialog({
  line,
  currency = '$',
  terminalToken,
  offline = false,
  onApply,
  onClose,
}) {
  const [priceInput, setPriceInput] = useState(line.price.toFixed(2));
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [approver, setApprover] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const newPrice = Number(priceInput);
  const priceValid =
    Number.isFinite(newPrice) && newPrice >= 0 && Math.abs(newPrice - line.price) > 0.001;
  const reasonValid = reason.trim().length > 0;
  const delta = priceValid ? Math.round((newPrice - line.price) * 100) / 100 : 0;

  const verifyPin = async () => {
    if (!pin) return;
    setVerifying(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'verify_override_pin',
        terminal_token: terminalToken,
        pin,
      });
      if (res.data?.success) {
        setApprover({ id: res.data.staff_id, name: res.data.staff_name });
      } else {
        setApprover(null);
        toast.error(orderErrorMessage(res, 'PIN rejected'));
      }
    } catch (e) {
      setApprover(null);
      toast.error(e?.message || 'PIN could not be verified');
    } finally {
      setVerifying(false);
    }
  };

  const canApply = !offline && priceValid && reasonValid && approver;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            Adjust line price
          </DialogTitle>
          <DialogDescription>
            {line.name} — currently {currency} {line.price.toFixed(2)} × {line.quantity}. The
            change is recorded, with your reason, on the price-override report.
          </DialogDescription>
        </DialogHeader>

        {offline ? (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
            Price overrides need a connection — the manager PIN must be verified before a sale
            can be adjusted. Ring the line at menu price and adjust it once you are back online.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="ov-price">New unit price ({currency})</Label>
              <Input
                id="ov-price"
                type="number"
                min="0"
                step="0.01"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
              />
              {priceValid && (
                <p className={`text-xs ${delta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {delta >= 0 ? 'Priced up' : 'Priced down'} by {currency}{' '}
                  {Math.abs(delta).toFixed(2)} per unit — new line total {currency}{' '}
                  {(Math.round(newPrice * line.quantity * 100) / 100).toFixed(2)}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="ov-reason">Reason (required)</Label>
              <Input
                id="ov-reason"
                placeholder="e.g. Staff meal, damaged packaging, price match"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Manager PIN approval</Label>
              <div className="flex items-center justify-center min-h-[24px] text-lg tracking-[0.4em]">
                {pin ? (
                  '•'.repeat(pin.length)
                ) : (
                  <span className="text-xs tracking-normal text-gray-400">
                    Enter a manager PIN on the pad
                  </span>
                )}
              </div>
              <PinPad
                onDigit={(d) => {
                  if (approver) return;
                  setPin((p) => (p.length < 8 ? p + d : p));
                }}
                onDelete={() => {
                  setPin((p) => p.slice(0, -1));
                  setApprover(null);
                }}
                onSubmit={verifyPin}
                submitDisabled={!pin || verifying || !!approver}
              />
              {approver ? (
                <p className="flex items-center gap-1.5 text-sm text-green-700">
                  <CheckCircle2 className="w-4 h-4" /> Approved by {approver.name}
                </p>
              ) : (
                <p className="text-xs text-gray-500">
                  A manager PIN (or a staff member with the edit-orders permission) is required.
                  The PIN is checked again when the sale completes.
                </p>
              )}
            </div>

            {!canApply && (
              <p className="text-xs text-gray-400 -mt-1">
                Approval alone doesn't change the price — a new price, a reason and the PIN approval are all needed before Apply unlocks.
              </p>
            )}

            <Button
              className="w-full"
              disabled={!canApply}
              onClick={() =>
                onApply({
                  price: Math.round(newPrice * 100) / 100,
                  reason: reason.trim(),
                  pin,
                  staffName: approver.name,
                })
              }
            >
              <PencilLine className="w-4 h-4 mr-1" />
              Apply adjustment
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}