import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { UserPlus, CheckCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// Enter a friend's referral code. The code is only LINKED here — both bonuses
// are paid on this customer's first qualifying order (server-side settlement),
// so the copy never promises points before that order exists.
export default function ReferralCodeEntry({ vendorId, bonusPoints }) {
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  if (!(bonusPoints > 0)) return null;

  const submit = async () => {
    const value = code.trim();
    if (!value) {
      setError('Enter a referral code.');
      return;
    }
    setSaving(true);
    setError('');
    const res = await base44.functions.invoke('acceptReferral', {
      vendor_id: vendorId,
      referral_code: value,
    });
    setSaving(false);

    if (res.data?.error) {
      setError(res.data.error);
      return;
    }
    setCode('');
    toast.success(`Referral linked — ${bonusPoints} bonus points land with your first order`);
    queryClient.invalidateQueries({ queryKey: ['customer-loyalty-view'] });
  };

  return (
    <Card className="border-2 border-emerald-300 bg-emerald-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-emerald-600" />
          Were you referred?
        </CardTitle>
        <CardDescription>
          Enter a friend's code. When your first order is placed, you both get {bonusPoints} bonus points.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex gap-2">
          <Input
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(''); }}
            placeholder="REF123ABC"
            className="font-mono uppercase"
            disabled={saving}
          />
          <Button onClick={submit} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
          </Button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}

export function ReferralLinkedCard({ bonusPoints }) {
  return (
    <Card className="border-2 border-emerald-300 bg-emerald-50">
      <CardContent className="flex items-start gap-3 pt-6">
        <CheckCircle className="w-5 h-5 text-emerald-600 mt-0.5" />
        <div>
          <p className="font-semibold text-emerald-900">Referral linked</p>
          <p className="text-sm text-emerald-800">
            Your {bonusPoints > 0 ? `${bonusPoints} bonus points` : 'referral bonus'} and your friend's arrive when you place your first order.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}