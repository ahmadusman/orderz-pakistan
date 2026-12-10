import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle, Calendar, Clock, Users } from 'lucide-react';

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
};

const today = () => new Date().toISOString().split('T')[0];

export default function TableBookingDialog({ open, onClose, vendorId, vendorWhatsapp, storeName }) {
  const [step, setStep] = useState(1); // 1 = form, 2 = success
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    guests: 2,
    date: tomorrow(),
    time: '19:00',
    special_requests: '',
  });
  const [errors, setErrors] = useState({});

  const bookMutation = useMutation({
    mutationFn: async (data) => {
      return await base44.entities.TableReservation.create({
        vendor_id: vendorId,
        ...data,
        status: 'pending',
      });
    },
    onSuccess: (reservation) => {
      setStep(2);
      // Send WhatsApp notification to vendor
      if (vendorWhatsapp) {
        const msg = `🪑 *New Table Reservation!*\n\n👤 ${reservation.customer_name}\n📞 ${reservation.customer_phone}\n👥 ${reservation.guests} guests\n📅 ${reservation.date} at ${reservation.time}${reservation.special_requests ? `\n📝 Notes: ${reservation.special_requests}` : ''}\n\nPlease confirm this reservation.`;
        const waUrl = `https://wa.me/${vendorWhatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
        setTimeout(() => window.open(waUrl, '_blank'), 500);
      }
    },
  });

  const validate = () => {
    const e = {};
    if (!form.customer_name.trim()) e.customer_name = 'Name is required';
    if (!form.customer_phone.trim()) e.customer_phone = 'Phone is required';
    if (!form.date) e.date = 'Date is required';
    if (!form.time) e.time = 'Time is required';
    if (form.guests < 1 || form.guests > 50) e.guests = 'Enter 1–50 guests';
    if (form.date < today()) e.date = 'Date must be today or later';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    bookMutation.mutate(form);
  };

  const handleClose = () => {
    setStep(1);
    setForm({ customer_name: '', customer_phone: '', customer_email: '', guests: 2, date: tomorrow(), time: '19:00', special_requests: '' });
    setErrors({});
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Book a Table
          </DialogTitle>
          <DialogDescription>Reserve a table at {storeName}</DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4">
            {/* Guests + Date + Time */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Guests</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={form.guests}
                  onChange={e => setForm(p => ({ ...p, guests: parseInt(e.target.value) || 1 }))}
                  className={errors.guests ? 'border-red-500' : ''}
                />
                {errors.guests && <p className="text-xs text-red-500">{errors.guests}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Date *</Label>
                <Input
                  type="date"
                  min={today()}
                  value={form.date}
                  onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                  className={errors.date ? 'border-red-500' : ''}
                />
                {errors.date && <p className="text-xs text-red-500">{errors.date}</p>}
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Time *</Label>
                <Input
                  type="time"
                  value={form.time}
                  onChange={e => setForm(p => ({ ...p, time: e.target.value }))}
                  className={errors.time ? 'border-red-500' : ''}
                />
                {errors.time && <p className="text-xs text-red-500">{errors.time}</p>}
              </div>
            </div>

            {/* Contact */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Your Name *</Label>
                <Input
                  placeholder="Full name"
                  value={form.customer_name}
                  onChange={e => setForm(p => ({ ...p, customer_name: e.target.value }))}
                  className={errors.customer_name ? 'border-red-500' : ''}
                />
                {errors.customer_name && <p className="text-xs text-red-500">{errors.customer_name}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Phone *</Label>
                <Input
                  placeholder="+1 555 0100"
                  value={form.customer_phone}
                  onChange={e => setForm(p => ({ ...p, customer_phone: e.target.value }))}
                  className={errors.customer_phone ? 'border-red-500' : ''}
                />
                {errors.customer_phone && <p className="text-xs text-red-500">{errors.customer_phone}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Email <span className="text-gray-400 text-xs">(optional)</span></Label>
              <Input
                type="email"
                placeholder="your@email.com"
                value={form.customer_email}
                onChange={e => setForm(p => ({ ...p, customer_email: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Special Requests <span className="text-gray-400 text-xs">(optional)</span></Label>
              <Textarea
                placeholder="Allergies, birthday celebration, seating preference..."
                rows={2}
                value={form.special_requests}
                onChange={e => setForm(p => ({ ...p, special_requests: e.target.value }))}
              />
            </div>

            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700">
              📱 After booking, you'll be redirected to WhatsApp to confirm your reservation with the restaurant.
            </div>

            <Button
              onClick={handleSubmit}
              disabled={bookMutation.isPending}
              className="w-full bg-gray-900 hover:bg-gray-800 text-white h-11 text-base font-semibold"
            >
              {bookMutation.isPending ? 'Booking...' : 'Confirm Reservation'}
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-9 h-9 text-green-600" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900">Reservation Submitted!</h3>
              <p className="text-gray-500 text-sm mt-1">
                {form.guests} guests · {form.date} at {form.time}
              </p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
              ✅ Your reservation request has been sent. The restaurant will confirm shortly via WhatsApp.
            </div>
            <Button onClick={handleClose} variant="outline" className="w-full">Close</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}