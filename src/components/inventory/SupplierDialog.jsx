import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const TERMS = [
  { value: 'cash_on_delivery', label: 'Cash on Delivery' },
  { value: 'net_7', label: 'Net 7' },
  { value: 'net_15', label: 'Net 15' },
  { value: 'net_30', label: 'Net 30' },
  { value: 'net_60', label: 'Net 60' },
];

export default function SupplierDialog({ open, onClose, onSave, supplier }) {
  const [form, setForm] = useState({
    supplier_name: '', contact_person: '', phone: '', email: '', address: '',
    payment_terms: 'cash_on_delivery', credit_limit: 0, rating: 5, notes: '', is_active: true,
  });

  useEffect(() => {
    if (supplier) {
      setForm({
        supplier_name: supplier.supplier_name || '', contact_person: supplier.contact_person || '',
        phone: supplier.phone || '', email: supplier.email || '', address: supplier.address || '',
        payment_terms: supplier.payment_terms || 'cash_on_delivery', credit_limit: supplier.credit_limit || 0,
        rating: supplier.rating || 5, notes: supplier.notes || '', is_active: supplier.is_active !== false,
      });
    } else {
      setForm({
        supplier_name: '', contact_person: '', phone: '', email: '', address: '',
        payment_terms: 'cash_on_delivery', credit_limit: 0, rating: 5, notes: '', is_active: true,
      });
    }
  }, [supplier, open]);

  const handleSubmit = () => {
    if (!form.supplier_name.trim()) return;
    onSave({
      ...form,
      credit_limit: Number(form.credit_limit) || 0,
      rating: Number(form.rating) || 5,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{supplier ? 'Edit Supplier' : 'Add Supplier'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-[60vh] overflow-y-auto py-2">
          <div className="space-y-1">
            <Label>Supplier Name *</Label>
            <Input value={form.supplier_name} onChange={e => setForm(f => ({ ...f, supplier_name: e.target.value }))} placeholder="e.g. ABC Foods Ltd" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Contact Person</Label>
              <Input value={form.contact_person} onChange={e => setForm(f => ({ ...f, contact_person: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Payment Terms</Label>
              <Select value={form.payment_terms} onValueChange={v => setForm(f => ({ ...f, payment_terms: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Credit Limit</Label>
              <Input type="number" step="0.01" value={form.credit_limit} onChange={e => setForm(f => ({ ...f, credit_limit: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Rating (1-5)</Label>
              <Input type="number" min="1" max="5" step="0.5" value={form.rating} onChange={e => setForm(f => ({ ...f, rating: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Address</Label>
            <Textarea value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} rows={2} />
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!form.supplier_name.trim()}>{supplier ? 'Update' : 'Add Supplier'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}