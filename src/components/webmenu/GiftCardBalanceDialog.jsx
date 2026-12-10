import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, Gift } from 'lucide-react';
import { base44 } from '@/api/base44Client';

/**
 * GiftCardBalanceDialog — customer-facing gift card balance check, opened from
 * a footer-nav item whose destination is "Gift cards". Read-only: it calls the
 * existing redeemGiftCard endpoint in its validate-only (balance peek) mode —
 * nothing is moved, nothing is redeemed.
 */
export default function GiftCardBalanceDialog({ open, onOpenChange, vendorId }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const check = async () => {
    const trimmed = code.trim();
    if (!trimmed) { setError('Enter the gift card code.'); return; }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await base44.functions.invoke('redeemGiftCard', {
        code: trimmed,
        validate_only: true,
        vendor_id: vendorId,
      });
      setResult(res.data);
    } catch (e) {
      setError(e?.message || 'That code could not be checked. Please try again.');
    }
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { setResult(null); setError(''); setCode(''); } onOpenChange(v); }}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Gift className="w-5 h-5" />Gift card balance</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Gift card code"
            onKeyDown={(e) => { if (e.key === 'Enter') check(); }}
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          {result && (
            <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-center">
              <p className="text-xs text-green-700">Remaining balance</p>
              <p className="text-xl font-bold text-green-800">
                {result.currency || ''} {Number(result.current_balance || 0).toFixed(2)}
              </p>
            </div>
          )}
          <Button className="w-full" disabled={busy} onClick={check}>
            {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Check balance
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}