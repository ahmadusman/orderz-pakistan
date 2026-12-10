import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2 } from 'lucide-react';

export default function PurchaseOrderDialog({ open, onClose, onSave, suppliers, inventoryItems }) {
  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState([]);

  useEffect(() => {
    if (open) {
      setSupplierId(''); setExpectedDate(''); setNotes(''); setLineItems([]);
    }
  }, [open]);

  const addLineItem = () => {
    setLineItems(prev => [...prev, { inventory_item_id: '', item_name: '', quantity: 1, unit: 'pieces', unit_cost: 0 }]);
  };

  const updateLineItem = (idx, field, value) => {
    setLineItems(prev => prev.map((li, i) => {
      if (i !== idx) return li;
      const updated = { ...li, [field]: value };
      if (field === 'inventory_item_id') {
        const item = inventoryItems.find(it => it.id === value);
        if (item) {
          updated.item_name = item.item_name;
          updated.unit = item.unit;
          updated.unit_cost = item.unit_cost || 0;
          updated.quantity = item.reorder_quantity || 1;
        }
      }
      if (field === 'quantity' || field === 'unit_cost') {
        updated[field] = Number(value) || 0;
      }
      return updated;
    }));
  };

  const removeLineItem = (idx) => setLineItems(prev => prev.filter((_, i) => i !== idx));

  const subtotal = lineItems.reduce((sum, li) => sum + (li.quantity * li.unit_cost), 0);

  const handleSubmit = () => {
    if (!supplierId || lineItems.length === 0) return;
    const supplier = suppliers.find(s => s.id === supplierId);
    const items = lineItems.filter(li => li.inventory_item_id).map(li => ({
      ...li, subtotal: li.quantity * li.unit_cost, received_quantity: 0,
    }));
    onSave({
      supplier_id: supplierId, supplier_name: supplier?.supplier_name || '',
      expected_delivery_date: expectedDate, notes,
      items, subtotal, tax_amount: 0, total_amount: subtotal,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create Purchase Order</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-[60vh] overflow-y-auto py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Supplier *</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger><SelectValue placeholder="Select supplier" /></SelectTrigger>
                <SelectContent>
                  {(suppliers || []).map(s => <SelectItem key={s.id} value={s.id}>{s.supplier_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Expected Delivery</Label>
              <Input type="date" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} />
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <div className="bg-gray-50 px-3 py-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-700">Line Items</span>
              <Button size="sm" variant="outline" onClick={addLineItem}><Plus className="w-4 h-4 mr-1" /> Add Item</Button>
            </div>
            <div className="divide-y">
              {lineItems.length === 0 && <p className="px-3 py-4 text-sm text-gray-400 text-center">No items added yet</p>}
              {lineItems.map((li, idx) => (
                <div key={idx} className="px-3 py-2 grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5">
                    <Select value={li.inventory_item_id} onValueChange={v => updateLineItem(idx, 'inventory_item_id', v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select item" /></SelectTrigger>
                      <SelectContent>
                        {(inventoryItems || []).map(it => <SelectItem key={it.id} value={it.id}>{it.item_name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input className="col-span-2 h-8 text-xs" type="number" placeholder="Qty" value={li.quantity} onChange={e => updateLineItem(idx, 'quantity', e.target.value)} />
                  <Input className="col-span-2 h-8 text-xs" type="number" step="0.01" placeholder="Cost" value={li.unit_cost} onChange={e => updateLineItem(idx, 'unit_cost', e.target.value)} />
                  <span className="col-span-2 text-xs text-gray-600 text-right">{(li.quantity * li.unit_cost).toFixed(2)}</span>
                  <Button size="icon" variant="ghost" className="col-span-1 h-8 w-8" onClick={() => removeLineItem(idx)}><Trash2 className="w-3.5 h-3.5 text-red-500" /></Button>
                </div>
              ))}
            </div>
            {lineItems.length > 0 && (
              <div className="bg-gray-50 px-3 py-2 flex justify-between text-sm font-semibold">
                <span>Subtotal</span><span>${subtotal.toFixed(2)}</span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label>Notes</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional notes" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!supplierId || lineItems.length === 0}>Create Order</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}