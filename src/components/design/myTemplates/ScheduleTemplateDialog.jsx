import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { inputToUtcIso, toInputValue } from '@/lib/vendorTime';

// Times are typed and shown in the STORE's vendor_timezone, not the browser's,
// and converted to a UTC instant only when they are submitted.
export default function ScheduleTemplateDialog({
  open,
  template,
  templates = [],
  vendorTimezone = 'UTC',
  onOpenChange,
  onSchedule,
  saving,
}) {
  const [applyAt, setApplyAt] = useState('');
  const [recurrence, setRecurrence] = useState('none');
  const [revertId, setRevertId] = useState('');
  const [revertAt, setRevertAt] = useState('');

  useEffect(() => {
    if (!open) return;
    setApplyAt(toInputValue(new Date(Date.now() + 60 * 60 * 1000), vendorTimezone));
    setRecurrence('none');
    setRevertId('');
    setRevertAt('');
  }, [open, template, vendorTimezone]);

  const others = templates.filter((t) => t.id !== template?.id);

  const submit = (e) => {
    e.preventDefault();
    if (!applyAt) return;
    onSchedule({
      apply_at: inputToUtcIso(applyAt, vendorTimezone),
      recurrence,
      revert_template_id: revertId,
      revert_at: revertId && revertAt ? inputToUtcIso(revertAt, vendorTimezone) : '',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Schedule “{template?.name}”</DialogTitle>
          <DialogDescription>Applies to every store in your group when the time comes — nobody has to be online.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="apply-at">Go live on</Label>
            <Input id="apply-at" type="datetime-local" value={applyAt} onChange={(e) => setApplyAt(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Repeat</Label>
            <Select value={recurrence} onValueChange={setRecurrence}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Once</SelectItem>
                <SelectItem value="yearly">Every year (same date)</SelectItem>
              </SelectContent>
            </Select>
            {recurrence === 'yearly' && (
              <p className="text-xs text-muted-foreground">Good for Ramadan, Eid and Christmas looks that come back each year.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Switch back to (optional)</Label>
            <Select value={revertId || 'none'} onValueChange={(v) => setRevertId(v === 'none' ? '' : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Don’t switch back</SelectItem>
                {others.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {revertId && (
            <div className="space-y-1.5">
              <Label htmlFor="revert-at">Switch back on</Label>
              <Input id="revert-at" type="datetime-local" value={revertAt} onChange={(e) => setRevertAt(e.target.value)} />
            </div>
          )}

          <p className="text-xs text-muted-foreground">Times are in your store’s timezone ({vendorTimezone}).</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || !applyAt || (!!revertId && !revertAt)}>
              {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}