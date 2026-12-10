import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Save, Clock } from 'lucide-react';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_LABELS = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' };

const DEFAULT_SHIFT = { start: '09:00', end: '17:00', is_off: false };

function getShiftHours(shift) {
  if (!shift || shift.is_off || !shift.start || !shift.end) return null;
  const [sh, sm] = shift.start.split(':').map(Number);
  const [eh, em] = shift.end.split(':').map(Number);
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) return null;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function StaffShiftRow({ member, onSave }) {
  const [schedule, setSchedule] = useState(() => {
    const s = {};
    DAYS.forEach(d => { s[d] = member.shift_schedule?.[d] || { ...DEFAULT_SHIFT }; });
    return s;
  });
  const [saving, setSaving] = useState(false);

  const updateDay = (day, field, value) => {
    setSchedule(prev => ({ ...prev, [day]: { ...prev[day], [field]: value } }));
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave(member.id, schedule);
    setSaving(false);
  };

  const totalHoursPerWeek = DAYS.reduce((sum, d) => {
    const shift = schedule[d];
    if (shift.is_off) return sum;
    const [sh, sm] = (shift.start || '09:00').split(':').map(Number);
    const [eh, em] = (shift.end || '17:00').split(':').map(Number);
    const diff = (eh * 60 + em) - (sh * 60 + sm);
    return sum + (diff > 0 ? diff : 0);
  }, 0);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden mb-4">
      <div className="flex items-center justify-between px-5 py-4 bg-gray-50 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500 flex items-center justify-center text-white font-bold text-sm">
            {member.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-bold text-gray-800">{member.name}</p>
            <p className="text-xs text-gray-500 capitalize">{member.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {Math.floor(totalHoursPerWeek / 60)}h/week
          </Badge>
          <Button size="sm" onClick={handleSave} disabled={saving} className="bg-blue-500 hover:bg-blue-600 text-white">
            <Save className="w-4 h-4 mr-1" />
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </div>

      {/* Desktop grid */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-50">
              {DAYS.map(d => (
                <th key={d} className="px-3 py-2 text-center text-xs font-semibold text-gray-500 uppercase">{DAY_LABELS[d]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {DAYS.map(d => {
                const shift = schedule[d];
                const hours = getShiftHours(shift);
                return (
                  <td key={d} className="px-2 py-3 align-top">
                    <div className="space-y-2 min-w-[100px]">
                      <div className="flex items-center justify-center gap-1">
                        <Switch
                          checked={!shift.is_off}
                          onCheckedChange={(v) => updateDay(d, 'is_off', !v)}
                          className="scale-75"
                        />
                        <span className="text-xs text-gray-500">{shift.is_off ? 'Off' : 'On'}</span>
                      </div>
                      {!shift.is_off && (
                        <>
                          <Input type="time" value={shift.start || '09:00'} onChange={(e) => updateDay(d, 'start', e.target.value)} className="h-7 text-xs px-2" />
                          <Input type="time" value={shift.end || '17:00'} onChange={(e) => updateDay(d, 'end', e.target.value)} className="h-7 text-xs px-2" />
                          {hours && <p className="text-center text-xs text-blue-600 font-medium">{hours}</p>}
                        </>
                      )}
                      {shift.is_off && <p className="text-center text-xs text-gray-400 py-4">Day Off</p>}
                    </div>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Mobile list */}
      <div className="md:hidden divide-y divide-gray-50">
        {DAYS.map(d => {
          const shift = schedule[d];
          const hours = getShiftHours(shift);
          return (
            <div key={d} className="flex items-center gap-3 px-4 py-3">
              <span className="w-10 text-sm font-medium text-gray-700">{DAY_LABELS[d]}</span>
              <Switch checked={!shift.is_off} onCheckedChange={(v) => updateDay(d, 'is_off', !v)} className="scale-75" />
              {!shift.is_off ? (
                <div className="flex items-center gap-2 flex-1">
                  <Input type="time" value={shift.start || '09:00'} onChange={(e) => updateDay(d, 'start', e.target.value)} className="h-7 text-xs flex-1" />
                  <span className="text-gray-400 text-xs">to</span>
                  <Input type="time" value={shift.end || '17:00'} onChange={(e) => updateDay(d, 'end', e.target.value)} className="h-7 text-xs flex-1" />
                  {hours && <span className="text-xs text-blue-600 font-medium w-12">{hours}</span>}
                </div>
              ) : <span className="text-xs text-gray-400 flex-1">Day Off</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ShiftScheduler({ staff, vendorId }) {
  const queryClient = useQueryClient();

  const saveShiftMutation = useMutation({
    mutationFn: ({ staffId, schedule }) => base44.entities.Staff.update(staffId, { shift_schedule: schedule }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff'] })
  });

  const activeStaff = staff.filter(s => s.is_active);

  if (activeStaff.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Clock className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p>No active staff to schedule</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
        📅 Set weekly working hours for each staff member. Toggle days on/off and set start/end times. Click Save on each row to update.
      </div>
      {activeStaff.map(member => (
        <StaffShiftRow
          key={member.id}
          member={member}
          onSave={(staffId, schedule) => saveShiftMutation.mutateAsync({ staffId, schedule })}
        />
      ))}
    </div>
  );
}