import React, { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/cashCompute';
import { denominationsFor, denomTotal } from '@/lib/cashDenominations';
import { AlertTriangle } from 'lucide-react';

// Closes a session: counted cash (with denomination breakdown), variance vs
// expected, and a required note when variance exceeds tolerance. Variance
// colour follows Pass C — warning when short/over within tolerance sense, danger
// when over tolerance. Never auto-adjusts the count to balance.
export default function SessionCloseDialog({ open, session, expected, tolerance, currency, onConfirm, onClose }) {
  const denoms = useMemo(() => denominationsFor(currency), [currency]);
  const [counted, setCounted] = useState('');
  const [breakdown, setBreakdown] = useState({});
  const [closingFloat, setClosingFloat] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) { setCounted(''); setBreakdown({}); setClosingFloat(session?.opening_float || 0); setNote(''); }
  }, [open, session]);

  const countedNum = Number(counted) || 0;
  const variance = countedNum - (Number(expected) || 0);
  const overTolerance = Math.abs(variance) > (Number(tolerance) || 0);
  const requiresNote = overTolerance;
  const denomSum = denomTotal(breakdown);

  const setDenom = (d, n) => setBreakdown((b) => ({ ...b, [d]: Number(n) || 0 }));

  const valid = countedNum >= 0 && (!requiresNote || note.trim());

  const submit = () => {
    if (!valid) return;
    onConfirm({ counted_cash: countedNum, denomination_breakdown: breakdown, variance_note: note, closing_float: Number(closingFloat) || 0 });
  };

  const varianceTone = Math.abs(variance) < 0.01 ? 'text-gray-700'
    : overTolerance ? 'text-red-600 font-semibold' : 'text-amber-600';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Close session — {session?.till_name}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Expected</p><p className="font-semibold">{formatMoney(currency, expected)}</p></div>
            <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Tolerance</p><p className="font-semibold">±{formatMoney(currency, tolerance)}</p></div>
          </div>
          <div className="space-y-1.5">
            <Label>Counted cash ({currency})</Label>
            <Input type="number" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label>Denomination breakdown (optional)</Label>
            <div className="grid grid-cols-2 gap-2">
              {denoms.map((d) => (
                <div key={d} className="flex items-center gap-2">
                  <span className="w-16 text-xs text-gray-500">{formatMoney(currency, d)}</span>
                  <Input type="number" min="0" placeholder="0" value={breakdown[d] || ''} onChange={(e) => setDenom(d, e.target.value)} />
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500">Breakdown total: {formatMoney(currency, denomSum)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg p-3 border border-gray-200"><p className="text-xs text-gray-500">Variance</p><p className={varianceTone}>{formatMoney(currency, variance)}{Math.abs(variance) >= 0.01 ? (variance > 0 ? ' (over)' : ' (short)') : ''}</p></div>
            <div className="space-y-1.5">
              <Label>Closing float (left in drawer)</Label>
              <Input type="number" value={closingFloat} onChange={(e) => setClosingFloat(e.target.value)} />
            </div>
          </div>
          {requiresNote && (
            <div className="space-y-1.5">
              <Label className="text-red-600 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> Variance note (required)</Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Explain the cash difference" />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!valid}>Close & freeze</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}