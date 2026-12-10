import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Percent, DollarSign } from 'lucide-react';

export default function CouponDialog({ children, vendorId, coupon = null }) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    code: '',
    description: '',
    discount_type: 'percentage',
    discount_value: 0,
    minimum_order: 0,
    maximum_discount: null,
    usage_limit: null,
    valid_from: '',
    valid_until: '',
    is_active: true,
    applicable_to: 'all'
  });
  const [error, setError] = useState('');
  
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) {
      if (coupon) {
        setFormData({
          code: coupon.code || '',
          description: coupon.description || '',
          discount_type: coupon.discount_type || 'percentage',
          discount_value: coupon.discount_value || 0,
          minimum_order: coupon.minimum_order || 0,
          maximum_discount: coupon.maximum_discount || null,
          usage_limit: coupon.usage_limit || null,
          valid_from: coupon.valid_from || '',
          valid_until: coupon.valid_until || '',
          is_active: coupon.is_active ?? true,
          applicable_to: coupon.applicable_to || 'all'
        });
      } else {
        setFormData({
          code: '',
          description: '',
          discount_type: 'percentage',
          discount_value: 0,
          minimum_order: 0,
          maximum_discount: null,
          usage_limit: null,
          valid_from: '',
          valid_until: '',
          is_active: true,
          applicable_to: 'all'
        });
      }
      setError('');
    }
  }, [open, coupon]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (coupon) {
        return await base44.entities.Coupon.update(coupon.id, data);
      } else {
        return await base44.entities.Coupon.create({ ...data, vendor_id: vendorId, usage_count: 0 });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-coupons'] });
      setOpen(false);
    },
    onError: (error) => {
      setError(error.message || 'Failed to save coupon. Please try again.');
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    
    if (!formData.code || formData.code.trim() === '') {
      setError('Coupon code is required');
      return;
    }

    if (formData.discount_value <= 0) {
      setError('Discount value must be greater than 0');
      return;
    }

    if (formData.discount_type === 'percentage' && formData.discount_value > 100) {
      setError('Percentage discount cannot exceed 100%');
      return;
    }

    // Clean up the data
    const cleanData = {
      ...formData,
      code: formData.code.toUpperCase().trim(),
      maximum_discount: formData.maximum_discount || null,
      usage_limit: formData.usage_limit || null
    };

    saveMutation.mutate(cleanData);
  };

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData(prev => ({ ...prev, code }));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{coupon ? 'Edit Coupon' : 'Create Coupon'}</DialogTitle>
          <DialogDescription>
            Create discount coupons for your customers
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2 col-span-2">
              <Label htmlFor="code">Coupon Code *</Label>
              <div className="flex gap-2">
                <Input
                  id="code"
                  value={formData.code}
                  onChange={(e) => setFormData(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                  required
                  placeholder="e.g., SAVE10, WELCOME20"
                  maxLength={20}
                />
                <Button type="button" variant="outline" onClick={generateRandomCode}>
                  Generate
                </Button>
              </div>
            </div>

            <div className="space-y-2 col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Brief description of this coupon"
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="discount_type">Discount Type *</Label>
              <Select
                value={formData.discount_type}
                onValueChange={(value) => setFormData(prev => ({ ...prev, discount_type: value }))}
              >
                <SelectTrigger id="discount_type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">
                    <div className="flex items-center gap-2">
                      <Percent className="w-4 h-4" />
                      Percentage (%)
                    </div>
                  </SelectItem>
                  <SelectItem value="fixed">
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-4 h-4" />
                      Fixed Amount
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="discount_value">
                Discount Value * {formData.discount_type === 'percentage' ? '(%)' : '(Amount)'}
              </Label>
              <Input
                id="discount_value"
                type="number"
                step={formData.discount_type === 'percentage' ? '1' : '0.01'}
                min="0"
                max={formData.discount_type === 'percentage' ? '100' : undefined}
                value={formData.discount_value}
                onChange={(e) => setFormData(prev => ({ ...prev, discount_value: parseFloat(e.target.value) || 0 }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="minimum_order">Minimum Order Amount</Label>
              <Input
                id="minimum_order"
                type="number"
                step="0.01"
                min="0"
                value={formData.minimum_order}
                onChange={(e) => setFormData(prev => ({ ...prev, minimum_order: parseFloat(e.target.value) || 0 }))}
              />
            </div>

            {formData.discount_type === 'percentage' && (
              <div className="space-y-2">
                <Label htmlFor="maximum_discount">Maximum Discount (optional)</Label>
                <Input
                  id="maximum_discount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.maximum_discount || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, maximum_discount: e.target.value ? parseFloat(e.target.value) : null }))}
                  placeholder="No limit"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="usage_limit">Usage Limit (optional)</Label>
              <Input
                id="usage_limit"
                type="number"
                min="1"
                value={formData.usage_limit || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, usage_limit: e.target.value ? parseInt(e.target.value) : null }))}
                placeholder="Unlimited"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="valid_from">Valid From</Label>
              <Input
                id="valid_from"
                type="date"
                value={formData.valid_from || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, valid_from: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="valid_until">Valid Until</Label>
              <Input
                id="valid_until"
                type="date"
                value={formData.valid_until || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, valid_until: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="applicable_to">Applicable To</Label>
              <Select
                value={formData.applicable_to}
                onValueChange={(value) => setFormData(prev => ({ ...prev, applicable_to: value }))}
              >
                <SelectTrigger id="applicable_to">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Orders</SelectItem>
                  <SelectItem value="delivery">Delivery Only</SelectItem>
                  <SelectItem value="pickup">Pickup Only</SelectItem>
                  <SelectItem value="dine_in">Dine-In Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between py-2 col-span-2">
              <Label htmlFor="active">Active</Label>
              <Switch
                id="active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
              />
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-900">
              <strong>💡 Preview:</strong> {formData.code || 'COUPON'} - 
              {formData.discount_type === 'percentage' 
                ? ` ${formData.discount_value}% off` 
                : ` Fixed ${formData.discount_value} off`}
              {formData.minimum_order > 0 && ` on orders above ${formData.minimum_order}`}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setOpen(false)}
              disabled={saveMutation.isPending}
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? 'Saving...' : 'Save Coupon'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}