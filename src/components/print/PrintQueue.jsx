import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { RotateCcw, Trash2, Printer, Clock } from 'lucide-react';
import { retryJob, clearJobs, printDoc } from '@/lib/thermalPrint';

const STATUS_TONE = {
  pending: 'bg-amber-100 text-amber-700',
  printing: 'bg-blue-100 text-blue-700',
  succeeded: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

const TYPE_LABEL = { kitchen: 'Kitchen', receipt: 'Receipt', rider: 'Rider' };

export default function PrintQueue({ user }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('active');
  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['print-jobs', user?.id, filter],
    queryFn: () => base44.entities.PrintJob.filter(
      filter === 'failed' ? { vendor_id: user.id, status: 'failed' } : { vendor_id: user.id },
      '-created_date', 60
    ),
    enabled: !!user?.id, staleTime: 15 * 1000, ...visibilityPollOptions(30 * 1000),
  });

  const shown = filter === 'active'
    ? jobs.filter((j) => ['pending', 'printing', 'failed'].includes(j.status))
    : jobs;

  const handleRetry = async (id) => { try { await retryJob(id); toast.success('Requeued'); qc.invalidateQueries({ queryKey: ['print-jobs'] }); } catch (e) { toast.error(e.message); } };
  const handleBrowser = async (job) => {
    if (!job.layout) return toast.error('No layout stored for this job');
    printDoc(job.layout);
    await base44.entities.PrintJob.update(job.id, { status: 'succeeded', completed_at: new Date().toISOString() });
    qc.invalidateQueries({ queryKey: ['print-jobs'] });
  };
  const handleClear = async () => {
    if (!confirm('Clear failed and completed jobs? Pending jobs are kept.')) return;
    try { await clearJobs('failed'); await clearJobs('succeeded'); toast.success('Cleared'); qc.invalidateQueries({ queryKey: ['print-jobs'] }); } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Button size="sm" variant={filter === 'active' ? 'default' : 'outline'} onClick={() => setFilter('active')}>Active</Button>
          <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All recent</Button>
        </div>
        <Button size="sm" variant="ghost" onClick={handleClear}><Trash2 className="w-4 h-4 mr-1" />Clear</Button>
      </div>

      {isLoading && <p className="text-sm text-gray-500">Loading…</p>}
      {!isLoading && shown.length === 0 && <p className="text-sm text-gray-500 py-8 text-center">No print jobs.</p>}

      <div className="divide-y divide-gray-100 border rounded-lg">
        {shown.map((j) => (
          <div key={j.id} className="flex items-center gap-3 px-3 py-2.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">#{j.order_number || '—'}</span>
                <Badge className={STATUS_TONE[j.status] || STATUS_TONE.pending} variant="outline">{j.status}</Badge>
                <span className="text-xs text-gray-500">{TYPE_LABEL[j.receipt_type]} · {j.printer_name}</span>
              </div>
              {j.last_error && <p className="text-xs text-red-600 truncate mt-0.5">{j.last_error}</p>}
              <p className="text-[11px] text-gray-400 mt-0.5">
                {new Date(j.created_date).toLocaleString()} · {j.attempts || 0} attempt{(j.attempts || 0) === 1 ? '' : 's'}
                {j.is_reprint && ' · reprint'}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {(j.status === 'failed' || j.status === 'pending') && (
                <Button size="sm" variant="outline" onClick={() => handleRetry(j.id)} title="Retry"><RotateCcw className="w-3.5 h-3.5" /></Button>
              )}
              <Button size="sm" variant="outline" onClick={() => handleBrowser(j)} title="Print in browser"><Printer className="w-3.5 h-3.5" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}