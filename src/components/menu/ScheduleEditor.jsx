import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, Clock, CalendarDays, AlertTriangle } from 'lucide-react';
import { toast } from '@/lib/dialogs';
import { weeklyGrid, DAY_LABELS, formatNextChange } from '@/lib/availability';

const PRESETS = [
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [0, 6] },
];

const BEHAVIORS = [
  { value: 'show_unavailable', label: 'Show as unavailable (greyed, "Available from X")' },
  { value: 'hide', label: 'Hide completely' },
  { value: 'preorder', label: 'Show and allow pre-order for a later time' },
];

function emptySchedule(name) {
  return {
    name: name || 'New schedule',
    windows: [{ days: [1, 2, 3, 4, 5], start: '07:00', end: '11:00' }],
    date_range: { start: '', end: '' },
    exceptions: [],
    out_of_schedule_behavior: 'show_unavailable',
    is_active: true,
  };
}

function WeekGrid({ schedule, tz }) {
  const grid = useMemo(() => weeklyGrid(schedule, tz), [schedule, tz]);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1 text-[10px] text-gray-400 pl-9">
        {[0, 6, 12, 18].map((h) => (
          <span key={h} className="w-12">{h}:00</span>
        ))}
      </div>
      {grid.map((row, d) => (
        <div key={d} className="flex items-center gap-1">
          <span className="w-8 text-[10px] text-gray-500 font-medium">{DAY_LABELS[d]}</span>
          <div className="flex-1 flex gap-px">
            {row.map((active, s) => (
              <div
                key={s}
                className={`h-3 flex-1 rounded-[1px] ${active ? 'bg-blue-500' : 'bg-gray-100'}`}
                title={active ? 'Available' : 'Unavailable'}
              />
            ))}
          </div>
        </div>
      ))}
      <p className="text-[11px] text-gray-500 pt-1">
        {schedule && tz ? formatNextChange(schedule, tz) : 'No schedule — always available'}
      </p>
    </div>
  );
}

