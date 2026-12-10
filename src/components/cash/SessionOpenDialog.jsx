import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/cashCompute';

// Opens a till session. The opening float defaults to the previous session's
// closing float; editing it is allowed but flagged with a note so the change
// is never silent.
export default function SessionOpenDialog({ open, till, prevClosingFloat = 0, currency, onConfirm, onClose }) {
  const [opening, setOpening] = useState('');
  const [note, setNote] = useState('');
  const changed = opening !== '' && Number(opening) !== Number(prevClosingFloat);

  useEffect(() => {
    if (open) { setOpening(prevClosingFloat || 0); setNote(''); }
  }, [open, prevClosingFloat]);

  const submit = () => {
    onConfirm({ opening_float: Number(opening) || 0, note: changed ? (note || 'Opening float changed from previous close') : note });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Open session — {till?.name}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Opening float</Label>
            <Input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} autoFocus />
            <p className="text-xs text-gray-500">Previous closing float: {formatMoney(currency, prevClosingFloat)}</p>
            {changed && (
              <Textarea placeholder="Note why the opening float differs from the last close" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>Open session</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}