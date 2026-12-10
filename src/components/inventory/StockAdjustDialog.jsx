import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const TYPES = [
  { value: 'in', label: 'Stock In (Purchase/Return)', sign: 1 },
  { value: 'out', label: 'Stock Out (Usage)', sign: -1 },
  { value: 'waste', label: 'Waste / Spoilage', sign: -1 },
  { value: 'adjustment', label: 'Adjustment (Set Exact)', sign: 0 },
];

export default function StockAdjustDialog({ open, onClose, onSave, item }) {
  const [type, setType] = useState('in');
  const [quantity, setQuantity] = useState(0);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) { setType('in'); setQuantity(0); setReason(''); setNotes(''); }
  }, [open]);

  if (!item) return null;

  const handleSubmit = () => {
    const qty = Number(quantity) || 0;
    if (qty <= 0 && type !== 'adjustment') return;
    onSave({ type, quantity: qty, reason, notes });
  };

  const typeConfig = TYPES.find(t => t.value === type);
  const newBalance = type === 'adjustment'
    ? (Number(quantity) || 0)
    : item.current_stock + (typeConfig.sign * (Number(quantity) || 0));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust Stock — {item.item_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="bg-gray-50 rounded-lg p-3 text-sm flex justify-between">
            <span className="text-gray-500">Current Stock</span>
            <span className="font-semibold">{item.current_stock} {item.unit}</span>
          </div>
          <div className="space-y-1">
            <Label>Transaction Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{type === 'adjustment' ? 'New Exact Quantity' : 'Quantity'}</Label>
            <Input type="number" step="0.01" value={quantity} onChange={e => setQuantity(e.target.value)} autoFocus />
          </div>
          <div className="bg-blue-50 rounded-lg p-3 text-sm flex justify-between">
            <span className="text-blue-600">New Balance</span>
            <span className="font-bold text-blue-700">{newBalance} {item.unit}</span>
          </div>
          <div className="space-y-1">
            <Label>Reason</Label>
            <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Weekly usage, Delivery received" />
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={quantity <= 0 && type !== 'adjustment'}>Save Transaction</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}