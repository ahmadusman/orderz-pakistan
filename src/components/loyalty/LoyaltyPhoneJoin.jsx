import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertCircle, Phone } from 'lucide-react';

// Join form for a signed-in customer whose account has no phone yet. The card
// is keyed to a phone number, so without one they would land on an empty page.
// The number typed here is used by the server to CREATE their own wallet only.
export default function LoyaltyPhoneJoin({ onJoin, claimedElsewhere, busy }) {
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (saving || busy) return;
    if (phone.replace(/[^0-9]/g, '').length < 7) {
      setError('Enter a phone number with at least 7 digits.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onJoin(phone.trim());
    } catch (err) {
      setError(err?.message || 'Could not join right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 max-w-sm mx-auto text-left">
      <p className="text-purple-100 text-sm text-center">
        Add your phone to join the rewards program.
      </p>
      <div className="flex gap-2">
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="Phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="bg-white text-gray-900"
        />
        <Button
          type="submit"
          disabled={saving || busy || !phone.trim()}
          className="bg-white text-purple-700 hover:bg-purple-50 shrink-0"
        >
          <Phone className="w-4 h-4 mr-1" />
          {saving || busy ? 'Joining…' : 'Join'}
        </Button>
      </div>
      {(error || claimedElsewhere) && (
        <p className="text-xs text-amber-100 flex items-start gap-1">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          {error || 'That number is already linked to a different loyalty account. Please use another number.'}
        </p>
      )}
    </form>
  );
}