import React, { useState, useMemo } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Clock, Calendar, Zap } from 'lucide-react';

export default function PickupTimePicker({ value, onChange, operatingHours }) {
  const [selectedDate, setSelectedDate] = useState('today');
  const [selectedSlot, setSelectedSlot] = useState('asap');

  const generateTimeSlots = (date) => {
    const slots = [];
    const now = new Date();
    const selectedDay = date === 'today' ? now.getDay() : (now.getDay() + 1) % 7;
    const dayName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][selectedDay];

    const dayHours = operatingHours?.[dayName];
    if (!dayHours || dayHours.is_closed) {
      return [];
    }

    const [openHour, openMinute] = dayHours.open.split(':').map(Number);
    const [closeHour, closeMinute] = dayHours.close.split(':').map(Number);

    let startHour, startMinute;

    if (date === 'today') {
      const currentMinutes = now.getHours() * 60 + now.getMinutes() + 30;
      startHour = Math.floor(currentMinutes / 60);
      startMinute = Math.ceil((currentMinutes % 60) / 30) * 30;
      if (startMinute === 60) {
        startHour++;
        startMinute = 0;
      }
    } else {
      startHour = openHour;
      startMinute = openMinute;
    }

    const openingMinutes = openHour * 60 + openMinute;
    const startMinutes = startHour * 60 + startMinute;
    if (startMinutes < openingMinutes) {
      startHour = openHour;
      startMinute = openMinute;
    }

    const closingMinutes = closeHour * 60 + closeMinute;
    let currentMinutes = startHour * 60 + startMinute;

    while (currentMinutes < closingMinutes) {
      const hour = Math.floor(currentMinutes / 60);
      const minute = currentMinutes % 60;
      const timeValue = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;

      const displayHour = hour % 12 === 0 ? 12 : hour % 12;
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const displayTime = `${displayHour}:${minute.toString().padStart(2, '0')} ${ampm}`;

      slots.push({ value: timeValue, label: displayTime });
      currentMinutes += 30;
    }

    return slots;
  };

  const availableSlots = useMemo(() => generateTimeSlots(selectedDate), [selectedDate, operatingHours]);

  // Emit changes whenever the selection changes
  const emitChange = (slot, date) => {
    if (slot === 'asap') {
      onChange({ pickup_time: 'asap' });
    } else {
      const now = new Date();
      const pickupDate = date === 'today' ? now : new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const [hour, minute] = slot.split(':').map(Number);
      pickupDate.setHours(hour, minute, 0, 0);
      onChange({ pickup_time: pickupDate.toISOString() });
    }
  };

  const handleDateChange = (date) => {
    setSelectedDate(date);
    setSelectedSlot('asap');
    emitChange('asap', date);
  };

  const handleSlotChange = (slot) => {
    setSelectedSlot(slot);
    emitChange(slot, selectedDate);
  };

  const selectedSlotLabel = selectedSlot === 'asap'
    ? 'ASAP'
    : availableSlots.find(s => s.value === selectedSlot)?.label || '';

  return (
    <div className="space-y-4 border-2 border-blue-200 rounded-lg p-4 bg-blue-50">
      <div className="flex items-center gap-2">
        <Clock className="w-5 h-5 text-blue-600" />
        <Label className="text-base font-semibold text-blue-900">Pickup Time</Label>
      </div>

      <div className="bg-blue-100 border border-blue-300 rounded-lg p-3">
        <p className="text-sm text-blue-900 font-medium mb-1">🛍️ When will you pick up your order?</p>
        <p className="text-xs text-blue-800">
          Choose a time slot so we can have your order ready when you arrive.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label className="text-sm">Date</Label>
          <Select value={selectedDate} onValueChange={handleDateChange}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Today
                </div>
              </SelectItem>
              <SelectItem value="tomorrow">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Tomorrow
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label className="text-sm">Time</Label>
          <Select
            value={selectedSlot}
            onValueChange={handleSlotChange}
            disabled={availableSlots.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder={availableSlots.length === 0 ? "Store closed" : "Select time"} />
            </SelectTrigger>
            <SelectContent>
              {selectedDate === 'today' && (
                <SelectItem value="asap">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4" />
                    ASAP (Ready in ~30 min)
                  </div>
                </SelectItem>
              )}
              {availableSlots.map((slot) => (
                <SelectItem key={slot.value} value={slot.value}>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    {slot.label}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {selectedSlot && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-3">
          <p className="text-sm text-green-900 font-semibold">
            ✅ Pickup: {selectedDate === 'today' ? 'Today' : 'Tomorrow'} at {selectedSlotLabel}
          </p>
        </div>
      )}

      {availableSlots.length === 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
          <p className="text-sm text-orange-900">
            ⚠️ Store is closed {selectedDate === 'today' ? 'for the rest of today' : 'tomorrow'}
          </p>
        </div>
      )}
    </div>
  );
}