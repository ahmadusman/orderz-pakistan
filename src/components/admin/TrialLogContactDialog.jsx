import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Loader2, Phone, MessageCircle, Mail, ExternalLink, Clock, Ban, PhoneCall } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '@/utils';

export default function TrialLogContactDialog({ account, user, onClose, onSaved }) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState('call');
  const [outcome, setOutcome] = useState('spoke');
  const [note, setNote] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [reason, setReason] = useState('');
  const [showNotInterested, setShowNotInterested] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      await base44.entities.TrialContact.create({
        vendor_id: account.vendor_id, vendor_name: account.store_name,
        channel, outcome, note, follow_up_date: followUp || null,
        actor_id: user.id, actor_name: user.full_name,
      });
      const existing = await base44.entities.TrialAccountState.filter({ vendor_id: account.vendor_id });
      const stateFields = {
        last_contacted_at: new Date().toISOString(),
        last_contact_outcome: outcome,
        next_follow_up_date: followUp || null,
        notes: note ? note : undefined,
        status: outcome === 'not_interested' ? 'not_interested' : (outcome === 'converted' ? 'converted' : 'active'),
      };
      if (existing.length) await base44.entities.TrialAccountState.update(existing[0].id, stateFields);
      else await base44.entities.TrialAccountState.create({ vendor_id: account.vendor_id, vendor_name: account.store_name, status: stateFields.status, ...stateFields });
    },
    onSuccess: () => { toast.success('Contact logged'); qc.invalidateQueries({ queryKey: ['trial-health-list'] }); onSaved(); },
    onError: (e) => toast.error(e.message),
  });

  const markNotInterested = useMutation({
    mutationFn: async () => {
      const existing = await base44.entities.TrialAccountState.filter({ vendor_id: account.vendor_id });
      const fields = { status: 'not_interested', not_interested_reason: reason, last_contacted_at: new Date().toISOString() };
      if (existing.length) await base44.entities.TrialAccountState.update(existing[0].id, fields);
      else await base44.entities.TrialAccountState.create({ vendor_id: account.vendor_id, vendor_name: account.store_name, status: 'not_interested', ...fields });
    },
    onSuccess: () => { toast.success('Marked not interested — removed from call list'); qc.invalidateQueries({ queryKey: ['trial-health-list'] }); onSaved(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><PhoneCall className="w-4 h-4" /> Log contact — {account.store_name}</DialogTitle></DialogHeader>
        {!showNotInterested ? (
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Channel</Label><Select value={channel} onValueChange={setChannel}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="call">Call</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem><SelectItem value="email">Email</SelectItem><SelectItem value="visit">Visit</SelectItem></SelectContent></Select></div>
              <div><Label>Outcome</Label><Select value={outcome} onValueChange={setOutcome}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="no_answer">No answer</SelectItem><SelectItem value="spoke">Spoke</SelectItem><SelectItem value="not_interested">Not interested</SelectItem><SelectItem value="needs_help">Needs help</SelectItem><SelectItem value="converted">Converted</SelectItem><SelectItem value="follow_up">Follow-up</SelectItem></SelectContent></Select></div>
            </div>
            <div><Label>Note</Label><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was said, what they need…" /></div>
            <div><Label>Follow-up date</Label><Input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
              <Button className="flex-1" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</Button>
            </div>
            <button onClick={() => setShowNotInterested(true)} className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1"><Ban className="w-3 h-3" /> Mark account as not interested</button>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <p className="text-sm text-gray-500">This removes <strong>{account.store_name}</strong> from the call list. The reason is recorded for reporting.</p>
            <div><Label>Reason</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are they not interested?" /></div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowNotInterested(false)}>Back</Button>
              <Button variant="destructive" className="flex-1" disabled={markNotInterested.isPending} onClick={() => markNotInterested.mutate()}>{markNotInterested.isPending ? 'Saving…' : 'Remove from list'}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}