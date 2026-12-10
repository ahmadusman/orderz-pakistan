import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CalendarClock, Loader2, X } from 'lucide-react';
import { formatInZone } from '@/lib/vendorTime';

// The group's scheduled design changes: what goes live when, and a way to stop it.
export default function ScheduleList({ schedules = [], templates = [], vendorTimezone = 'UTC', onCancel, busyId, readOnly = false }) {
  const rows = schedules
    .filter((s) => s.status === 'pending' || s.status === 'applied')
    .sort((a, b) => new Date(a.apply_at) - new Date(b.apply_at));

  if (!rows.length) return null;

  const nameOf = (id) => templates.find((t) => t.id === id)?.name || 'Deleted template';

  return (
    <div className="mt-6 border-t pt-4">
      <p className="text-sm font-medium flex items-center gap-2 mb-3">
        <CalendarClock className="w-4 h-4 text-muted-foreground" />Scheduled changes
      </p>
      <div className="space-y-2">
        {rows.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm">
            <span className="font-medium">{nameOf(s.template_id)}</span>
            <span className="text-muted-foreground">goes live {formatInZone(s.apply_at, vendorTimezone)}</span>
            {s.revert_template_id && s.revert_at && (
              <span className="text-muted-foreground">
                · back to {nameOf(s.revert_template_id)} on {formatInZone(s.revert_at, vendorTimezone)}
              </span>
            )}
            {s.recurrence === 'yearly' && <Badge variant="outline">Every year</Badge>}
            <Badge variant={s.status === 'applied' ? 'default' : 'secondary'}>
              {s.status === 'applied' ? 'Live' : 'Pending'}
            </Badge>
            {!readOnly && (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-muted-foreground"
                onClick={() => onCancel(s)}
                disabled={busyId === s.id}
              >
                {busyId === s.id
                  ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                  : <X className="w-3.5 h-3.5 mr-1" />}Cancel
              </Button>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-2">Times shown in {vendorTimezone}.</p>
    </div>
  );
}