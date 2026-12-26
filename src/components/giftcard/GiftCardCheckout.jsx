import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Gift, CheckCircle, AlertCircle, Loader2, Lock } from 'lucide-react';

const PIN_RE = /^\d{4,6}$/;

export default function GiftCardCheckout({ currency, total, vendorId, onApplied, onRemoved }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(false);
  // Balance peek result; once set we move to the PIN step before applying.
  const [balanceInfo, setBalanceInfo] = useState(null);
  const [pinMode, setPinMode] = useState('enter'); // 'enter' | 'setup'
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  // Final applied card (after PIN confirmed, or one-tap from a saved card).
  const [applied, setApplied] = useState(null);
  // Cards the signed-in customer saved to their account — shown for one-tap use.
  const [savedCards, setSavedCards] = useState([]);

  const base44p = () => import('@/api/base44Client').then((m) => m.base44);

  // Load the customer's saved cards for this store (if signed in). Silent — a
  // guest simply gets none.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const base44 = await base44p();
        const res = await base44.functions.invoke('redeemGiftCard', { list_mine: true, vendor_id: vendorId || null }).then((r) => r.data);
        if (alive) setSavedCards(Array.isArray(res?.cards) ? res.cards : []);
      } catch {
        if (alive) setSavedCards([]);
      }
    })();
    return () => { alive = false; };
  }, [vendorId]);

  // A saved card belongs to this account — apply it with one tap, no PIN.
  const applySaved = (c) => {
    const amount = Math.min(c.current_balance, total);
    setApplied({ code: c.code, current_balance: c.current_balance });
    onApplied?.({ code: c.code, amount, card_id: c.card_id, remaining: c.current_balance });
  };

  // Step 1 — check code & balance (also tells us if the card already has a PIN).
  const handleCheck = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const base44 = await base44p();
      const res = await base44.functions
        .invoke('redeemGiftCard', { code: code.trim().toUpperCase(), amount: 0, validate_only: true, vendor_id: vendorId || null })
        .then((r) => r.data);
      if (res?.error) { setError(res.error); return; }
      setBalanceInfo(res);
      setPinMode(res.pin_set ? 'enter' : 'setup');
      setPin(''); setPinConfirm('');
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Failed to verify gift card');
    } finally {
      setLoading(false);
    }
  };

  // Step 2 — set (first use) or enter the PIN; confirmed WITHOUT charging.
  const handleConfirmPin = async () => {
    if (pinMode === 'setup') {
      if (!PIN_RE.test(pin)) { setError('PIN must be 4 to 6 digits'); return; }
      if (pin !== pinConfirm) { setError('The two PINs do not match'); return; }
    } else if (!PIN_RE.test(pin)) {
      setError('Enter the 4 to 6 digit PIN'); return;
    }
    setLoading(true);
    setError(null);
    try {
      const base44 = await base44p();
      const res = await base44.functions
        .invoke('redeemGiftCard', { code: balanceInfo.code, pin_only: true, pin, vendor_id: vendorId || null })
        .then((r) => r.data);
      if (!res?.pin_ok) { setError(res?.error || 'PIN could not be confirmed'); return; }
      const redeemAmount = Math.min(balanceInfo.current_balance, total);
      setApplied({ code: balanceInfo.code, current_balance: balanceInfo.current_balance });
      onApplied?.({ code: balanceInfo.code, amount: redeemAmount, card_id: balanceInfo.card_id, remaining: balanceInfo.current_balance, pin });
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'PIN could not be confirmed');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    setCode(''); setError(null); setBalanceInfo(null); setApplied(null);
    setPin(''); setPinConfirm(''); setExpanded(false);
    onRemoved?.();
  };

  // Applied
  if (applied) {
    const appliedAmount = Math.min(applied.current_balance, total);
    return (
      <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-purple-600" />
            <div>
              <p className="font-medium text-sm text-purple-900">Gift Card Applied</p>
              <p className="text-xs text-purple-600 font-mono">{applied.code}</p>
            </div>
          </div>
          <button onClick={handleRemove} className="text-xs text-red-600 hover:text-red-700 font-medium">
            Remove
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-gray-600">Card Balance: {currency} {applied.current_balance?.toFixed(2)}</span>
          <Badge className="bg-purple-600">-{currency} {appliedAmount.toFixed(2)}</Badge>
        </div>
      </div>
    );
  }

  // PIN step (manual card, after balance confirmed)
  if (balanceInfo) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-700 font-mono">{balanceInfo.code}</span>
          <span className="text-gray-600">Balance: {currency} {balanceInfo.current_balance?.toFixed(2)}</span>
        </div>
        {error && (
          <div className="flex items-center gap-2 p-2 bg-red-50 rounded text-xs text-red-700">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {error}
          </div>
        )}
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-100 space-y-2">
          <Label className="text-sm flex items-center gap-1.5 text-amber-800">
            <Lock className="w-4 h-4" />
            {pinMode === 'setup' ? 'Set a PIN for this card' : 'Enter the gift card PIN'}
          </Label>
          <p className="text-xs text-gray-600">
            {pinMode === 'setup'
              ? 'This card has no PIN yet. Set one now (4–6 digits) — it protects the balance and will be needed every time the card is used.'
              : 'This card is protected by a PIN.'}
          </p>
          <Input
            type="password" inputMode="numeric" value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="PIN (4–6 digits)" className="text-center tracking-widest" maxLength={6}
          />
          {pinMode === 'setup' && (
            <Input
              type="password" inputMode="numeric" value={pinConfirm}
              onChange={e => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Confirm PIN" className="text-center tracking-widest" maxLength={6}
            />
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleRemove} disabled={loading}>Cancel</Button>
          <Button type="button" size="sm" onClick={handleConfirmPin} disabled={loading} className="flex-1 bg-purple-600 hover:bg-purple-700">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : pinMode === 'setup' ? 'Set PIN & Apply' : 'Confirm & Apply'}
          </Button>
        </div>
      </div>
    );
  }

  // Entry: saved cards (auto-shown) + manual code entry
  return (
    <div className="space-y-2">
      {savedCards.length > 0 && (
        <div className="space-y-1.5">
          <Label className="text-sm flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-purple-600" />
            Your gift cards
          </Label>
          {savedCards.map((c) => (
            <button
              key={c.card_id}
              type="button"
              onClick={() => applySaved(c)}
              className="w-full flex items-center justify-between p-3 border border-purple-200 rounded-lg hover:bg-purple-50 transition text-sm"
            >
              <span className="font-mono text-gray-700">•••• {String(c.code).slice(-4)}</span>
              <span className="font-medium text-purple-700">Apply {currency} {Math.min(c.current_balance, total).toFixed(2)}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-2 bg-red-50 rounded text-xs text-red-700">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {error}
        </div>
      )}

      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full flex items-center gap-2 p-3 border border-dashed border-purple-300 rounded-lg text-purple-700 hover:bg-purple-50 transition text-sm font-medium"
        >
          <Gift className="w-4 h-4" />
          {savedCards.length > 0 ? 'Use another gift card' : 'Have a gift card? Apply it here'}
        </button>
      ) : (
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
      )}
    </div>
  );
}