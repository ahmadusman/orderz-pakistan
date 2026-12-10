import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const CATEGORIES = ['ingredients', 'beverages', 'packaging', 'supplies', 'other'];
const UNITS = ['kg', 'g', 'l', 'ml', 'pieces', 'boxes', 'packets'];

export default function InventoryItemDialog({ open, onClose, onSave, item, suppliers }) {
  const [form, setForm] = useState({
    item_name: '', category: 'ingredients', unit: 'kg',
    current_stock: 0, minimum_stock: 0, reorder_point: 0, reorder_quantity: 0,
    unit_cost: 0, preferred_supplier_id: '', supplier_name: '', notes: '', is_active: true,
  });

  useEffect(() => {
    if (item) {
      setForm({
        item_name: item.item_name || '', category: item.category || 'ingredients',
        unit: item.unit || 'kg', current_stock: item.current_stock || 0,
        minimum_stock: item.minimum_stock || 0, reorder_point: item.reorder_point || 0,
        reorder_quantity: item.reorder_quantity || 0, unit_cost: item.unit_cost || 0,
        preferred_supplier_id: item.preferred_supplier_id || '', supplier_name: item.supplier_name || '',
        notes: item.notes || '', is_active: item.is_active !== false,
      });
    } else {
      setForm({
        item_name: '', category: 'ingredients', unit: 'kg', current_stock: 0,
        minimum_stock: 0, reorder_point: 0, reorder_quantity: 0, unit_cost: 0,
        preferred_supplier_id: '', supplier_name: '', notes: '', is_active: true,
      });
    }
  }, [item, open]);

  const handleSubmit = () => {
    if (!form.item_name.trim()) return;
    const selectedSupplier = suppliers?.find(s => s.id === form.preferred_supplier_id);
    onSave({
      ...form,
      current_stock: Number(form.current_stock) || 0,
      minimum_stock: Number(form.minimum_stock) || 0,
      reorder_point: Number(form.reorder_point) || 0,
      reorder_quantity: Number(form.reorder_quantity) || 0,
      unit_cost: Number(form.unit_cost) || 0,
      supplier_name: selectedSupplier?.supplier_name || form.supplier_name || '',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? 'Edit Inventory Item' : 'Add Inventory Item'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-[60vh] overflow-y-auto py-2">
          <div className="space-y-1">
            <Label>Item Name *</Label>
            <Input value={form.item_name} onChange={e => setForm(f => ({ ...f, item_name: e.target.value }))} placeholder="e.g. Tomato Sauce" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Unit</Label>
              <Select value={form.unit} onValueChange={v => setForm(f => ({ ...f, unit: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Current Stock</Label>
              <Input type="number" value={form.current_stock} onChange={e => setForm(f => ({ ...f, current_stock: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Unit Cost</Label>
              <Input type="number" step="0.01" value={form.unit_cost} onChange={e => setForm(f => ({ ...f, unit_cost: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Minimum Stock (Alert)</Label>
              <Input type="number" value={form.minimum_stock} onChange={e => setForm(f => ({ ...f, minimum_stock: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Reorder Point</Label>
              <Input type="number" value={form.reorder_point} onChange={e => setForm(f => ({ ...f, reorder_point: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Reorder Quantity</Label>
              <Input type="number" value={form.reorder_quantity} onChange={e => setForm(f => ({ ...f, reorder_quantity: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Preferred Supplier</Label>
              <Select value={form.preferred_supplier_id} onValueChange={v => setForm(f => ({ ...f, preferred_supplier_id: v }))}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>None</SelectItem>
                  {(suppliers || []).map(s => <SelectItem key={s.id} value={s.id}>{s.supplier_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!form.item_name.trim()}>{item ? 'Update' : 'Add Item'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}