export default function ScheduleEditor({ vendorId, scheduleId, onChange, tz = 'UTC' }) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ['availability-schedules', vendorId],
    queryFn: () => base44.entities.AvailabilitySchedule.filter({ vendor_id: vendorId }, 'name'),
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['availability-schedules', vendorId] });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.AvailabilitySchedule.create({ ...data, vendor_id: vendorId }),
    onSuccess: (rec) => { invalidate(); onChange(rec.id); setEditingId(rec.id); setDraft(rec); },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.AvailabilitySchedule.update(id, data),
    onSuccess: () => { invalidate(); toast.success('Schedule saved'); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.AvailabilitySchedule.delete(id),
    onSuccess: () => { invalidate(); onChange(null); setEditingId(null); setDraft(null); },
  });

  const current = schedules.find((s) => s.id === (editingId || scheduleId));

  const startCreate = async () => {
    const name = window.prompt('Name this schedule (e.g. "Breakfast hours")', 'New schedule');
    if (!name) return;
    createMutation.mutate(emptySchedule(name));
  };

  const startEdit = (id) => {
    setEditingId(id);
    setDraft(schedules.find((s) => s.id === id) || null);
  };

  const sch = draft || current;

  const setField = (field, value) => setDraft((prev) => ({ ...(prev || current || {}), [field]: value }));

  const setWindow = (i, field, value) => {
    const windows = [...(sch.windows || [])];
    windows[i] = { ...windows[i], [field]: value };
    setField('windows', windows);
  };
  const addWindow = () => setField('windows', [...(sch?.windows || []), { days: [1, 2, 3, 4, 5], start: '11:00', end: '15:00' }]);
  const removeWindow = (i) => setField('windows', (sch?.windows || []).filter((_, idx) => idx !== i));

  const toggleDay = (i, d) => {
    const days = [...(sch.windows[i].days || [])];
    const pos = days.indexOf(d);
    if (pos >= 0) days.splice(pos, 1); else days.push(d);
    days.sort((a, b) => a - b);
    setWindow(i, 'days', days);
  };

  const addException = () => setField('exceptions', [...(sch?.exceptions || []), { date: '', available: false }]);
  const setException = (i, field, value) => {
    const ex = [...(sch?.exceptions || [])];
    ex[i] = { ...ex[i], [field]: value };
    setField('exceptions', ex);
  };
  const removeException = (i) => setField('exceptions', (sch?.exceptions || []).filter((_, idx) => idx !== i));

  const save = () => {
    if (!sch) return;
    const payload = {
      name: sch.name,
      windows: sch.windows,
      date_range: sch.date_range,
      exceptions: (sch.exceptions || []).filter((e) => e.date),
      out_of_schedule_behavior: sch.out_of_schedule_behavior,
      is_active: sch.is_active !== false,
    };
    updateMutation.mutate({ id: sch.id, data: payload });
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <p>Schedule controls <strong>when</strong> this is orderable, in the vendor's timezone. A manual 86, a paused store, or closed hours always override it. Windows that cross midnight (e.g. 22:00–03:00) are a single window.</p>
      </div>

      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <Label>Availability schedule</Label>
          <Select
            value={scheduleId || 'none'}
            onValueChange={(v) => { onChange(v === 'none' ? null : v); setEditingId(null); setDraft(null); }}
          >
            <SelectTrigger><SelectValue placeholder="No schedule — always available" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No schedule — always available</SelectItem>
              {schedules.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={startCreate} disabled={createMutation.isPending}>
          <Plus className="w-4 h-4 mr-1" /> New
        </Button>
        {current && (
          <Button type="button" variant="outline" size="sm" onClick={() => startEdit(current.id)}>
            Edit
          </Button>
        )}
      </div>

      {sch && (editingId || scheduleId) && (
        <div className="border rounded-lg p-4 space-y-4 bg-gray-50">
          <div className="flex items-center gap-2">
            <Input value={sch.name} onChange={(e) => setField('name', e.target.value)} className="font-semibold" />
            <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => { if (confirm('Delete this schedule? It will be removed from everything using it.')) deleteMutation.mutate(sch.id); }}>
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>

          <div>
            <Label className="text-xs">When unavailable</Label>
            <Select value={sch.out_of_schedule_behavior} onValueChange={(v) => setField('out_of_schedule_behavior', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {BEHAVIORS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold flex items-center gap-1"><Clock className="w-4 h-4" /> Time windows</Label>
              <Button type="button" size="sm" variant="outline" onClick={addWindow}><Plus className="w-3 h-3 mr-1" /> Add window</Button>
            </div>
            {(sch.windows || []).map((win, i) => (
              <div key={i} className="bg-white rounded-lg p-3 border space-y-2">
                <div className="flex flex-wrap gap-1">
                  {PRESETS.map((p) => (
                    <button key={p.label} type="button" className="text-[11px] px-2 py-0.5 rounded-full border hover:bg-blue-50" onClick={() => setWindow(i, 'days', p.days)}>
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {DAY_LABELS.map((dl, d) => {
                    const on = (win.days || []).includes(d);
                    return (
                      <button key={d} type="button" onClick={() => toggleDay(i, d)} className={`w-7 h-7 rounded text-[11px] font-medium border ${on ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300'}`}>
                        {dl[0]}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <Input type="time" value={win.start || ''} onChange={(e) => setWindow(i, 'start', e.target.value)} className="w-32" />
                  <span className="text-gray-400">–</span>
                  <Input type="time" value={win.end || ''} onChange={(e) => setWindow(i, 'end', e.target.value)} className="w-32" />
                  {(sch.windows || []).length > 1 && (
                    <Button type="button" variant="ghost" size="sm" className="text-red-600 ml-auto" onClick={() => removeWindow(i)}><Trash2 className="w-3.5 h-3.5" /></Button>
                  )}
                </div>
                {win.end && win.start && win.end <= win.start && (
                  <p className="text-[11px] text-blue-600">Crosses midnight — active until {win.end} the next day.</p>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold flex items-center gap-1"><CalendarDays className="w-4 h-4" /> Seasonal date range (optional)</Label>
            <div className="flex items-center gap-2">
              <Input type="date" value={sch.date_range?.start || ''} onChange={(e) => setField('date_range', { ...(sch.date_range || {}), start: e.target.value })} />
              <span className="text-gray-400">–</span>
              <Input type="date" value={sch.date_range?.end || ''} onChange={(e) => setField('date_range', { ...(sch.date_range || {}), end: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Exceptions (holidays etc.)</Label>
              <Button type="button" size="sm" variant="outline" onClick={addException}><Plus className="w-3 h-3 mr-1" /> Add</Button>
            </div>
            {(sch.exceptions || []).map((ex, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input type="date" value={ex.date || ''} onChange={(e) => setException(i, 'date', e.target.value)} className="w-44" />
                <Select value={ex.available ? 'yes' : 'no'} onValueChange={(v) => setException(i, 'available', v === 'yes')}>
                  <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no">Unavailable</SelectItem>
                    <SelectItem value="yes">Available</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => removeException(i)}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            ))}
          </div>

          <div className="border-t pt-3">
            <Label className="text-sm font-semibold">Weekly preview</Label>
            <WeekGrid schedule={sch} tz={tz} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => { setEditingId(null); setDraft(null); }}>Done</Button>
            <Button type="button" onClick={save} disabled={updateMutation.isPending}>{updateMutation.isPending ? 'Saving…' : 'Save schedule'}</Button>
          </div>
        </div>
      )}
    </div>
  );
}