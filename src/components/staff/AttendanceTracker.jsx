import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Clock, MapPin, Coffee, Utensils, LogIn, LogOut, Play, Square, Timer, Users, AlertCircle
} from 'lucide-react';

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0
    ? `${h}h ${m.toString().padStart(2, '0')}m`
    : `${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`;
}

async function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve(null),
      { timeout: 8000, enableHighAccuracy: true }
    );
  });
}

const BREAK_TYPES = [
  { value: 'lunch', label: 'Lunch Break', icon: '🍽️', color: 'bg-orange-100 text-orange-700' },
  { value: 'short', label: 'Short Break', icon: '☕', color: 'bg-blue-100 text-blue-700' },
  { value: 'prayer', label: 'Prayer Break', icon: '🕌', color: 'bg-green-100 text-green-700' },
  { value: 'other', label: 'Other Break', icon: '⏸️', color: 'bg-gray-100 text-gray-700' },
];

function LiveTimer({ startTime }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = new Date(startTime).getTime();
    const tick = () => setElapsed(Math.floor((Date.now() - start) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startTime]);
  return <span className="font-mono text-2xl font-bold tabular-nums">{formatDuration(elapsed)}</span>;
}

export default function AttendanceTracker({ vendorId, staff }) {
  const queryClient = useQueryClient();
  const today = new Date().toISOString().split('T')[0];
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [breakType, setBreakType] = useState('lunch');

  const { data: todayRecords = [] } = useQuery({
    queryKey: ['attendance-today', vendorId],
    queryFn: () => base44.entities.StaffAttendance.filter({ vendor_id: vendorId, date: today }),
    ...visibilityPollOptions(15000),
  });

  const { data: allAttendance = [] } = useQuery({
    queryKey: ['attendance-all', vendorId],
    queryFn: () => base44.entities.StaffAttendance.filter({ vendor_id: vendorId }, '-created_date', 100),
  });

  const saveMutation = useMutation({
    mutationFn: (data) => data.id ? base44.entities.StaffAttendance.update(data.id, data) : base44.entities.StaffAttendance.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['attendance-today', vendorId] }); queryClient.invalidateQueries({ queryKey: ['attendance-all', vendorId] }); }
  });

  const getActiveRecord = (staffId) => todayRecords.find(r => r.staff_id === staffId && r.status !== 'clocked_out');

  const handleClockIn = async (staffId) => {
    const member = staff.find(s => s.id === staffId);
    if (!member) return;
    setLocationLoading(true);
    const loc = await getLocation();
    setLocationLoading(false);
    await saveMutation.mutateAsync({
      vendor_id: vendorId,
      staff_id: staffId,
      staff_name: member.name,
      date: today,
      clock_in_time: new Date().toISOString(),
      clock_in_location: loc || {},
      status: 'clocked_in',
      breaks: [],
    });
  };

  const handleClockOut = async (record) => {
    setLocationLoading(true);
    const loc = await getLocation();
    setLocationLoading(false);
    const clockIn = new Date(record.clock_in_time).getTime();
    const totalBreakMins = (record.breaks || []).reduce((sum, b) => sum + (b.duration_minutes || 0), 0);
    const totalMins = Math.floor((Date.now() - clockIn) / 60000) - totalBreakMins;
    await saveMutation.mutateAsync({
      ...record,
      clock_out_time: new Date().toISOString(),
      clock_out_location: loc || {},
      status: 'clocked_out',
      total_worked_minutes: Math.max(0, totalMins),
      total_break_minutes: totalBreakMins,
    });
  };

  const handleStartBreak = async (record) => {
    const breaks = [...(record.breaks || []), { type: breakType, start_time: new Date().toISOString() }];
    await saveMutation.mutateAsync({ ...record, breaks, status: 'on_break' });
  };

  const handleEndBreak = async (record) => {
    const breaks = [...(record.breaks || [])];
    const lastBreak = breaks[breaks.length - 1];
    if (lastBreak && !lastBreak.end_time) {
      lastBreak.end_time = new Date().toISOString();
      lastBreak.duration_minutes = Math.floor((new Date(lastBreak.end_time) - new Date(lastBreak.start_time)) / 60000);
    }
    await saveMutation.mutateAsync({ ...record, breaks, status: 'clocked_in' });
  };

  const activeStaff = staff.filter(s => s.is_active);

  return (
    <div className="space-y-6">
      {/* Today's Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Staff', value: activeStaff.length, icon: Users, color: '#3B82F6' },
          { label: 'Clocked In', value: todayRecords.filter(r => r.status === 'clocked_in').length, icon: LogIn, color: '#22C55E' },
          { label: 'On Break', value: todayRecords.filter(r => r.status === 'on_break').length, icon: Coffee, color: '#F59E0B' },
          { label: 'Clocked Out', value: todayRecords.filter(r => r.status === 'clocked_out').length, icon: LogOut, color: '#6B7280' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <div className="flex items-center gap-2 mb-1">
              <Icon className="w-4 h-4" style={{ color }} />
              <span className="text-xs text-gray-500">{label}</span>
            </div>
            <p className="text-2xl font-bold text-gray-800">{value}</p>
          </div>
        ))}
      </div>

      {/* Staff Clock Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {activeStaff.map(member => {
          const record = getActiveRecord(member.id);
          const todayDone = todayRecords.find(r => r.staff_id === member.id && r.status === 'clocked_out');
          const isOnBreak = record?.status === 'on_break';
          const isClockedIn = record?.status === 'clocked_in';

          return (
            <div key={member.id} className={`rounded-2xl border-2 p-5 shadow-sm transition-all ${
              isClockedIn ? 'border-green-300 bg-green-50' :
              isOnBreak ? 'border-yellow-300 bg-yellow-50' :
              todayDone ? 'border-gray-200 bg-gray-50' :
              'border-gray-200 bg-white'
            }`}>
              {/* Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm ${
                    isClockedIn ? 'bg-green-500' : isOnBreak ? 'bg-yellow-500' : 'bg-gray-400'
                  }`}>
                    {member.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 text-sm">{member.name}</p>
                    <p className="text-xs text-gray-500 capitalize">{member.role?.replace('_', ' ')}</p>
                  </div>
                </div>
                <Badge className={
                  isClockedIn ? 'bg-green-500 text-white' :
                  isOnBreak ? 'bg-yellow-500 text-white' :
                  todayDone ? 'bg-gray-400 text-white' :
                  'bg-gray-200 text-gray-600'
                }>
                  {isClockedIn ? 'In' : isOnBreak ? 'Break' : todayDone ? 'Done' : 'Off'}
                </Badge>
              </div>

              {/* Timer */}
              {(isClockedIn || isOnBreak) && record?.clock_in_time && (
                <div className="text-center py-2 mb-3">
                  <p className="text-xs text-gray-500 mb-1">{isOnBreak ? 'On Break' : 'Working'}</p>
                  <LiveTimer startTime={record.clock_in_time} />
                  {isOnBreak && record.breaks?.length > 0 && (
                    <p className="text-xs text-yellow-600 mt-1">
                      Break: {BREAK_TYPES.find(b => b.value === record.breaks[record.breaks.length - 1]?.type)?.label}
                    </p>
                  )}
                </div>
              )}

              {/* Completed info */}
              {todayDone && !record && (
                <div className="text-center py-2 mb-3 text-sm text-gray-600">
                  <p>Worked: <strong>{formatDuration(todayDone.total_worked_minutes * 60)}</strong></p>
                  {todayDone.total_break_minutes > 0 && <p className="text-xs text-gray-400">Break: {todayDone.total_break_minutes}m</p>}
                </div>
              )}

              {/* Location badge */}
              {record?.clock_in_location?.lat && (
                <div className="flex items-center gap-1 text-xs text-gray-400 mb-3">
                  <MapPin className="w-3 h-3" />
                  <span>Location recorded</span>
                  {record.clock_in_location.accuracy && <span>({Math.round(record.clock_in_location.accuracy)}m)</span>}
                </div>
              )}

              {/* Actions */}
              <div className="space-y-2">
                {!record && !todayDone && (
                  <Button
                    className="w-full bg-green-500 hover:bg-green-600 text-white"
                    size="sm"
                    disabled={locationLoading || saveMutation.isPending}
                    onClick={() => handleClockIn(member.id)}
                  >
                    <LogIn className="w-4 h-4 mr-2" />
                    {locationLoading ? 'Getting location...' : 'Clock In'}
                  </Button>
                )}

                {isClockedIn && (
                  <>
                    <div className="flex gap-2">
                      <Select value={breakType} onValueChange={setBreakType}>
                        <SelectTrigger className="flex-1 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BREAK_TYPES.map(bt => (
                            <SelectItem key={bt.value} value={bt.value}>{bt.icon} {bt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" className="border-yellow-400 text-yellow-600 hover:bg-yellow-50 h-8"
                        onClick={() => handleStartBreak(record)} disabled={saveMutation.isPending}>
                        <Coffee className="w-4 h-4" />
                      </Button>
                    </div>
                    <Button
                      className="w-full bg-red-500 hover:bg-red-600 text-white"
                      size="sm"
                      disabled={locationLoading || saveMutation.isPending}
                      onClick={() => handleClockOut(record)}
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      {locationLoading ? 'Getting location...' : 'Clock Out'}
                    </Button>
                  </>
                )}

                {isOnBreak && (
                  <Button
                    className="w-full bg-yellow-500 hover:bg-yellow-600 text-white"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={() => handleEndBreak(record)}
                  >
                    <Play className="w-4 h-4 mr-2" />
                    End Break
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-800">Attendance History</h3>
          <p className="text-xs text-gray-500">Last 100 records</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Staff', 'Date', 'Clock In', 'Clock Out', 'Worked', 'Breaks', 'Location', 'Status'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {allAttendance.map(rec => (
                <tr key={rec.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-800">{rec.staff_name}</td>
                  <td className="px-4 py-3 text-gray-600">{rec.date}</td>
                  <td className="px-4 py-3 text-gray-600">{rec.clock_in_time ? new Date(rec.clock_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                  <td className="px-4 py-3 text-gray-600">{rec.clock_out_time ? new Date(rec.clock_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                  <td className="px-4 py-3 font-medium">{rec.total_worked_minutes > 0 ? formatDuration(rec.total_worked_minutes * 60) : '-'}</td>
                  <td className="px-4 py-3 text-gray-500">{rec.total_break_minutes > 0 ? `${rec.total_break_minutes}m` : '-'}</td>
                  <td className="px-4 py-3">
                    {rec.clock_in_location?.lat ? (
                      <a href={`https://maps.google.com/?q=${rec.clock_in_location.lat},${rec.clock_in_location.lng}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 flex items-center gap-1 text-xs hover:underline">
                        <MapPin className="w-3 h-3" /> View
                      </a>
                    ) : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={rec.status === 'clocked_out' ? 'bg-gray-100 text-gray-600' : rec.status === 'on_break' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}>
                      {rec.status?.replace('_', ' ')}
                    </Badge>
                  </td>
                </tr>
              ))}
              {allAttendance.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No attendance records yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}