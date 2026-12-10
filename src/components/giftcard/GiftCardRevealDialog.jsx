import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PinPad from '@/components/pos/PinPad';
import { base44 } from '@/api/base44Client';

// Manager-authorized reveal of a gift card code. The PIN is verified and the
// reveal audit-logged server-side (revealGiftCardCode) — the full code never
// reaches the screen without a StaffActivityLog entry recording who and when.
export default function GiftCardRevealDialog({ card, open, onClose, onRevealed }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const close = () => {
    setPin('');
    setError('');
    onClose();
  };

  const submit = async () => {
    if (pin.length !== 4 || pending) return;
    setPending(true);
    setError('');
    try {
      const res = await base44.functions
        .invoke('revealGiftCardCode', {
          gift_card_id: card.id,
          manager_pin: pin,
        })
        .then((r) => r.data);
      if (res?.error) {
        setError(res.error);
        setPin('');
      } else {
        onRevealed(card.id, res.code);
        setPin('');
        onClose();
      }
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || 'Reveal failed';
      setError(msg);
      setPin('');
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open && !!card} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Reveal Card Code</DialogTitle>
          <DialogDescription>
            Enter a manager PIN — every reveal is logged with the manager's name and the time.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {card && (
            <div className="text-center">
              <p className="text-xs text-gray-500">Card</p>
              <p className="font-mono font-bold">•••••••• {card.code?.slice(-4)}</p>
              <p className="text-xs text-gray-500 mt-1">{card.customer_name || 'No customer name'}</p>
            </div>
          )}
          <div className="text-center font-mono tracking-[0.5em] text-lg min-h-[28px]">
            {'•'.repeat(pin.length)}
          </div>
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          <PinPad
            onDigit={(d) => setPin((p) => (p.length < 4 ? p + d : p))}
            onDelete={() => setPin((p) => p.slice(0, -1))}
            onSubmit={submit}
            submitDisabled={pin.length !== 4 || pending}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}