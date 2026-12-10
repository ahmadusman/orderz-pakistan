import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Minus, Plus } from 'lucide-react';

// Mirrors ADJUST_REASONS in base44/shared/loyaltyAdmin.ts. The server requires a
// reason on every adjustment; this list is what the vendor picks from.
const REASONS = [
  'Goodwill credit',
  'Correct a mistaken redemption',
  'Missing points from an order',
  'Promotion / campaign',
  'Other',
];

/**
 * Manual points correction for one member. The write is server-authoritative
 * (manageLoyaltyAdmin → adjustMemberPoints): the balance, the ledger row and the
 * member's tier all move together there, so this dialog only collects the intent.
 */
export default function AdjustPointsDialog({ member, open, onOpenChange, vendorId, onDone }) {
  const [direction, setDirection] = useState('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDirection('add');
    setAmount('');
    setReason(REASONS[0]);
    setNote('');
    setError('');
  }, [open, member?.id]);

  const points = Math.abs(Math.trunc(Number(amount) || 0));
  const signed = direction === 'add' ? points : -points;
  const projected = (Number(member?.total_points) || 0) + signed;

  const submit = async () => {
    if (!member?.id || saving) return;
    if (points <= 0) { setError('Enter how many points to adjust.'); return; }
    if (direction === 'remove' && points > (Number(member?.available_points) || 0)) {
      setError(`This member only has ${member?.available_points || 0} points available to remove.`);
      return;
    }
    if (!reason.trim()) { setError('Choose a reason for the adjustment.'); return; }

    setSaving(true);
    setError('');
    const res = await base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'adjust',
      vendor_id: vendorId,
      wallet_id: member.id,
      points_change: signed,
      reason,
      note,
    });
    setSaving(false);

    if (res.data?.error) { setError(res.data.error); return; }
    onOpenChange(false);
    onDone?.(res.data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Adjust points</DialogTitle>
          <DialogDescription>
            {member?.customer_name || 'This member'} · {member?.customer_phone} · balance{' '}
            {member?.total_points || 0}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={direction === 'add' ? 'default' : 'outline'}
              onClick={() => setDirection('add')}
              className={direction === 'add' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
            >
              <Plus className="w-4 h-4 mr-2" />
              Add points
            </Button>
            <Button
              type="button"
              variant={direction === 'remove' ? 'default' : 'outline'}
              onClick={() => setDirection('remove')}
              className={direction === 'remove' ? 'bg-red-600 hover:bg-red-700' : ''}
            >
              <Minus className="w-4 h-4 mr-2" />
              Remove points
            </Button>
          </div>

          <div className="space-y-2">
            <Label>Points</Label>
            <Input
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => { setAmount(e.target.value); setError(''); }}
              placeholder="100"
            />
            {points > 0 && (
              <p className="text-xs text-gray-500">
                New balance: {projected} points
                {direction === 'remove' && ` · ${member?.available_points || 0} available`}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Note (optional)</Label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything worth remembering about this adjustment"
              rows={2}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-3 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button className="flex-1" onClick={submit} disabled={saving || points <= 0}>
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {saving ? 'Saving…' : 'Save adjustment'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}