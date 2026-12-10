import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const REASONS = [
  { value: 'abusive', label: 'Abusive or harassing' },
  { value: 'personal_data', label: 'Contains personal data' },
  { value: 'fraudulent', label: 'Clearly fraudulent / not a real customer' },
  { value: 'other', label: 'Other' },
];

// Report a review for admin review. The review is hidden pending resolution,
// but the vendor cannot delete or hide reviews at will — that is stated in the
// dialog so expectations are set. Reported reviews surface in admin moderation.
export default function ReportReviewDialog({ open, onClose, onConfirm }) {
  const [reason, setReason] = useState('abusive');
  const [note, setNote] = useState('');

  const submit = () => { onConfirm(reason, note); setNote(''); setReason('abusive'); };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this review</DialogTitle>
          <DialogDescription>
            Reported reviews are hidden from your public menu pending admin review. You can’t delete or hide reviews yourself — a review system a vendor can curate is worthless to customers.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block text-sm">Reason</Label>
            <div className="space-y-1.5">
              {REASONS.map((r) => (
                <label key={r.value} className="flex items-center gap-2 text-sm">
                  <input type="radio" checked={reason === r.value} onChange={() => setReason(r.value)} />
                  {r.label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block text-sm">Details (optional)</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Add context for the admin reviewing this." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>Submit report</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}