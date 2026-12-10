import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMoney } from '@/lib/cashCompute';
import { AlertCircle } from 'lucide-react';

// Settle cash a rider returns. Partial settlement is allowed and leaves a
// remaining balance. Optionally write off a shortfall — only with a reason,
// never automatically.
export default function RiderSettleDialog({ open, rider, openSessions, currency, onConfirm, onClose }) {
  const [amount, setAmount] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [note, setNote] = useState('');
  const [writeOff, setWriteOff] = useState('');
  const [writeNote, setWriteNote] = useState('');

  useEffect(() => {
    if (open) {
      setAmount(rider?.outstanding > 0 ? rider.outstanding : '');
      setSessionId(openSessions[0]?.id || '');
      setNote(''); setWriteOff(''); setWriteNote('');
    }
  }, [open, rider, openSessions]);

  const amt = Number(amount) || 0;
  const outstanding = Number(rider?.outstanding) || 0;
  const remaining = outstanding - amt - (Number(writeOff) || 0);
  // A till is only required when one is actually open. With no open session the
  // settlement posts session-less against the business day (the backend allows
  // exactly that case), so the dialog is never a dead end.
  const needsSession = openSessions.length > 0 && amt > 0;
  const valid = amt >= 0 && amt <= outstanding + 0.01 && (!needsSession || sessionId) && (!(Number(writeOff) > 0) || writeNote.trim());

  const submit = () => {
    if (!valid) return;
    onConfirm({ rider_id: rider.id, session_id: sessionId || null, amount_returned: amt, note, write_off_amount: Number(writeOff) || 0, write_off_note: writeNote });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Settle rider — {rider?.name}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Expected</p><p className="font-semibold">{formatMoney(currency, rider?.expected)}</p></div>
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Outstanding</p><p className="font-semibold">{formatMoney(currency, outstanding)}</p></div>
          </div>
          <div className="space-y-1.5">
            <Label>Cash returned ({currency})</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
            <p className="text-xs text-gray-500">After this: {formatMoney(currency, Math.max(0, remaining))} remaining</p>
          </div>
          <div className="space-y-1.5">
            {openSessions.length > 0 ? (
              <>
                <Label>Post to till session</Label>
                <Select value={sessionId} onValueChange={setSessionId}>
                  <SelectTrigger><SelectValue placeholder="Select an open till" /></SelectTrigger>
                  <SelectContent>
                    {openSessions.map((s) => (<SelectItem key={s.id} value={s.id}>{s.till_name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </>
            ) : (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800">
                  No till session is open right now, so there is nothing to select. The returned cash will be recorded against today's business day without a till drawer. Open a till session on the Cash Management screen first if you want it counted into a drawer.
                </p>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Note</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Optional" />
          </div>
          <div className="space-y-1.5 border-t pt-3">
            <Label>Write off shortfall (optional)</Label>
            <Input type="number" value={writeOff} onChange={(e) => setWriteOff(e.target.value)} placeholder="0" />
            {Number(writeOff) > 0 && (
              <Textarea value={writeNote} onChange={(e) => setWriteNote(e.target.value)} rows={2} placeholder="Reason required — this is a loss" />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!valid}>Settle</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}