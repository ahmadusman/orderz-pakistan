import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Clock, Calendar, Zap, AlertCircle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { DAY_NAMES, dateOptionsInTz, slotsForDate } from '@/lib/scheduledSlots';

function formatTimeLabel(timeValue) {
  const [hour, minute] = timeValue.split(':').map(Number);
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  return `${displayHour}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export default function ScheduledOrderPicker({
  value,
  onChange,
  operatingHours,
  timezone = 'UTC',
  vendorSettings = {},
  vendorId,
  themeColors = {}
}) {
  // Semantic colours — defaults reproduce today's green/orange so the picker
  // works standalone; the checkout dialog passes the vendor's themed values.
  const ckSuccess = themeColors.success || '#16A34A';
  const ckSuccessBg = themeColors.successBg || `color-mix(in srgb, ${ckSuccess} 12%, #FFFFFF)`;
  const ckSuccessBorder = themeColors.successBorder || `color-mix(in srgb, ${ckSuccess} 30%, #FFFFFF)`;
  const ckSuccessText = themeColors.successText || `color-mix(in srgb, ${ckSuccess} 60%, #000000)`;
  const ckWarning = themeColors.warning || '#EA580C';
  const ckWarningBg = themeColors.warningBg || `color-mix(in srgb, ${ckWarning} 12%, #FFFFFF)`;
  const ckWarningBorder = themeColors.warningBorder || `color-mix(in srgb, ${ckWarning} 30%, #FFFFFF)`;
  const ckWarningText = themeColors.warningText || `color-mix(in srgb, ${ckWarning} 60%, #000000)`;
  const scheduledEnabled = vendorSettings.scheduled_orders_enabled !== false;
  const minLeadTime = vendorSettings.scheduled_orders_min_lead_time ?? 30;
  const maxDaysAhead = Math.min(vendorSettings.scheduled_orders_max_days_ahead ?? 7, 90);
  const slotInterval = vendorSettings.scheduled_orders_slot_interval ?? 30;
  const maxPerSlot = vendorSettings.scheduled_orders_max_per_slot ?? 0;

  const [mode, setMode] = useState(value ? 'scheduled' : 'asap');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [slotCounts, setSlotCounts] = useState({});

  // Generate date options (same helper the menu's Schedule guard uses)
  const dateOptions = useMemo(
    () => dateOptionsInTz(timezone, Math.min(maxDaysAhead ?? 7, 90)),
    [maxDaysAhead, timezone],
  );

  // Initialize selected date
  useEffect(() => {
    if (!selectedDate && dateOptions.length > 0) {
      setSelectedDate(dateOptions[0].value);
    }
  }, [dateOptions, selectedDate]);

  // Fetch slot counts for the selected date
  useEffect(() => {
    if (!vendorId || !selectedDate || maxPerSlot <= 0) {
      setSlotCounts({});
      return;
    }
    let cancelled = false;
    const fetchCounts = async () => {
      try {
        const [y, m, d] = selectedDate.split('-').map(Number);
        const start = new Date(y, m - 1, d, 0, 0, 0).toISOString();
        const end = new Date(y, m - 1, d, 23, 59, 59).toISOString();
        const orders = await base44.entities.Order.filter({
          vendor_id: vendorId,
          is_scheduled: true,
          scheduled_for: { $gte: start, $lte: end }
        });
        if (cancelled) return;
        const counts = {};
        orders.forEach(order => {
          if (!order.scheduled_for) return;
          try {
            const parts = new Intl.DateTimeFormat('en-US', {
              timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false
            }).formatToParts(new Date(order.scheduled_for));
            const h = parts.find(p => p.type === 'hour')?.value;
            const m2 = parts.find(p => p.type === 'minute')?.value;
            if (h && m2) {
              const key = `${h.padStart(2, '0')}:${m2}`;
              counts[key] = (counts[key] || 0) + 1;
            }
          } catch {}
        });
        if (!cancelled) setSlotCounts(counts);
      } catch {
        if (!cancelled) setSlotCounts({});
      }
    };
    fetchCounts();
    return () => { cancelled = true; };
  }, [vendorId, selectedDate, maxPerSlot, timezone]);

  // Generate available time slots for the selected date
  const availableSlots = useMemo(() => {
    if (!selectedDate) return [];
    const dateOpt = dateOptions.find(d => d.value === selectedDate);
    if (!dateOpt) return [];
    return slotsForDate({
      dateValue: selectedDate,
      dayOfWeek: dateOpt.dayOfWeek,
      operatingHours,
      timezone,
      minLeadTime,
      slotInterval,
      slotCounts,
      maxPerSlot,
    }).map((slot) => ({ ...slot, label: formatTimeLabel(slot.value) }));
  }, [selectedDate, dateOptions, operatingHours, slotInterval, minLeadTime, slotCounts, maxPerSlot, timezone]);

  // Filtered (non-full) slots for display
  const openSlots = availableSlots.filter(s => !s.isFull);

  const emit = useCallback((m, date, time) => {
    if (m === 'asap') {
      onChange({ is_scheduled: false, scheduled_for: null, pickup_time: 'asap' });
    } else if (date && time) {
      const [h, min] = time.split(':').map(Number);
      const [y, mo, d] = date.split('-').map(Number);
      const dt = new Date(y, mo - 1, d, h, min, 0, 0);
      onChange({ is_scheduled: true, scheduled_for: dt.toISOString(), pickup_time: dt.toISOString() });
    }
  }, [onChange]);

  const handleModeChange = (newMode) => {
    setMode(newMode);
    if (newMode === 'asap') {
      setSelectedTime('');
      emit('asap');
    } else {
      // Auto-select first available slot if possible
      const firstOpen = openSlots[0];
      if (firstOpen) {
        setSelectedTime(firstOpen.value);
        emit('scheduled', selectedDate, firstOpen.value);
      } else {
        emit('scheduled', selectedDate, '');
      }
    }
  };

  const handleDateChange = (date) => {
    setSelectedDate(date);
    setSelectedTime('');
    // Will emit after slots are computed; emit on next tick via effect below
  };

  const handleTimeChange = (time) => {
    setSelectedTime(time);
    emit('scheduled', selectedDate, time);
  };

  // Emit when date changes and slots become available
  useEffect(() => {
    if (mode === 'scheduled' && selectedDate) {
      const firstOpen = openSlots[0];
      if (firstOpen && !selectedTime) {
        setSelectedTime(firstOpen.value);
        emit('scheduled', selectedDate, firstOpen.value);
      }
    }
  }, [mode, selectedDate, openSlots, selectedTime, emit]);

  const selectedSlotLabel = selectedTime ? formatTimeLabel(selectedTime) : '';
  const selectedDateLabel = dateOptions.find(d => d.value === selectedDate)?.label || '';

  return (
    <div className="space-y-3 border-2 border-blue-200 rounded-lg p-4 bg-blue-50">
      <div className="flex items-center gap-2">
        <Clock className="w-5 h-5 text-blue-600" />
        <Label className="text-base font-semibold text-blue-900">Order Timing</Label>
      </div>

      {/* Mode selector: ASAP vs Schedule */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleModeChange('asap')}
          className={`flex items-center gap-2 px-4 py-3 rounded-lg border-2 transition-all ${
            mode === 'asap'
              ? 'border-blue-500 bg-blue-500 text-white'
              : 'border-blue-200 bg-white text-blue-700 hover:border-blue-300'
          }`}
        >
          <Zap className="w-5 h-5" />
          <div className="text-left">
            <p className="font-semibold text-sm">ASAP</p>
            <p className={`text-xs ${mode === 'asap' ? 'text-blue-100' : 'text-gray-500'}`}>Ready as soon as possible</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('scheduled')}
          disabled={!scheduledEnabled}
          className={`flex items-center gap-2 px-4 py-3 rounded-lg border-2 transition-all ${
            mode === 'scheduled'
              ? 'border-blue-500 bg-blue-500 text-white'
              : 'border-blue-200 bg-white text-blue-700 hover:border-blue-300'
          } ${!scheduledEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <Calendar className="w-5 h-5" />
          <div className="text-left">
            <p className="font-semibold text-sm">Schedule for later</p>
            <p className={`text-xs ${mode === 'scheduled' ? 'text-blue-100' : 'text-gray-500'}`}>Pick a date & time</p>
          </div>
        </button>
      </div>

      {/* Scheduled order controls */}
      {mode === 'scheduled' && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm">Date</Label>
              <Select value={selectedDate} onValueChange={handleDateChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select date" />
                </SelectTrigger>
                <SelectContent>
                  {dateOptions.map((d) => {
                    const dayHours = operatingHours?.[DAY_NAMES[d.dayOfWeek]];
                    const isClosed = !dayHours || dayHours.is_closed;
                    return (
                      <SelectItem key={d.value} value={d.value}>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4" />
                          <span>{d.label}</span>
                          {isClosed && <span className="text-xs text-red-500">Closed</span>}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm">Time</Label>
              <Select
                value={selectedTime}
                onValueChange={handleTimeChange}
                disabled={openSlots.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={openSlots.length === 0 ? "No slots available" : "Select time"} />
                </SelectTrigger>
                <SelectContent>
                  {availableSlots.map((slot) => (
                    <SelectItem
                      key={slot.value}
                      value={slot.value}
                      disabled={slot.isFull}
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        <span>{slot.label}</span>
                        {slot.isFull && <span className="text-xs text-red-500 font-medium">Full</span>}
                        {maxPerSlot > 0 && !slot.isFull && slot.count > 0 && (
                          <span className="text-xs text-gray-400">{slot.count}/{maxPerSlot}</span>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Confirmation */}
          {selectedTime && (
            <div className="rounded-lg p-3" style={{ background: ckSuccessBg, border: `1px solid ${ckSuccessBorder}` }}>
              <p className="text-sm font-semibold" style={{ color: ckSuccessText }}>
                ✅ Scheduled for {selectedDateLabel} at {selectedSlotLabel}
              </p>
              <p className="text-xs mt-0.5" style={{ color: ckSuccess }}>
                Your order will be prepared fresh and ready at this time
              </p>
            </div>
          )}

          {/* No slots available */}
          {openSlots.length === 0 && (
            <div className="rounded-lg p-3" style={{ background: ckWarningBg, border: `1px solid ${ckWarningBorder}` }}>
              <p className="text-sm flex items-center gap-1.5" style={{ color: ckWarningText }}>
                <AlertCircle className="w-4 h-4" style={{ color: ckWarning }} />
                No available time slots for {selectedDateLabel}. The store may be closed or all slots are booked.
              </p>
            </div>
          )}

          {minLeadTime > 0 && (
            <p className="text-xs text-gray-500">
              Minimum {minLeadTime} min lead time applies. {maxPerSlot > 0 ? `Max ${maxPerSlot} orders per slot.` : ''}
            </p>
          )}
        </div>
      )}
    </div>
  );
}