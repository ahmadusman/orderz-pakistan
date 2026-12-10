import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const BLANK = {
  reward_name: '',
  reward_description: '',
  reward_type: 'discount_percentage',
  reward_value: 10,
  points_required: 100,
  minimum_order_amount: 0,
  is_active: true,
};

export default function RewardDialog({ open, onOpenChange, reward, currency, menuItems, onSave }) {
  const [formData, setFormData] = useState(BLANK);

  useEffect(() => {
    setFormData(reward || BLANK);
  }, [reward, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{reward ? 'Edit Reward' : 'Create New Reward'}</DialogTitle>
          <DialogDescription>Set up a reward customers can redeem with their points</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Reward Name *</Label>
            <Input
              value={formData.reward_name}
              onChange={(e) => setFormData({ ...formData, reward_name: e.target.value })}
              placeholder="10% Off Your Next Order"
            />
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Input
              value={formData.reward_description}
              onChange={(e) => setFormData({ ...formData, reward_description: e.target.value })}
              placeholder="Get 10% discount on any order"
            />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Reward Type *</Label>
              <Select value={formData.reward_type} onValueChange={(value) => setFormData({ ...formData, reward_type: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="discount_percentage">Percentage Discount</SelectItem>
                  <SelectItem value="discount_fixed">Fixed Amount Discount</SelectItem>
                  <SelectItem value="free_item">Free Menu Item</SelectItem>
                  <SelectItem value="free_delivery">Free Delivery</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(formData.reward_type === 'discount_percentage' || formData.reward_type === 'discount_fixed') && (
              <div className="space-y-2">
                <Label>Discount Value *</Label>
                <Input
                  type="number"
                  value={formData.reward_value}
                  onChange={(e) => setFormData({ ...formData, reward_value: parseFloat(e.target.value) })}
                  placeholder={formData.reward_type === 'discount_percentage' ? '10' : '50'}
                />
                <p className="text-xs text-gray-500">
                  {formData.reward_type === 'discount_percentage' ? 'Percentage off' : `${currency} off`}
                </p>
              </div>
            )}

            {formData.reward_type === 'free_item' && (
              <div className="space-y-2">
                <Label>Free Item</Label>
                <Select value={formData.free_item_id} onValueChange={(value) => setFormData({ ...formData, free_item_id: value })}>
                  <SelectTrigger><SelectValue placeholder="Select menu item" /></SelectTrigger>
                  <SelectContent>
                    {menuItems.map(item => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name} ({currency} {item.base_price})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Points Required *</Label>
              <Input
                type="number"
                value={formData.points_required}
                onChange={(e) => setFormData({ ...formData, points_required: parseInt(e.target.value) })}
                min="1"
              />
            </div>

            <div className="space-y-2">
              <Label>Minimum Order Amount</Label>
              <Input
                type="number"
                value={formData.minimum_order_amount}
                onChange={(e) => setFormData({ ...formData, minimum_order_amount: parseFloat(e.target.value) || 0 })}
                min="0"
              />
              <p className="text-xs text-gray-500">0 = No minimum</p>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <Label>Active</Label>
            <Switch
              checked={formData.is_active}
              onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button onClick={() => onOpenChange(false)} variant="outline" className="flex-1">
              Cancel
            </Button>
            <Button onClick={() => onSave(formData)} className="flex-1 bg-purple-600 hover:bg-purple-700">
              {reward ? 'Update Reward' : 'Create Reward'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}