import { toast, confirmDialog, promptDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, X, Tag, Package, Settings, Layers, Info, AlertCircle, Check, Save, FolderOpen, Sparkles, Clock } from 'lucide-react';
import { normalizePackage } from '@/lib/packageTier';
import { vendorScope } from '@/lib/vendorScope';
import { generateMenuImage } from '@/lib/menuImage';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Badge } from '@/components/ui/badge';
import AICustomizationButton from './AICustomizationButton';
import ScheduleEditor from './ScheduleEditor';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';

export default function MenuItemDialog({ children, vendorId, categoryId, categories, editItem = null, item = null }) {
  const [open, setOpen] = useState(false);
  
  // Use editItem if provided, otherwise use item (for backward compatibility)
  const itemToEdit = editItem || item;
  
  const [formData, setFormData] = useState({
    // Must-have fields
    name: itemToEdit?.name || '',
    description: itemToEdit?.description || '',
    category_id: itemToEdit?.category_id || categoryId || '',
    base_price: itemToEdit?.base_price || 0,
    image_url: itemToEdit?.image_url || '',
    is_available: itemToEdit?.is_available ?? true,
    is_featured: itemToEdit?.is_featured ?? false,
    is_halal: itemToEdit?.is_halal ?? false,
    is_vege: itemToEdit?.is_vege ?? false,
    sort_order: itemToEdit?.sort_order || 0,
    
    // Discount
    has_discount: itemToEdit?.has_discount || false,
    discount_type: itemToEdit?.discount_type || 'percentage',
    discount_value: itemToEdit?.discount_value || 0,
    
    // Optional: Size Variations (backward compatible with old "variations")
    size_variations: itemToEdit?.size_variations || itemToEdit?.variations || [],
    
    // Optional: Customization Groups (NEW)
    customization_groups: itemToEdit?.customization_groups || [],
    
    // Optional: Add-ons/Extras (backward compatible with old "addons")
    addons: itemToEdit?.addons || [],

    // Optional: Quick Preferences (NEW)
    preferences: itemToEdit?.preferences || [],

    // Optional: Combo suggestions (NEW)
    combo_suggestions: itemToEdit?.combo_suggestions || [],
    
    // Barcode
    barcode: itemToEdit?.barcode || '',

    // Availability schedule
    schedule_id: itemToEdit?.schedule_id || null,

    // Optional: Tags
    tags: itemToEdit?.tags || [],
    
    // Optional: Additional info
    preparation_time: itemToEdit?.preparation_time || 15,
    serves: itemToEdit?.serves || '',
    ingredients: itemToEdit?.ingredients || [],
    allergens: itemToEdit?.allergens || [],
    nutritional_info: itemToEdit?.nutritional_info || {}
  });
  
  // Update form data when editItem changes
  React.useEffect(() => {
    if (itemToEdit) {
      setFormData({
        name: itemToEdit?.name || '',
        description: itemToEdit?.description || '',
        category_id: itemToEdit?.category_id || categoryId || '',
        base_price: itemToEdit?.base_price || 0,
        image_url: itemToEdit?.image_url || '',
        is_available: itemToEdit?.is_available ?? true,
        is_featured: itemToEdit?.is_featured ?? false,
        is_halal: itemToEdit?.is_halal ?? false,
        is_vege: itemToEdit?.is_vege ?? false,
        sort_order: itemToEdit?.sort_order || 0,
        has_discount: itemToEdit?.has_discount || false,
        discount_type: itemToEdit?.discount_type || 'percentage',
        discount_value: itemToEdit?.discount_value || 0,
        size_variations: itemToEdit?.size_variations || itemToEdit?.variations || [],
        customization_groups: itemToEdit?.customization_groups || [],
        addons: itemToEdit?.addons || [],
        preferences: itemToEdit?.preferences || [],
        combo_suggestions: itemToEdit?.combo_suggestions || [],
        barcode: itemToEdit?.barcode || '',
        schedule_id: itemToEdit?.schedule_id || null,
        tags: itemToEdit?.tags || [],
        preparation_time: itemToEdit?.preparation_time || 15,
        serves: itemToEdit?.serves || '',
        ingredients: itemToEdit?.ingredients || [],
        allergens: itemToEdit?.allergens || [],
        nutritional_info: itemToEdit?.nutritional_info || {}
      });
    }
  }, [itemToEdit, categoryId]);
  const [uploading, setUploading] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [activeTab, setActiveTab] = useState('basic');
  const [showAddNewAddon, setShowAddNewAddon] = useState(false);
  const { effectiveUser } = useEffectiveVendor();

  const queryClient = useQueryClient();

  // Fetch all menu items to extract existing add-ons
  const { data: allMenuItems = [] } = useQuery({
    queryKey: ['all-menu-items-for-addons', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId }),
    enabled: !!vendorId && open,
    staleTime: 5 * 60 * 1000
  });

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

  // Fetch saved templates
  const { data: savedTemplates = [] } = useQuery({
    queryKey: ['menu-templates', vendorId],
    queryFn: () => base44.entities.MenuTemplate.filter({ vendor_id: vendorId }),
    enabled: !!vendorId && open,
    staleTime: 5 * 60 * 1000
  });

  const sizeTemplates = savedTemplates.filter(t => t.template_type === 'size_variation');
  const customizationTemplates = savedTemplates.filter(t => t.template_type === 'customization_group');
  const addonTemplates = savedTemplates.filter(t => t.template_type === 'addon');

  // Save template mutation
  const saveTemplateMutation = useMutation({
    mutationFn: (data) => base44.entities.MenuTemplate.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-templates'] });
    }
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (id) => base44.entities.MenuTemplate.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-templates'] });
    }
  });

  // Save current size variations as template
  const saveSizeTemplate = async () => {
    const templateName = await promptDialog({ title: 'Enter a name', body: 'Enter a name for this size template (e.g., "Drink Sizes", "Pizza Sizes"):', confirmLabel: 'Save', cancelLabel: 'Cancel' });
    if (!templateName) return;
    
    saveTemplateMutation.mutate({
      vendor_id: vendorId,
      template_type: 'size_variation',
      name: templateName,
      data: { variations: formData.size_variations }
    });
  };

  // Load size template
  const loadSizeTemplate = (template) => {
    setFormData(prev => ({
      ...prev,
      size_variations: template.data.variations || []
    }));
  };

  // Save current customization group as template
  const saveCustomizationTemplate = async (groupIndex) => {
    const group = formData.customization_groups[groupIndex];
    const templateName = await promptDialog({ title: 'Enter a name', body: `Enter a name for this customization template (e.g., "${group.name || 'Customization'}"):`, confirmLabel: 'Save', cancelLabel: 'Cancel' });
    if (!templateName) return;
    
    saveTemplateMutation.mutate({
      vendor_id: vendorId,
      template_type: 'customization_group',
      name: templateName,
      data: { group: group }
    });
  };

  // Load customization template
  const loadCustomizationTemplate = (template) => {
    const newGroup = {
      ...template.data.group,
      id: `group_${Date.now()}`
    };
    setFormData(prev => ({
      ...prev,
      customization_groups: [...prev.customization_groups, newGroup]
    }));
  };

  // Save current add-ons as template
  const saveAddonTemplate = async () => {
    if (formData.addons.length === 0) {
      toast.error('Please add at least one add-on before saving as template');
      return;
    }
    const templateName = await promptDialog({ title: 'Enter a name', body: 'Enter a name for this add-ons template (e.g., "Pizza Toppings", "Burger Extras"):', confirmLabel: 'Save', cancelLabel: 'Cancel' });
    if (!templateName) return;
    
    saveTemplateMutation.mutate({
      vendor_id: vendorId,
      template_type: 'addon',
      name: templateName,
      data: { addons: formData.addons }
    });
  };

  // Load add-on template
  const loadAddonTemplate = (template) => {
    const newAddons = template.data.addons || [];
    // Merge with existing addons, avoiding duplicates
    const mergedAddons = [...formData.addons];
    newAddons.forEach(newAddon => {
      const exists = mergedAddons.some(
        a => a.name.toLowerCase() === newAddon.name.toLowerCase() && a.price === newAddon.price
      );
      if (!exists) {
        mergedAddons.push(newAddon);
      }
    });
    setFormData(prev => ({
      ...prev,
      addons: mergedAddons
    }));
  };

  // Extract unique add-ons from all menu items
  const existingAddons = React.useMemo(() => {
    const addonsMap = new Map();
    allMenuItems.forEach(item => {
      if (item.addons && Array.isArray(item.addons)) {
        item.addons.forEach(addon => {
          if (addon.name) {
            // Use both name and price to create a unique key
            const key = `${addon.name.toLowerCase()}-${addon.price}`;
            if (!addonsMap.has(key)) {
              addonsMap.set(key, addon);
            }
          }
        });
      }
    });
    return Array.from(addonsMap.values());
  }, [allMenuItems]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (itemToEdit) {
        return base44.entities.MenuItem.update(itemToEdit.id, data);
      } else {
        return base44.entities.MenuItem.create({ ...data, ...vendorScope(vendorId) });
      }
    },
    onSuccess: () => {
      // OPTIMIZED: Invalidate all related queries at once
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-menu-items'] });
      queryClient.invalidateQueries({ queryKey: ['menuItems'] }); // For waiter interface
      queryClient.invalidateQueries({ queryKey: ['customer-menu'] }); // For customer menu
      queryClient.invalidateQueries({ queryKey: ['all-menu-items-for-addons'] }); // Invalidate existing addons cache
      setOpen(false);
    }
  });

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFormData(prev => ({ ...prev, image_url: file_url }));
    } catch (error) {
      console.error('Upload failed:', error);
    }
    setUploading(false);
  };

  const handleGenerateAIImage = async () => {
    if (!formData.name) {
      toast.error('Please enter an item name first');
      return;
    }

    setGeneratingImage(true);
    try {
      const prompt = `Professional food photography of "${formData.name}"${formData.description ? `, ${formData.description}` : ''}. Shot from above on a clean ceramic plate, appetizing, vibrant colors, soft natural lighting, shallow depth of field, high-end restaurant menu style, photorealistic, 4k.`;
      const url = await generateMenuImage(prompt);
      setFormData(prev => ({ ...prev, image_url: url }));
    } catch (error) {
      console.error('AI image generation failed:', error);
      toast.error(error?.message || 'Failed to generate image. Please try again.');
    }
    setGeneratingImage(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Check package limits for Starter (free) users (only for new items).
    // Use the EFFECTIVE vendor (not the session user) so an admin impersonating a
    // Starter vendor is still capped — the session user's plan is irrelevant.
    if (!itemToEdit) {
      try {
        const existingItems = await base44.entities.MenuItem.filter({ vendor_id: vendorId });
        if (normalizePackage(effectiveUser?.subscription_package) === 'starter' && existingItems.length >= 10) {
          toast.info(`Starter plan limit reached!\n\nYou can have up to 10 menu items on the free Starter plan.\n\nPlease upgrade to Standard for unlimited items.`);
          return;
        }
      } catch (error) {
        console.error('Failed to check package limits:', error);
      }
    }

    saveMutation.mutate(formData);
  };

  // Size Variations handlers
  const addSizeVariation = () => {
    setFormData(prev => ({
      ...prev,
      size_variations: [...prev.size_variations, { name: '', price_adjustment: 0 }]
    }));
  };

  const removeSizeVariation = (index) => {
    setFormData(prev => ({
      ...prev,
      size_variations: prev.size_variations.filter((_, i) => i !== index)
    }));
  };

  const updateSizeVariation = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      size_variations: prev.size_variations.map((v, i) => 
        i === index ? { ...v, [field]: field === 'price_adjustment' ? parseFloat(value) || 0 : value } : v
      )
    }));
  };

  // Customization Groups handlers
  const addCustomizationGroup = () => {
    setFormData(prev => ({
      ...prev,
      customization_groups: [...prev.customization_groups, {
        id: `group_${Date.now()}`,
        name: '',
        is_required: false,
        selection_type: 'single',
        min_selections: 0,
        max_selections: 1,
        options: []
      }]
    }));
  };

  const removeCustomizationGroup = (groupIndex) => {
    setFormData(prev => ({
      ...prev,
      customization_groups: prev.customization_groups.filter((_, i) => i !== groupIndex)
    }));
  };

  const updateCustomizationGroup = (groupIndex, field, value) => {
    setFormData(prev => ({
      ...prev,
      customization_groups: prev.customization_groups.map((g, i) => 
        i === groupIndex ? { ...g, [field]: value } : g
      )
    }));
  };

  const addCustomizationOption = (groupIndex) => {
    setFormData(prev => ({
      ...prev,
      customization_groups: prev.customization_groups.map((g, i) => 
        i === groupIndex ? {
          ...g,
          options: [...g.options, { name: '', price_adjustment: 0, is_default: false }]
        } : g
      )
    }));
  };

  const removeCustomizationOption = (groupIndex, optionIndex) => {
    setFormData(prev => ({
      ...prev,
      customization_groups: prev.customization_groups.map((g, i) => 
        i === groupIndex ? {
          ...g,
          options: g.options.filter((_, oi) => oi !== optionIndex)
        } : g
      )
    }));
  };

  const updateCustomizationOption = (groupIndex, optionIndex, field, value) => {
    setFormData(prev => ({
      ...prev,
      customization_groups: prev.customization_groups.map((g, i) => 
        i === groupIndex ? {
          ...g,
          options: g.options.map((o, oi) => 
            oi === optionIndex ? { 
              ...o, 
              [field]: field === 'price_adjustment' ? parseFloat(value) || 0 : value 
            } : o
          )
        } : g
      )
    }));
  };

  // Add-ons handlers
  const addExistingAddon = (existingAddon) => {
    // Check if addon already exists in formData.addons (case-insensitive name & price)
    const alreadyAdded = formData.addons.some(
      a => a.name.toLowerCase() === existingAddon.name.toLowerCase() && a.price === existingAddon.price
    );
    
    if (!alreadyAdded) {
      setFormData(prev => ({
        ...prev,
        addons: [...prev.addons, { name: existingAddon.name, price: existingAddon.price }]
      }));
    }
  };

  const addAddon = () => {
    setFormData(prev => ({
      ...prev,
      addons: [...prev.addons, { name: '', price: 0 }]
    }));
    setShowAddNewAddon(true); // Indicate that a new, empty addon was added
  };

  const removeAddon = (index) => {
    setFormData(prev => ({
      ...prev,
      addons: prev.addons.filter((_, i) => i !== index)
    }));
  };

  const updateAddon = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      addons: prev.addons.map((a, i) => 
        i === index ? { ...a, [field]: field === 'price' ? parseFloat(value) || 0 : value } : a
      )
    }));
  };

  const calculateDiscountedPrice = () => {
    if (!formData.has_discount || formData.discount_value <= 0) return formData.base_price;
    
    if (formData.discount_type === 'percentage') {
      return formData.base_price - (formData.base_price * formData.discount_value / 100);
    } else {
      return formData.base_price - formData.discount_value;
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">{itemToEdit ? 'Edit Menu Item' : 'Add Menu Item'}</DialogTitle>
          <DialogDescription>
            Complete the required fields (*) and add optional customizations to create your menu item
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="basic">
                <Info className="w-4 h-4 mr-2" />
                Basic Info *
              </TabsTrigger>
              <TabsTrigger value="customization">
                <Settings className="w-4 h-4 mr-2" />
                Customization
              </TabsTrigger>
              <TabsTrigger value="extras">
                <Plus className="w-4 h-4 mr-2" />
                Extras & Add-ons
              </TabsTrigger>
              <TabsTrigger value="availability">
                <Clock className="w-4 h-4 mr-2" />
                Availability
              </TabsTrigger>
              <TabsTrigger value="additional">
                <Layers className="w-4 h-4 mr-2" />
                Additional Info
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: BASIC INFO (REQUIRED) */}
            <TabsContent value="basic" className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-blue-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  <strong>Required:</strong> These fields are mandatory to create a menu item
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Item Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    required
                    placeholder="e.g., Chicken Biryani"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="category">Category *</Label>
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, category_id: value }))}
                    required
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description *</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe your item"
                  rows={3}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="barcode">Barcode / SKU</Label>
                {/* Barcode scanners send an Enter suffix after the digits. Block it here
                    so a scan fills the field without submitting the form mid-edit. */}
                <Input
                  id="barcode"
                  value={formData.barcode}
                  onChange={(e) => setFormData(prev => ({ ...prev, barcode: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  placeholder="Scan or type barcode (e.g., 8901234567890)"
                />
                <p className="text-xs text-gray-500">Click here and scan the item's barcode, or type it.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="base_price">Base Price *</Label>
                <Input
                  id="base_price"
                  type="number"
                  step="0.01"
                  value={formData.base_price}
                  onChange={(e) => setFormData(prev => ({ ...prev, base_price: parseFloat(e.target.value) || 0 }))}
                  required
                />
              </div>

              {/* Special Offer */}
              <div className="border-2 border-orange-200 rounded-lg p-4 bg-orange-50">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Tag className="w-5 h-5 text-orange-600" />
                    <Label htmlFor="has_discount" className="font-bold text-orange-900">
                      Special Offer / Discount
                    </Label>
                  </div>
                  <Switch
                    id="has_discount"
                    checked={formData.has_discount}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, has_discount: checked }))}
                  />
                </div>

                {formData.has_discount && (
                  <div className="space-y-3 mt-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="discount_type">Discount Type</Label>
                        <Select
                          value={formData.discount_type}
                          onValueChange={(value) => setFormData(prev => ({ ...prev, discount_type: value }))}
                        >
                          <SelectTrigger id="discount_type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="percentage">Percentage (%)</SelectItem>
                            <SelectItem value="fixed">Fixed Amount</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="discount_value">
                          {formData.discount_type === 'percentage' ? 'Discount %' : 'Discount Amount'}
                        </Label>
                        <Input
                          id="discount_value"
                          type="number"
                          step={formData.discount_type === 'percentage' ? '1' : '0.01'}
                          max={formData.discount_type === 'percentage' ? '100' : undefined}
                          value={formData.discount_value}
                          onChange={(e) => setFormData(prev => ({ ...prev, discount_value: parseFloat(e.target.value) || 0 }))}
                        />
                      </div>
                    </div>

                    {formData.discount_value > 0 && (
                      <div className="bg-white rounded-lg p-3 border border-orange-300">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-gray-600">Original Price:</p>
                            <p className="text-lg font-bold line-through text-gray-500">
                              ${formData.base_price.toFixed(2)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-gray-600">Sale Price:</p>
                            <p className="text-2xl font-bold text-green-600">
                              ${calculateDiscountedPrice().toFixed(2)}
                            </p>
                          </div>
                          <div className="bg-red-500 text-white px-3 py-2 rounded-full">
                            <p className="text-xs font-bold">
                              {formData.discount_type === 'percentage' 
                                ? `${formData.discount_value}% OFF` 
                                : `$${formData.discount_value} OFF`}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label>Item Image *</Label>
                <div className="flex items-center gap-4">
                  {formData.image_url && (
                    <img src={formData.image_url} alt="Preview" className="w-20 h-20 object-cover rounded-lg" />
                  )}
                  <div className="flex-1 space-y-2">
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploading}
                      className="cursor-pointer"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleGenerateAIImage}
                      disabled={generatingImage || uploading}
                      className="w-full border-purple-300 text-purple-700 hover:bg-purple-50"
                    >
                      <Sparkles className="w-4 h-4 mr-2" />
                      {generatingImage ? 'Generating AI Image...' : 'Generate AI Image from Description'}
                    </Button>
                    {generatingImage && <p className="text-sm text-purple-500 mt-1">Creating a professional photo from your item description...</p>}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between py-2">
                  <Label htmlFor="available">Available</Label>
                  <Switch
                    id="available"
                    checked={formData.is_available}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_available: checked }))}
                  />
                </div>

                <div className="flex items-center justify-between py-2">
                  <Label htmlFor="featured">Featured</Label>
                  <Switch
                    id="featured"
                    checked={formData.is_featured}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_featured: checked }))}
                  />
                </div>

                <div className="flex items-center justify-between py-2 bg-green-50 px-3 rounded-lg">
                  <Label htmlFor="halal" className="text-green-700 font-semibold">✓ Halal</Label>
                  <Switch
                    id="halal"
                    checked={formData.is_halal}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_halal: checked }))}
                  />
                </div>

                <div className="flex items-center justify-between py-2 bg-green-50 px-3 rounded-lg">
                  <Label htmlFor="vege" className="text-green-700 font-semibold">🌱 Vege</Label>
                  <Switch
                    id="vege"
                    checked={formData.is_vege}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_vege: checked }))}
                  />
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: CUSTOMIZATION (OPTIONAL) */}
            <TabsContent value="customization" className="space-y-6">
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-purple-900">
                  <strong>Optional:</strong> Add quick preferences (No X, Extra Y) and detailed customization groups (protein, spice level, etc.)
                </p>
              </div>

              {/* Quick Preferences */}
              <div className="border-2 border-green-200 rounded-lg p-4 bg-green-50">
                <div className="mb-3">
                  <Label className="text-base font-bold text-green-900">Quick Preferences</Label>
                  <p className="text-xs text-green-700 mt-1">
                    Toggle the preferences customers can choose for this item
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { name: 'No Onions', type: 'remove' },
                    { name: 'Extra Cheese', type: 'add' },
                    { name: 'Less Spicy', type: 'adjust' },
                    { name: 'No Mayo', type: 'remove' },
                    { name: 'Extra Sauce', type: 'add' },
                    { name: 'Well Done', type: 'adjust' }
                  ].map((pref) => {
                    const isActive = formData.preferences.some(p => p.name === pref.name);
                    return (
                      <div key={pref.name} className="flex items-center justify-between bg-white rounded-lg px-4 py-3 border border-green-200">
                        <Label className="text-sm font-medium text-green-900 cursor-pointer">{pref.name}</Label>
                        <Switch
                          checked={isActive}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setFormData(prev => ({
                                ...prev,
                                preferences: [...prev.preferences, { name: pref.name, type: pref.type, price_adjustment: 0 }]
                              }));
                            } else {
                              setFormData(prev => ({
                                ...prev,
                                preferences: prev.preferences.filter(p => p.name !== pref.name)
                              }));
                            }
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Size Variations */}
              <div className="border-2 border-purple-200 rounded-lg p-4 bg-purple-50">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <Label className="text-base font-bold text-purple-900">Size Variations</Label>
                    <p className="text-xs text-purple-700 mt-1">e.g., Small, Medium, Large, Family Size</p>
                  </div>
                  <div className="flex gap-2">
                    {sizeTemplates.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" size="sm" variant="outline">
                            <FolderOpen className="w-4 h-4 mr-2" />
                            Load Template
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Saved Size Templates</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {sizeTemplates.map(template => (
                            <DropdownMenuItem 
                              key={template.id}
                              onClick={() => loadSizeTemplate(template)}
                              className="flex items-center justify-between"
                            >
                              <span>{template.name}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 ml-2 text-red-500 hover:text-red-700"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (await confirmDialog({ title: 'Delete?', body: `Delete template "${template.name}"?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                                    deleteTemplateMutation.mutate(template.id);
                                  }
                                }}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    {formData.size_variations.length > 0 && (
                      <Button type="button" size="sm" variant="outline" onClick={saveSizeTemplate}>
                        <Save className="w-4 h-4 mr-2" />
                        Save as Template
                      </Button>
                    )}
                    <AICustomizationButton
                      type="size_variations"
                      itemName={formData.name}
                      itemDescription={formData.description}
                      onGenerated={(variations) => {
                        const merged = [...formData.size_variations, ...variations.map(v => ({ name: v.name, price_adjustment: Number(v.price_adjustment) || 0 }))];
                        setFormData(prev => ({ ...prev, size_variations: merged }));
                      }}
                      label="AI Sizes"
                    />
                    <Button type="button" size="sm" variant="outline" onClick={addSizeVariation}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Size
                    </Button>
                  </div>
                </div>

                {formData.size_variations.length > 0 ? (
                  <div className="space-y-2">
                    {formData.size_variations.map((variation, index) => (
                      <div key={index} className="flex gap-2 bg-white p-3 rounded-lg">
                        <Input
                          placeholder="Size name (e.g., Large)"
                          value={variation.name}
                          onChange={(e) => updateSizeVariation(index, 'name', e.target.value)}
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Price difference"
                          value={variation.price_adjustment}
                          onChange={(e) => updateSizeVariation(index, 'price_adjustment', e.target.value)}
                          className="w-40"
                        />
                        <Button type="button" variant="ghost" size="sm" onClick={() => removeSizeVariation(index)}>
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-purple-600 text-center py-4">No size variations added</p>
                )}
              </div>

              {/* Customization Groups */}
              <div className="border-2 border-indigo-200 rounded-lg p-4 bg-indigo-50">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <Label className="text-base font-bold text-indigo-900">Customization Groups</Label>
                    <p className="text-xs text-indigo-700 mt-1">
                      Create choice groups like "Choose Protein", "Spice Level", "Choose Base", etc.
                    </p>
                    {customizationTemplates.length > 0 && (
                      <p className="text-xs text-green-600 mt-1 font-semibold">
                        💾 {customizationTemplates.length} saved template{customizationTemplates.length > 1 ? 's' : ''} available
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {customizationTemplates.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" size="sm" variant="outline" className="border-green-500 text-green-700 hover:bg-green-50">
                            <FolderOpen className="w-4 h-4 mr-2" />
                            Load Template ({customizationTemplates.length})
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Saved Customization Templates</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {customizationTemplates.map(template => (
                            <DropdownMenuItem 
                              key={template.id}
                              onClick={() => loadCustomizationTemplate(template)}
                              className="flex items-center justify-between"
                            >
                              <span>{template.name}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 ml-2 text-red-500 hover:text-red-700"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (await confirmDialog({ title: 'Delete?', body: `Delete template "${template.name}"?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                                    deleteTemplateMutation.mutate(template.id);
                                  }
                                }}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    <AICustomizationButton
                      type="customization_groups"
                      itemName={formData.name}
                      itemDescription={formData.description}
                      onGenerated={(groups) => {
                        const mapped = groups.map(g => ({
                          id: `group_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                          name: g.name || '',
                          is_required: g.is_required || false,
                          selection_type: g.selection_type || 'single',
                          min_selections: 0,
                          max_selections: g.selection_type === 'multiple' ? 99 : 1,
                          options: (g.options || []).map(o => ({ name: o.name || '', price_adjustment: Number(o.price_adjustment) || 0, is_default: false }))
                        }));
                        const merged = [...formData.customization_groups, ...mapped];
                        setFormData(prev => ({ ...prev, customization_groups: merged }));
                      }}
                      className="border-purple-300 text-purple-700 hover:bg-purple-50"
                      label="AI Groups"
                    />
                    <Button type="button" size="sm" className="bg-indigo-600 hover:bg-indigo-700" onClick={addCustomizationGroup}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Group
                    </Button>
                  </div>
                </div>

                {formData.customization_groups.length > 0 ? (
                  <div className="space-y-4">
                    {formData.customization_groups.map((group, groupIndex) => (
                      <div key={group.id} className="bg-white rounded-lg p-4 border-2 border-indigo-200">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1 space-y-3">
                            <Input
                              placeholder="Group name (e.g., 'Choose Protein', 'Spice Level')"
                              value={group.name}
                              onChange={(e) => updateCustomizationGroup(groupIndex, 'name', e.target.value)}
                              className="font-semibold"
                            />

                            <div className="grid grid-cols-2 gap-3">
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={group.is_required}
                                  onCheckedChange={(checked) => updateCustomizationGroup(groupIndex, 'is_required', checked)}
                                />
                                <Label className="text-sm">Required</Label>
                              </div>

                              <Select
                                value={group.selection_type}
                                onValueChange={(value) => updateCustomizationGroup(groupIndex, 'selection_type', value)}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="single">Single Choice</SelectItem>
                                  <SelectItem value="multiple">Multiple Choice</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => saveCustomizationTemplate(groupIndex)}
                              className="text-indigo-600 border-indigo-300 hover:bg-indigo-50"
                              title="Save this group as template for future use"
                            >
                              <Save className="w-4 h-4 mr-1" />
                              <span className="text-xs">Save Template</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeCustomizationGroup(groupIndex)}
                              className="text-red-600"
                            >
                              <X className="w-5 h-5" />
                            </Button>
                          </div>
                        </div>

                        {/* Options */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold">Options:</Label>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => addCustomizationOption(groupIndex)}
                            >
                              <Plus className="w-3 h-3 mr-1" />
                              Add Option
                            </Button>
                          </div>

                          {group.options.length > 0 ? (
                            group.options.map((option, optionIndex) => (
                              <div key={optionIndex} className="flex gap-2 items-center bg-gray-50 p-2 rounded">
                                <Input
                                  placeholder="Option name"
                                  value={option.name}
                                  onChange={(e) => updateCustomizationOption(groupIndex, optionIndex, 'name', e.target.value)}
                                  className="flex-1"
                                />
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="+ Price"
                                  value={option.price_adjustment}
                                  onChange={(e) => updateCustomizationOption(groupIndex, optionIndex, 'price_adjustment', e.target.value)}
                                  className="w-24"
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeCustomizationOption(groupIndex, optionIndex)}
                                >
                                  <X className="w-4 h-4" />
                                </Button>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-gray-500 text-center py-2">No options added</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <Package className="w-12 h-12 mx-auto mb-2 text-indigo-300" />
                    <p className="text-sm text-indigo-700 font-medium">No customization groups added</p>
                    <p className="text-xs text-indigo-600 mt-1">Perfect for items that don't need customization</p>
                  </div>
                )}

                {/* Examples & Template Info */}
                <div className="bg-white rounded-lg p-3 border border-indigo-200 mt-4">
                  <p className="text-xs font-semibold text-indigo-900 mb-2">💡 Examples:</p>
                  <div className="grid grid-cols-2 gap-2 text-xs text-indigo-700 mb-3">
                    <div>• Choose Protein (Chicken/Beef/Tofu)</div>
                    <div>• Spice Level (Mild/Medium/Hot)</div>
                    <div>• Choose Base (Rice/Noodles/Bread)</div>
                    <div>• Choose Sauce (Ketchup/Mayo/BBQ)</div>
                  </div>
                  <div className="pt-2 border-t border-indigo-200">
                    <p className="text-xs font-semibold text-green-700 mb-1">💾 Template Feature:</p>
                    <p className="text-xs text-indigo-600">
                      Click "Save Template" on any group to save it for future use. Load saved templates using the "Load Template" button above!
                    </p>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 3: EXTRAS & ADD-ONS (OPTIONAL) */}
            <TabsContent value="extras" className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-blue-900">
                  <strong>Optional:</strong> Add extras/toppings that customers can purchase
                </p>
              </div>

              <div className="border-2 border-blue-200 rounded-lg p-4 bg-blue-50">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <Label className="text-base font-bold text-blue-900">Extras & Toppings</Label>
                    <p className="text-xs text-blue-700 mt-1">
                      Click existing add-ons to add them, or create new ones
                    </p>
                    {addonTemplates.length > 0 && (
                      <p className="text-xs text-green-600 mt-1 font-semibold">
                        💾 {addonTemplates.length} saved template{addonTemplates.length > 1 ? 's' : ''} available
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {addonTemplates.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" size="sm" variant="outline" className="border-green-500 text-green-700 hover:bg-green-50">
                            <FolderOpen className="w-4 h-4 mr-2" />
                            Load Template ({addonTemplates.length})
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Saved Add-on Templates</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {addonTemplates.map(template => (
                            <DropdownMenuItem 
                              key={template.id}
                              onClick={() => loadAddonTemplate(template)}
                              className="flex items-center justify-between"
                            >
                              <span>{template.name}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 ml-2 text-red-500 hover:text-red-700"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (await confirmDialog({ title: 'Delete?', body: `Delete template "${template.name}"?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                                    deleteTemplateMutation.mutate(template.id);
                                  }
                                }}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    {formData.addons.length > 0 && (
                      <Button type="button" size="sm" variant="outline" onClick={saveAddonTemplate} className="border-indigo-300 text-indigo-700 hover:bg-indigo-50">
                        <Save className="w-4 h-4 mr-2" />
                        Save as Template
                      </Button>
                    )}
                    <AICustomizationButton
                      type="addons"
                      itemName={formData.name}
                      itemDescription={formData.description}
                      onGenerated={(addons) => {
                        const mapped = addons.map(a => ({ name: a.name || '', price: Number(a.price) || 0 }));
                        const existing = [...formData.addons];
                        mapped.forEach(newAddon => {
                          const exists = existing.some(a => a.name.toLowerCase() === newAddon.name.toLowerCase() && a.price === newAddon.price);
                          if (!exists) existing.push(newAddon);
                        });
                        setFormData(prev => ({ ...prev, addons: existing }));
                      }}
                      className="border-purple-300 text-purple-700 hover:bg-purple-50"
                      label="AI Extras"
                    />
                    <Button type="button" size="sm" className="bg-blue-600 hover:bg-blue-700" onClick={addAddon}>
                      <Plus className="w-4 h-4 mr-2" />
                      Create New
                    </Button>
                  </div>
                </div>

                {/* Existing Add-ons Library */}
                {existingAddons.length > 0 && (
                  <div className="bg-white rounded-lg p-3 border border-blue-200 mb-4">
                    <Label className="text-sm font-semibold text-blue-900 mb-2 block">
                      📚 Select from Existing Add-ons ({existingAddons.length})
                    </Label>
                    <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                      {existingAddons.map((addon, idx) => {
                        const isAdded = formData.addons.some(
                          a => a.name.toLowerCase() === addon.name.toLowerCase() && a.price === addon.price
                        );
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => addExistingAddon(addon)}
                            disabled={isAdded}
                            className={`px-3 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                              isAdded
                                ? 'bg-green-100 text-green-700 cursor-not-allowed'
                                : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                            }`}
                          >
                            {isAdded && <Check className="w-3 h-3" />}
                            {addon.name} (+${addon.price})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Selected Add-ons */}
                {formData.addons.length > 0 ? (
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold text-blue-900">Selected Add-ons:</Label>
                    {formData.addons.map((addon, index) => (
                      <div key={index} className="flex gap-2 items-center bg-white p-3 rounded-lg border border-blue-200">
                        <Input
                          placeholder="Extra name (e.g., Extra Cheese)"
                          value={addon.name}
                          onChange={(e) => updateAddon(index, 'name', e.target.value)}
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Price"
                          value={addon.price}
                          onChange={(e) => updateAddon(index, 'price', e.target.value)}
                          className="w-32"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeAddon(index)}
                          className="text-red-600"
                        >
                          <X className="w-5 h-5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 bg-white rounded-lg border-2 border-dashed border-blue-300">
                    <Package className="w-12 h-12 mx-auto mb-2 text-blue-300" />
                    <p className="text-sm text-blue-700 font-medium">No extras added</p>
                    <p className="text-xs text-blue-600 mt-1">
                      {existingAddons.length > 0 
                        ? 'Click on add-ons above to add them, or ' 
                        : ''}
                      Click "Create New" to add your first add-on
                    </p>
                  </div>
                )}

                {/* Examples & Template Info */}
                <div className="bg-white rounded-lg p-3 border border-blue-200 mt-4">
                  <p className="text-xs font-semibold text-blue-900 mb-2">💡 Common Examples:</p>
                  <div className="grid grid-cols-2 gap-2 text-xs text-blue-700 mb-3">
                    <div>• Extra Cheese</div>
                    <div>• Double Meat</div>
                    <div>• Jalapeños</div>
                    <div>• Bacon</div>
                    <div>• Avocado</div>
                    <div>• Extra Sauce</div>
                  </div>
                  <div className="pt-2 border-t border-blue-200">
                    <p className="text-xs font-semibold text-green-700 mb-1">💾 Template Feature:</p>
                    <p className="text-xs text-blue-600">
                      Save your frequently used add-ons as templates and quickly load them for other menu items!
                    </p>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 4: AVAILABILITY SCHEDULE */}
            <TabsContent value="availability" className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-2">
                <p className="text-sm text-blue-900">
                  <strong>Optional:</strong> Control when this item can be ordered (e.g. breakfast only). Outside the window it can be hidden, shown greyed, or pre-orderable. A manual 86, closed hours, or a paused store always override this.
                </p>
              </div>
              <ScheduleEditor
                vendorId={vendorId}
                scheduleId={formData.schedule_id}
                onChange={(id) => setFormData(prev => ({ ...prev, schedule_id: id }))}
                tz={vendorProfile?.vendor_timezone || 'UTC'}
              />
            </TabsContent>

            {/* TAB 5: ADDITIONAL INFO (OPTIONAL) */}
            <TabsContent value="additional" className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-green-900">
                  <strong>Optional:</strong> Add extra details to help customers make informed decisions
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="prep_time">Preparation Time (minutes)</Label>
                  <Input
                    id="prep_time"
                    type="number"
                    value={formData.preparation_time}
                    onChange={(e) => setFormData(prev => ({ ...prev, preparation_time: parseInt(e.target.value) || 15 }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="serves">Serves</Label>
                  <Input
                    id="serves"
                    value={formData.serves}
                    onChange={(e) => setFormData(prev => ({ ...prev, serves: e.target.value }))}
                    placeholder="e.g., 1-2 people"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tags">Tags</Label>
                <p className="text-xs text-gray-500 mb-2">Separate tags with commas (e.g., Vegan, Gluten-Free, Spicy)</p>
                <Input
                  id="tags"
                  value={formData.tags.join(', ')}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    tags: e.target.value.split(',').map(t => t.trim()).filter(t => t)
                  }))}
                  placeholder="Vegan, Gluten-Free, Spicy, Popular, New"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  {formData.tags.map((tag, i) => (
                    <Badge key={i} variant="secondary">{tag}</Badge>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="allergens">Allergens</Label>
                <p className="text-xs text-gray-500 mb-2">List allergens separated by commas (e.g., Nuts, Dairy, Gluten, Eggs)</p>
                <Input
                  id="allergens"
                  value={formData.allergens.join(', ')}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    allergens: e.target.value.split(',').map(a => a.trim()).filter(a => a)
                  }))}
                  placeholder="Nuts, Dairy, Gluten, Eggs, Soy, Shellfish"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  {formData.allergens.map((allergen, i) => (
                    <Badge key={i} className="bg-red-100 text-red-800">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      {allergen}
                    </Badge>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Item'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}