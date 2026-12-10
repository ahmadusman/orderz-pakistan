import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Gift, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export default function GiftCardCheckout({ currency, total, vendorId, onApplied, onRemoved }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const handleCheck = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const { base44 } = await import('@/api/base44Client');
      // Balance check goes through the backend (redeemGiftCard with
      // validate_only) — gift card records are vendor-private, so a customer
      // session must never read them directly.
      const res = await base44.functions
        // vendor_id scopes the balance check to the issuing vendor (or its
        // franchise) server-side — codes from other stores return not-found.
        .invoke('redeemGiftCard', { code: code.trim().toUpperCase(), amount: 0, validate_only: true, vendor_id: vendorId || null })
        .then((r) => r.data);
      if (res?.error) {
        setError(res.error);
        return;
      }
      setResult(res);
      const redeemAmount = Math.min(res.current_balance, total);
      onApplied?.({ code: res.code, amount: redeemAmount, card_id: res.card_id, remaining: res.current_balance });
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Failed to verify gift card');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    setCode('');
    setResult(null);
    setError(null);
    onRemoved?.();
  };

  if (!expanded && !result) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="w-full flex items-center gap-2 p-3 border border-dashed border-purple-300 rounded-lg text-purple-700 hover:bg-purple-50 transition text-sm font-medium"
      >
        <Gift className="w-4 h-4" />
        Have a gift card? Apply it here
      </button>
    );
  }

  if (result) {
    const appliedAmount = Math.min(result.current_balance, total);
    return (
      <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-purple-600" />
            <div>
              <p className="font-medium text-sm text-purple-900">Gift Card Applied</p>
              <p className="text-xs text-purple-600 font-mono">{result.code}</p>
            </div>
          </div>
          <button onClick={handleRemove} className="text-xs text-red-600 hover:text-red-700 font-medium">
            Remove
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-gray-600">Card Balance: {currency} {result.current_balance?.toFixed(2)}</span>
          <Badge className="bg-purple-600">-{currency} {appliedAmount.toFixed(2)}</Badge>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label className="text-sm flex items-center gap-1.5">
        <Gift className="w-4 h-4 text-purple-600" />
        Gift Card Code
      </Label>
      {error && (
        <div className="flex items-center gap-2 p-2 bg-red-50 rounded text-xs text-red-700">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {error}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={e => setCode(e.target.value.toUpperCase())}
          placeholder="ABCD-EFGH-JKLM"
          className="font-mono uppercase tracking-wider text-center"
          maxLength={14}
        />
        <Button type="button" onClick={handleCheck} disabled={loading || !code.trim()} size="sm" variant="outline">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
        </Button>
      </div>
    </div>
  );
}