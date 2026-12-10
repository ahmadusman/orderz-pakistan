import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Gift } from 'lucide-react';

export default function GiftCardCreateDialog({ open, onClose, currency }) {
  const [formData, setFormData] = useState({
    initial_balance: '',
    expiry_date: '',
    is_multi_branch: true,
    quantity: 1,
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    design_template: 'classic',
    notes: ''
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!formData.initial_balance || parseFloat(formData.initial_balance) <= 0) {
      toast.error('Please enter a valid balance');
      return;
    }
    setLoading(true);
    try {
      const { base44 } = await import('@/api/base44Client');
      await base44.functions.invoke('generateGiftCard', {
        initial_balance: parseFloat(formData.initial_balance),
        currency,
        expiry_date: formData.expiry_date || null,
        is_multi_branch: formData.is_multi_branch,
        quantity: parseInt(formData.quantity) || 1,
        customer_name: formData.customer_name,
        customer_email: formData.customer_email,
        customer_phone: formData.customer_phone,
        design_template: formData.design_template,
        notes: formData.notes
      });
      toast.success(`${parseInt(formData.quantity) || 1} gift card(s) generated successfully!`);
      setFormData({
        initial_balance: '', expiry_date: '', is_multi_branch: true, quantity: 1,
        customer_name: '', customer_email: '', customer_phone: '', design_template: 'classic', notes: ''
      });
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to generate gift card');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-purple-600" />
            Generate Gift Cards
          </DialogTitle>
          <DialogDescription>Create gift cards for customers to use at your store or any franchise branch</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Balance Amount ({currency}) *</Label>
              <Input
                type="number"
                value={formData.initial_balance}
                onChange={e => setFormData(p => ({ ...p, initial_balance: e.target.value }))}
                placeholder="e.g. 50"
                min="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Quantity</Label>
              <Input
                type="number"
                value={formData.quantity}
                onChange={e => setFormData(p => ({ ...p, quantity: e.target.value }))}
                min="1"
                max="100"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Expiry Date (optional)</Label>
            <Input
              type="date"
              value={formData.expiry_date}
              onChange={e => setFormData(p => ({ ...p, expiry_date: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
            <div>
              <Label className="cursor-pointer">Multi-Branch Redemption</Label>
              <p className="text-xs text-gray-500">Allow use at any franchise branch</p>
            </div>
            <Switch
              checked={formData.is_multi_branch}
              onCheckedChange={v => setFormData(p => ({ ...p, is_multi_branch: v }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Card Design</Label>
            <Select value={formData.design_template} onValueChange={v => setFormData(p => ({ ...p, design_template: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="classic">Classic Purple</SelectItem>
                <SelectItem value="gold">Gold Premium</SelectItem>
                <SelectItem value="festive">Festive Red</SelectItem>
                <SelectItem value="minimal">Minimal Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="border-t pt-3">
            <p className="text-sm font-medium text-gray-700 mb-2">Customer Details (optional)</p>
            <div className="grid grid-cols-1 gap-3">
              <Input
                placeholder="Customer name"
                value={formData.customer_name}
                onChange={e => setFormData(p => ({ ...p, customer_name: e.target.value }))}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder="Email"
                  value={formData.customer_email}
                  onChange={e => setFormData(p => ({ ...p, customer_email: e.target.value }))}
                />
                <Input
                  placeholder="Phone"
                  value={formData.customer_phone}
                  onChange={e => setFormData(p => ({ ...p, customer_phone: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (internal)</Label>
            <Textarea
              value={formData.notes}
              onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
              placeholder="Any internal notes..."
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={loading} className="bg-purple-600 hover:bg-purple-700">
            {loading ? 'Generating...' : 'Generate Gift Card(s)'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}