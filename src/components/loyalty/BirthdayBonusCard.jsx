import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Cake, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// Sets the birthday the monthly bonus run reads. Only the month and day decide
// the bonus, so the copy tells the customer what actually happens.
export default function BirthdayBonusCard({ vendorId, birthday, bonusPoints }) {
  const [value, setValue] = useState(birthday ? String(birthday).slice(0, 10) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  if (!(bonusPoints > 0)) return null;

  const save = async () => {
    if (!value) {
      setError('Pick your birthday.');
      return;
    }
    setSaving(true);
    setError('');
    const res = await base44.functions.invoke('saveLoyaltyBirthday', {
      vendor_id: vendorId,
      birthday: value,
    });
    setSaving(false);

    if (res.data?.error) {
      setError(res.data.error);
      return;
    }
    toast.success(`Saved — you'll get ${bonusPoints} bonus points on your birthday`);
    queryClient.invalidateQueries({ queryKey: ['customer-loyalty-view'] });
  };

  return (
    <Card className="border-2 border-pink-300 bg-pink-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Cake className="w-5 h-5 text-pink-600" />
          Birthday treat
        </CardTitle>
        <CardDescription>
          Get {bonusPoints} bonus points every year on your birthday. Add it once and we'll remember.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex gap-2">
          <Input
            type="date"
            value={value}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => { setValue(e.target.value); setError(''); }}
            disabled={saving}
          />
          <Button onClick={save} disabled={saving} className="bg-pink-600 hover:bg-pink-700">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
          </Button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}