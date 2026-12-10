import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// Records a manual mid-session movement: paid in, paid out (needs category +
// note), or a drop to safe/bank (optional witness). Drops reduce the drawer
// immediately.
export default function MovementDialog({ open, session, currency, onConfirm, onClose }) {
  const [type, setType] = useState('paid_in');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('petty');
  const [note, setNote] = useState('');
  const [witness, setWitness] = useState('');

  useEffect(() => { if (open) { setType('paid_in'); setAmount(''); setCategory('petty'); setNote(''); setWitness(''); } }, [open]);

  const isPayout = type === 'payout';
  const isDrop = type === 'drop';
  const valid = Number(amount) > 0 && (!isPayout || note.trim());

  const submit = () => {
    if (!valid) return;
    onConfirm({ type, amount: Number(amount), category: isPayout ? category : '', note, witness: isDrop ? witness : '' });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Record movement — {session?.till_name}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="paid_in">Paid in (change / non-sale cash)</SelectItem>
                <SelectItem value="payout">Paid out (supplier / advance / petty)</SelectItem>
                <SelectItem value="drop">Drop to safe / bank</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Amount ({currency})</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </div>
          {isPayout && (
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="supplier">Supplier payment</SelectItem>
                  <SelectItem value="staff_advance">Staff advance</SelectItem>
                  <SelectItem value="petty">Petty expense</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>{isPayout ? 'Note (required)' : 'Note'}</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={isPayout ? 'What was this for?' : 'Optional'} />
          </div>
          {isDrop && (
            <div className="space-y-1.5">
              <Label>Witness (optional)</Label>
              <Input value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="Who witnessed the drop" />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!valid}>Record</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}