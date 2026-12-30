import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowLeft, Plus, Search, Package, Grid, Eye, EyeOff, Edit2, Trash2, Loader2, Star, Tag, DollarSign, Sparkles, CheckSquare, Camera, Calculator
} from 'lucide-react';
import PhotoMenuImportDialog from '../components/menu/PhotoMenuImportDialog';
import CategoryDialog from '../components/menu/CategoryDialog';
import MenuItemDialog from '../components/menu/MenuItemDialog';
import CSVImportDialog from '../components/menu/CSVImportDialog';
import PrebuiltMenuItemsDialog from '../components/menu/PrebuiltMenuItemsDialog';
import PrebuiltCategoriesDialog from '../components/menu/PrebuiltCategoriesDialog';
import PriceControl from '../components/menu/PriceControl';
import BulkEditTool from '../components/menu/BulkEditTool';
import MenuExportButton from '../components/menu/MenuExportButton';
import MenuCSVExportButton from '../components/menu/MenuCSVExportButton';
import AvailabilityBadge from '../components/menu/AvailabilityBadge';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { generateMenuImage } from '@/lib/menuImage';

export default function MenuManagement() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Resolve the effective vendor (own account, admin-viewing-as, or unclaimed listing)
  // so menu data + currency/store name all come from the right restaurant.
  const { effectiveUser: currentUser, isLoading: isLoadingUser } = useEffectiveVendor();

  React.useEffect(() => {
    if (isLoadingUser) return;
    if (currentUser) {
      setUser(currentUser);
    } else if (currentUser === undefined) {
      // Query failed, redirect to login
      base44.auth.redirectToLogin();
    }
  }, [currentUser, isLoadingUser]);

  // When an admin is viewing-as a vendor (incl. unclaimed listings), load that vendor's menu.
  // For unclaimed listings the effective user is a pseudo-user whose id is the listing's vendor_id.
  const effectiveVendorId = (currentUser?.role === 'admin' && localStorage.getItem('admin_viewing_as')) || user?.id || currentUser?.id;

  // Fetch categories
  const { data: categoriesData = [], isLoading: loadingCategories } = useQuery({
    queryKey: ['categories', effectiveVendorId],
    queryFn: () => base44.entities.Category.filter({ vendor_id: effectiveVendorId }, 'sort_order'),
    enabled: !!effectiveVendorId,
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  });

  // Fetch menu items
  const { data: menuItemsData = [], isLoading: loadingItems } = useQuery({
    queryKey: ['menu-items', effectiveVendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: effectiveVendorId }, 'sort_order'),
    enabled: !!effectiveVendorId,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  });

  // Fetch vendor profile for currency / timezone / availability badges
  const { data: vendorProfileData = [] } = useQuery({
    queryKey: ['vendor-profile', effectiveVendorId],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: effectiveVendorId }),
    enabled: !!effectiveVendorId,
    staleTime: 10 * 60 * 1000,
  });

  // Availability schedules for the list badges.
  const { data: schedulesData = [] } = useQuery({
    queryKey: ['availability-schedules', effectiveVendorId],
    queryFn: () => base44.entities.AvailabilitySchedule.filter({ vendor_id: effectiveVendorId }),
    enabled: !!effectiveVendorId,
    staleTime: 60 * 1000,
  });

  // Mutations
  const toggleItemMutation = useMutation({
    mutationFn: ({ id, is_available }) =>
      base44.entities.MenuItem.update(id, { is_available }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    }
  });

  const toggleFeaturedMutation = useMutation({
    mutationFn: ({ id, is_featured }) =>
      base44.entities.MenuItem.update(id, { is_featured }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    }
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id) => base44.entities.MenuItem.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    }
  });

  // Delete EVERY product for this vendor in one server-side call. RLS scopes the
  // delete to this vendor's own items; the explicit id list keeps it to exactly
  // the products currently loaded here. Categories are left untouched.
  const deleteAllMutation = useMutation({
    mutationFn: (ids) => base44.entities.MenuItem.deleteMany({ id: { $in: ids } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    }
  });

  const handleDeleteAllProducts = async () => {
    const ids = allMenuItems.map(i => i.id).filter(Boolean);
    if (ids.length === 0) return;
    const ok = await confirmDialog({
      title: 'Delete ALL products?',
      body: `This permanently deletes all ${ids.length} product${ids.length > 1 ? 's' : ''} from your menu. Your categories are kept. This cannot be undone.`,
      tone: 'danger',
      confirmLabel: `Delete all ${ids.length} product${ids.length > 1 ? 's' : ''}`,
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    try {
      await deleteAllMutation.mutateAsync(ids);
      toast.success(`Deleted ${ids.length} product${ids.length > 1 ? 's' : ''}.`);
    } catch (e) {
      toast.error('Could not delete all products. Please try again.');
    }
  };

  const [generatingItemId, setGeneratingItemId] = useState(null);
  const [generatingCategoryId, setGeneratingCategoryId] = useState(null);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, currentName: '' });

  const handleGenerateAllAIImages = async () => {
    const itemsToGenerate = menuItemsData.filter(item => item && item.is_available);
    if (itemsToGenerate.length === 0) {
      toast.info('No available menu items to generate images for.');
      return;
    }
    if (!await confirmDialog({ title: 'Please confirm', body: `This will generate AI images for ${itemsToGenerate.length} menu items. This may take a few minutes. Continue?`, tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
      return;
    }
    setBulkGenerating(true);
    setBulkProgress({ current: 0, total: itemsToGenerate.length, currentName: '' });
    for (let i = 0; i < itemsToGenerate.length; i++) {
      const item = itemsToGenerate[i];
      setBulkProgress({ current: i, total: itemsToGenerate.length, currentName: item.name });
      setGeneratingItemId(item.id);
      try {
        const prompt = `A single ${item.name}${item.description ? `, ${item.description}` : ''}, extreme close-up macro shot, filling most of the frame, on a plain neutral background. Studio food photography, one item only, centred, shallow depth of field, soft natural lighting, no table setting, no cutlery, no garnish props, no other dishes, no hands, no text or logos. Square format.`;
        const url = await generateMenuImage(prompt);
        await base44.entities.MenuItem.update(item.id, { image_url: url });
        queryClient.invalidateQueries({ queryKey: ['menu-items'] });
      } catch (error) {
        console.error(`Failed to generate image for ${item.name}:`, error);
      }
      setGeneratingItemId(null);
    }
    setBulkGenerating(false);
    setBulkProgress({ current: 0, total: 0, currentName: '' });
    queryClient.invalidateQueries({ queryKey: ['menu-items'] });
  };

  const handleGenerateAIImage = async (item) => {
    setGeneratingItemId(item.id);
    try {
      const prompt = `Professional food photography of "${item.name}"${item.description ? `, ${item.description}` : ''}. Shot from above on a clean ceramic plate, appetizing, vibrant colors, soft natural lighting, shallow depth of field, high-end restaurant menu style, photorealistic, 4k.`;
      const url = await generateMenuImage(prompt);
      await base44.entities.MenuItem.update(item.id, { image_url: url });
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    } catch (error) {
      console.error('AI image generation failed:', error);
      toast.error(error?.message || 'Failed to generate image. Please try again.');
    }
    setGeneratingItemId(null);
  };

  const handleGenerateCategoryImage = async (category) => {
    setGeneratingCategoryId(category.id);
    try {
      const prompt = `A single ${category.name}${category.description ? `, ${category.description}` : ''}, extreme close-up macro shot, filling most of the frame, on a plain neutral background. Studio food photography, one item only, centred, shallow depth of field, soft natural lighting, no table setting, no cutlery, no garnish props, no other dishes, no hands, no text or logos. Square format.`;
      const url = await generateMenuImage(prompt);
      await base44.entities.Category.update(category.id, { image_url: url });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    } catch (error) {
      console.error('AI category image generation failed:', error);
      toast.error(error?.message || 'Failed to generate category image. Please try again.');
    }
    setGeneratingCategoryId(null);
  };

  const toggleCategoryMutation = useMutation({
    mutationFn: ({ id, is_active }) => 
      base44.entities.Category.update(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    }
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id) => base44.entities.Category.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    }
  });

  // Safe data access
  const categories = Array.isArray(categoriesData) ? categoriesData : [];
  const allMenuItems = Array.isArray(menuItemsData) ? menuItemsData : [];

  // Filter items
  const filteredItems = allMenuItems.filter(item => {
    if (!item) return false;
    
    const matchesSearch = !searchQuery || 
      item.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = selectedCategory === 'all' || item.category_id === selectedCategory;
    
    return matchesSearch && matchesCategory;
  });

  // Stats
  const totalItems = allMenuItems.length;
  const activeItems = allMenuItems.filter(i => i?.is_available === true).length;
  const featuredItems = allMenuItems.filter(i => i?.is_featured === true).length;

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';
  const vendorProfile = Array.isArray(vendorProfileData) ? vendorProfileData[0] : vendorProfileData;
  const schedList = Array.isArray(schedulesData) ? schedulesData : [];
  const vendorTz = vendorProfile?.vendor_timezone || 'UTC';
  const vendorHours = vendorProfile?.vendor_operating_hours;
  const vendorPausedMs = vendorProfile?.orders_paused_until ? new Date(vendorProfile.orders_paused_until).getTime() : null;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Package className="w-8 h-8 text-blue-600" />
              Menu Management
            </h1>
            <p className="text-gray-600">
              Manage your menu items and categories
            </p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => navigate('/ProfitCalculator')}
          >
            <Calculator className="w-4 h-4 mr-2" />
            Profit Calculator
          </Button>
          <MenuExportButton
            categories={categories}
            menuItems={allMenuItems}
            vendorName={user.vendor_store_name || user.full_name || 'Vendor'}
          />
          <MenuCSVExportButton
            categories={categories}
            menuItems={allMenuItems}
            vendorName={user.vendor_store_name || user.full_name || 'Vendor'}
          />
          <PrebuiltMenuItemsDialog vendorId={effectiveVendorId} categories={categories}>
            <Button 
              variant="outline" 
              className="border-green-500 text-green-700 hover:bg-green-50"

            >
              <Package className="w-4 h-4 mr-2" />
              Import Cuisine
            </Button>
          </PrebuiltMenuItemsDialog>
          <CSVImportDialog vendorId={effectiveVendorId} categories={categories}>
            <Button 
              variant="outline"

            >
              Import CSV
            </Button>
          </CSVImportDialog>
          <PhotoMenuImportDialog
            vendorId={effectiveVendorId}
            categories={categories}
            existingItems={allMenuItems}
            onImportComplete={() => {
              queryClient.invalidateQueries({ queryKey: ['menu-items'] });
              queryClient.invalidateQueries({ queryKey: ['categories'] });
            }}
          >
            <Button variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-50">
              <Camera className="w-4 h-4 mr-2" />
              Import Photo
            </Button>
          </PhotoMenuImportDialog>
          <MenuItemDialog vendorId={effectiveVendorId} categories={categories}>
            <Button
              className="bg-blue-600 hover:bg-blue-700"

            >
              <Plus className="w-4 h-4 mr-2" />
              Add Item
            </Button>
          </MenuItemDialog>
          <Button
            variant="outline"
            className="border-red-300 text-red-700 hover:bg-red-50"
            onClick={handleDeleteAllProducts}
            disabled={allMenuItems.length === 0 || deleteAllMutation.isPending}
            title="Delete every product in your menu"
          >
            {deleteAllMutation.isPending
              ? (<><Loader2 className="w-4 h-4 mr-2 animate-spin" />Deleting…</>)
              : (<><Trash2 className="w-4 h-4 mr-2" />Delete All</>)}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-blue-900">Total Categories</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-600">{categories.length}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-green-900">Menu Items</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-600">{totalItems}</p>
            <p className="text-xs text-green-700">{activeItems} available</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-yellow-900">Featured Items</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-yellow-600">{featuredItems}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="items">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="items">Menu Items ({totalItems})</TabsTrigger>
          <TabsTrigger value="categories">Categories ({categories.length})</TabsTrigger>
          <TabsTrigger value="prices" className="flex items-center gap-1">
            <DollarSign className="w-4 h-4" /> Price Control
          </TabsTrigger>
          <TabsTrigger value="bulk" className="flex items-center gap-1">
            <CheckSquare className="w-4 h-4" /> Bulk Edit
          </TabsTrigger>
        </TabsList>

        {/* Items Tab */}
        <TabsContent value="items" className="space-y-4">
          {/* Filters */}
          <div className="flex gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-4 py-2 border rounded-lg"
            >
              <option value="all">All Categories</option>
              {categories.map(cat => (
                <option key={cat?.id || Math.random()} value={cat?.id}>
                  {cat?.name || 'Unnamed'}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              className="border-purple-300 text-purple-700 hover:bg-purple-50"
              onClick={handleGenerateAllAIImages}
              disabled={bulkGenerating || loadingItems}
              title="Generate AI images for all menu items"
            >
              {bulkGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-1" />
                  {bulkProgress.current + 1}/{bulkProgress.total}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-1" />
                  Generate All AI Images
                </>
              )}
            </Button>
          </div>

          {bulkGenerating && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-sm text-purple-700 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating image for "{bulkProgress.currentName}" ({bulkProgress.current + 1} of {bulkProgress.total})
            </div>
          )}
          {/* Items Grid */}
          {loadingItems ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : filteredItems.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
...
              </CardContent>
            </Card>
          ) : (
            <div className="grid md:grid-cols-3 gap-4">
              {filteredItems.map(item => {
                if (!item) return null;
                
                return (
                  <Card key={item.id} className={!item.is_available ? 'opacity-50' : ''}>
                    <CardContent className="p-4">
                      {item.image_url && (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-full h-32 object-cover rounded-lg mb-3"
                        />
                      )}
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <h3 className="font-bold line-clamp-1">{item.name}</h3>
                            {item.is_halal && (
                              <Badge className="bg-green-600 text-white text-xs">
                                ✓ HALAL
                              </Badge>
                            )}
                            {item.is_vege && (
                              <Badge className="bg-emerald-500 text-white text-xs">
                                🌱 VEGE
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-gray-600 line-clamp-2">{item.description}</p>
                        </div>
                        {item.is_featured && (
                          <Star className="w-4 h-4 text-yellow-500 fill-current flex-shrink-0" />
                        )}
                      </div>
                      <div className="mb-2">
                        <AvailabilityBadge item={item} category={categories.find(c => c.id === item.category_id)} schedules={schedList} tz={vendorTz} operatingHours={vendorHours} pausedUntilMs={vendorPausedMs} />
                      </div>
                      <p className="text-lg font-bold text-blue-600 mb-3">
                        {currency} {item.base_price?.toFixed(2) || '0.00'}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleFeaturedMutation.mutate({
                            id: item.id,
                            is_featured: !item.is_featured
                          })}
                          className={`flex-1 ${item.is_featured ? 'border-yellow-400 text-yellow-600 bg-yellow-50 hover:bg-yellow-100' : 'hover:bg-yellow-50 hover:text-yellow-600'}`}
                          title={item.is_featured ? 'Remove from favorites' : 'Add to favorites'}
                        >
                          <Star className={`w-4 h-4 mr-1 ${item.is_featured ? 'fill-current' : ''}`} />
                          {item.is_featured ? 'Fav' : 'Fav'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleItemMutation.mutate({
                            id: item.id,
                            is_available: !item.is_available
                          })}
                          className="flex-1"
                        >
                          {item.is_available ? (
                            <>
                              <EyeOff className="w-4 h-4 mr-1" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 mr-1" />
                              Show
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-purple-300 text-purple-700 hover:bg-purple-50"
                          onClick={() => handleGenerateAIImage(item)}
                          disabled={generatingItemId === item.id}
                          title="Generate AI Image from Description"
                        >
                          {generatingItemId === item.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                        </Button>
                        <MenuItemDialog
                          vendorId={effectiveVendorId}
                          categories={categories}
                          editItem={item}
                        >
                          <Button size="sm" variant="outline">
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        </MenuItemDialog>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: `Delete ${item.name}?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                              deleteItemMutation.mutate(item.id);
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Bulk Edit Tab */}
        <TabsContent value="bulk">
          <BulkEditTool
            menuItems={allMenuItems}
            categories={categories}
            currency={currency}
            onUpdate={() => queryClient.invalidateQueries({ queryKey: ['menu-items'] })}
          />
        </TabsContent>

        {/* Price Control Tab */}
        <TabsContent value="prices">
          <PriceControl
            menuItems={allMenuItems}
            categories={categories}
            currency={currency}
            onUpdate={() => {
              queryClient.invalidateQueries({ queryKey: ['menu-items'] });
            }}
          />
        </TabsContent>

        {/* Categories Tab */}
        <TabsContent value="categories" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-gray-600">{categories.length} categories</p>
            <div className="flex gap-2">
              <PrebuiltCategoriesDialog vendorId={effectiveVendorId}>
                <Button variant="outline">
                  <Grid className="w-4 h-4 mr-2" />
                  Import Cuisines
                </Button>
              </PrebuiltCategoriesDialog>
              <CategoryDialog vendorId={effectiveVendorId}>
                <Button className="bg-purple-600 hover:bg-purple-700">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Category
                </Button>
              </CategoryDialog>
            </div>
          </div>

          {loadingCategories ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : categories.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Tag className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <p className="text-gray-500 mb-4">No categories yet</p>
                <div className="flex gap-2 justify-center">
                  <CategoryDialog vendorId={effectiveVendorId}>
                    <Button>Create First Category</Button>
                  </CategoryDialog>
                  <PrebuiltCategoriesDialog vendorId={effectiveVendorId}>
                    <Button variant="outline">Import Cuisines</Button>
                  </PrebuiltCategoriesDialog>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {categories.map(category => {
                if (!category) return null;
                
                const itemCount = allMenuItems.filter(i => i?.category_id === category.id).length;
                
                return (
                  <Card key={category.id} className={!category.is_active ? 'opacity-50' : ''}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          {category.image_url ? (
                            <img
                              src={category.image_url}
                              alt={category.name}
                              className="w-16 h-16 object-cover rounded-lg"
                            />
                          ) : (
                            <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center">
                              <Tag className="w-8 h-8 text-gray-400" />
                            </div>
                          )}
                          <div>
                            <h3 className="font-bold text-lg">{category.name}</h3>
                            <p className="text-sm text-gray-600">{itemCount} items</p>
                          </div>
                        </div>
                        <Badge className={category.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                          {category.is_active ? 'Active' : 'Hidden'}
                        </Badge>
                      </div>
                      {category.description && (
                        <p className="text-sm text-gray-600 mb-3">{category.description}</p>
                      )}
                      <div className="mb-3">
                        <AvailabilityBadge category={category} schedules={schedList} tz={vendorTz} operatingHours={vendorHours} pausedUntilMs={vendorPausedMs} />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleCategoryMutation.mutate({
                            id: category.id,
                            is_active: !category.is_active
                          })}
                          className="flex-1"
                        >
                          {category.is_active ? (
                            <>
                              <EyeOff className="w-4 h-4 mr-1" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 mr-1" />
                              Show
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-purple-300 text-purple-700 hover:bg-purple-50"
                          onClick={() => handleGenerateCategoryImage(category)}
                          disabled={generatingCategoryId === category.id}
                          title="Generate AI Image for Category"
                        >
                          {generatingCategoryId === category.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                        </Button>
                        <CategoryDialog vendorId={effectiveVendorId} category={category}>
                          <Button size="sm" variant="outline">
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        </CategoryDialog>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          onClick={async () => {
                            if (itemCount > 0) {
                              toast.error(`Cannot delete category with ${itemCount} items. Remove items first.`);
                              return;
                            }
                            if (await confirmDialog({ title: 'Delete?', body: `Delete ${category.name}?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                              deleteCategoryMutation.mutate(category.id);
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

    </div>
  );
}