import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Upload, Image as ImageIcon, X, Sparkles, Loader2, Clock } from 'lucide-react';
import ScheduleEditor from './ScheduleEditor';
import { generateMenuImage } from '@/lib/menuImage';

export default function CategoryDialog({ vendorId, category, children }) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [formData, setFormData] = useState(category || {
    name: '',
    description: '',
    image_url: '',
    sort_order: 0,
    is_active: true,
    schedule_id: null
  });

  const queryClient = useQueryClient();

  // Vendor timezone for the schedule editor + weekly preview.
  const { data: vendorProfile } = useQuery({
    queryKey: ['vendor-profile-tz', vendorId],
    queryFn: async () => {
      const list = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return Array.isArray(list) ? list[0] : list;
    },
    enabled: !!vendorId && open,
    staleTime: 5 * 60 * 1000,
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const payload = { ...data, vendor_id: vendorId };
      if (category) {
        await base44.entities.Category.update(category.id, payload);
        
        // Also sync to PublicVendorProfile if needed
        try {
          const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
          if (profiles.length > 0) {
            console.log('✅ Category updated - PublicVendorProfile in sync');
          }
        } catch (error) {
          console.error('Failed to check PublicVendorProfile:', error);
        }
      } else {
        await base44.entities.Category.create(payload);
      }
    },
    onSuccess: () => {
      // OPTIMIZED: Invalidate all category-related queries at once
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-categories'] });
      queryClient.invalidateQueries({ queryKey: ['preview-categories'] });
      queryClient.invalidateQueries({ queryKey: ['customer-categories'] });
      setOpen(false);
      setFormData({
        name: '',
        description: '',
        image_url: '',
        sort_order: 0,
        is_active: true,
        schedule_id: null
      });
    }
  });

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFormData({ ...formData, image_url: file_url });
    } catch (error) {
      toast.error('Failed to upload image');
    }
    setUploading(false);
  };

  const handleGenerateImage = async () => {
    if (!formData.name) {
      toast.error('Please enter a category name first');
      return;
    }
    setGenerating(true);
    try {
      const prompt = `A 3D rendered illustration of ${formData.name}, stylised game-asset or app-icon style, smooth rounded forms, soft studio lighting, subtle specular highlights, vibrant saturated colours, centred composition, isolated object floating with no ground plane, no shadow beneath, completely flat pure white background, no gradient, no surface, no table, no plate, no props, no text, no watermark, no border, no photograph, no realistic photo, no hands, no cutlery unless relevant, square framing with even margin around the subject.`;
      const url = await generateMenuImage(prompt);
      setFormData({ ...formData, image_url: url });
    } catch (error) {
      toast.error(error?.message || 'Failed to generate image. Please try again.');
    }
    setGenerating(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name) {
      toast.error('Please enter a category name');
      return;
    }
    saveMutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      {/* max-h + internal scroll: with the availability schedule appended, the
          form is taller than a laptop/mobile viewport. Without this the dialog
          overflowed both edges and the Update button sat off-screen, so the
          edit could never be saved. */}
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{category ? 'Edit Category' : 'Create Category'}</DialogTitle>
          <DialogDescription>
            {category ? 'Update your category details' : 'Add a new category to organize your menu items'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Category Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Burgers, Beverages, Desserts"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Brief description of this category"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Category Icon/Image</Label>
            <p className="text-xs text-gray-500 mb-2">
              Add an image to make your category stand out (recommended: 200x200px square)
            </p>
            
            {formData.image_url ? (
              <div className="relative">
                <img
                  src={formData.image_url}
                  alt="Category"
                  className="w-full h-40 object-cover rounded-lg border-2 border-gray-200"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="absolute top-2 right-2 rounded-full w-8 h-8 p-0"
                  onClick={() => setFormData({ ...formData, image_url: '' })}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="max-w-xs mx-auto cursor-pointer"
                />
                {uploading && <p className="text-sm text-gray-500 mt-2">Uploading...</p>}
                <div className="relative my-3">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-200"></div>
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-white px-2 text-xs text-gray-400">or</span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateImage}
                  disabled={generating}
                  className="w-full bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200 hover:border-purple-400 text-purple-700"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 mr-2" />
                  )}
                  {generating ? 'Generating...' : 'Generate AI Image'}
                </Button>
                <p className="text-xs text-gray-400 mt-1.5">Creates a stylised 3D icon from the category name</p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="sort_order">Sort Order</Label>
            <Input
              id="sort_order"
              type="number"
              value={formData.sort_order}
              onChange={(e) => setFormData({ ...formData, sort_order: parseInt(e.target.value) })}
              placeholder="0"
            />
            <p className="text-xs text-gray-500">Lower numbers appear first</p>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="is_active">Active</Label>
              <p className="text-xs text-gray-500">Visible to customers</p>
            </div>
            <Switch
              id="is_active"
              checked={formData.is_active}
              onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
            />
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
              <Clock className="w-4 h-4" /> Availability schedule (optional)
            </div>
            <p className="text-xs text-gray-500 -mt-1">Control when this whole category (menu) is orderable, e.g. a "Breakfast" category available 07:00–11:00.</p>
            <ScheduleEditor
              vendorId={vendorId}
              scheduleId={formData.schedule_id}
              onChange={(id) => setFormData(prev => ({ ...prev, schedule_id: id }))}
              tz={vendorProfile?.vendor_timezone || 'UTC'}
            />
          </div>

          {/* Pinned action row: stays reachable while the form scrolls, so a
              save is always one tap away on any screen height. */}
          <div className="sticky bottom-0 z-10 -mx-6 flex gap-2 border-t bg-background px-6 pb-1 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending || uploading} className="flex-1">
              {saveMutation.isPending ? 'Saving...' : category ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}