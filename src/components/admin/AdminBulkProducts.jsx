import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Upload, Download, Trash2, Edit2, Package, Plus, FileSpreadsheet, CheckCircle, AlertCircle, Search
} from 'lucide-react';

export default function AdminBulkProducts() {
  const [uploadingCSV, setUploadingCSV] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formData, setFormData] = useState({
    product_name: '',
    category: '',
    price: 0,
    description: '',
    image_url: ''
  });

  const queryClient = useQueryClient();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['prebuilt-products'],
    queryFn: () => base44.entities.PrebuiltProduct.filter({}, '-created_date', 1000),
    staleTime: 30 * 1000
  });

  const createProductMutation = useMutation({
    mutationFn: (data) => base44.entities.PrebuiltProduct.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prebuilt-products'] });
      setShowEditDialog(false);
      resetForm();
    }
  });

  const updateProductMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.PrebuiltProduct.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prebuilt-products'] });
      setShowEditDialog(false);
      setEditingProduct(null);
      resetForm();
    }
  });

  const deleteProductMutation = useMutation({
    mutationFn: (id) => base44.entities.PrebuiltProduct.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['prebuilt-products'] })
  });

  const handleCSVUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCSV(true);
    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      // Skip header row
      const dataLines = lines.slice(1);
      let successCount = 0;
      let errorCount = 0;

      for (const line of dataLines) {
        const [product_name, category, price] = line.split(',').map(s => s.trim());
        
        if (!product_name || !category || !price) {
          errorCount++;
          continue;
        }

        try {
          await base44.entities.PrebuiltProduct.create({
            product_name,
            category,
            price: parseFloat(price) || 0,
            is_active: true
          });
          successCount++;
        } catch (error) {
          errorCount++;
        }
      }

      queryClient.invalidateQueries({ queryKey: ['prebuilt-products'] });
      toast.error(`Import Complete!\n✓ Success: ${successCount}\n✗ Failed: ${errorCount}`);
    } catch (error) {
      toast.error('Failed to parse CSV: ' + error.message);
    }
    setUploadingCSV(false);
    e.target.value = '';
  };

  const generateSampleCSV = () => {
    const csvContent = `Product Name,Country/Category,Price
Margherita Pizza,Italian,12.99
Chicken Tikka Masala,Pakistani,15.50
Beef Burger,American,10.99
Pad Thai,Thai,13.50
Sushi Roll,Japanese,18.00
Caesar Salad,Mediterranean,9.99
Butter Chicken,Indian,14.99
Tacos,Mexican,11.50
Fish and Chips,British,16.00
Ramen Bowl,Japanese,12.50`;

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_products_template.csv';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
  };

  const resetForm = () => {
    setFormData({
      product_name: '',
      category: '',
      price: 0,
      description: '',
      image_url: ''
    });
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      product_name: product.product_name,
      category: product.category,
      price: product.price,
      description: product.description || '',
      image_url: product.image_url || ''
    });
    setShowEditDialog(true);
  };

  const handleSave = () => {
    if (editingProduct) {
      updateProductMutation.mutate({ id: editingProduct.id, data: formData });
    } else {
      createProductMutation.mutate(formData);
    }
  };

  const filteredProducts = products.filter(p =>
    p.product_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const categories = [...new Set(products.map(p => p.category))].filter(Boolean);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            Bulk Product Library
          </CardTitle>
          <CardDescription>
            Upload products via CSV that vendors can import into their menus
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Upload Section */}
          <div className="flex flex-wrap gap-3">
            <Button onClick={generateSampleCSV} variant="outline" className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              Download Sample CSV
            </Button>
            
            <label htmlFor="csv-upload">
              <Button asChild disabled={uploadingCSV} className="cursor-pointer">
                <span>
                  {uploadingCSV ? (
                    <>
                      <AlertCircle className="w-4 h-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 mr-2" />
                      Upload CSV
                    </>
                  )}
                </span>
              </Button>
            </label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv"
              onChange={handleCSVUpload}
              className="hidden"
            />

            <Button
              onClick={() => {
                resetForm();
                setEditingProduct(null);
                setShowEditDialog(true);
              }}
              variant="outline"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Manually
            </Button>
          </div>

          {/* CSV Format Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm font-medium text-blue-900 mb-2">CSV Format:</p>
            <code className="text-xs bg-white px-2 py-1 rounded block">
              Product Name,Country/Category,Price
            </code>
            <p className="text-xs text-blue-700 mt-2">
              Example: Margherita Pizza,Italian,12.99
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 border border-blue-200">
              <p className="text-2xl font-bold text-blue-900">{products.length}</p>
              <p className="text-sm text-blue-600">Total Products</p>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4 border border-green-200">
              <p className="text-2xl font-bold text-green-900">{categories.length}</p>
              <p className="text-sm text-green-600">Categories</p>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-4 border border-purple-200">
              <p className="text-2xl font-bold text-purple-900">
                {products.reduce((sum, p) => sum + (p.import_count || 0), 0)}
              </p>
              <p className="text-sm text-purple-600">Total Imports</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Products List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Product Library ({filteredProducts.length})</CardTitle>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="pl-10"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12">
              <AlertCircle className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
              <p className="text-gray-500">Loading products...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12">
              <FileSpreadsheet className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Products Yet</h3>
              <p className="text-gray-500 mb-4">Upload a CSV file or add products manually</p>
              <Button onClick={generateSampleCSV} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Download Sample Template
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredProducts.map(product => (
                <div
                  key={product.id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="flex items-center gap-4">
                    {product.image_url && (
                      <img
                        src={product.image_url}
                        alt={product.product_name}
                        className="w-12 h-12 rounded-lg object-cover"
                      />
                    )}
                    <div>
                      <h4 className="font-semibold">{product.product_name}</h4>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className="text-xs">
                          {product.category}
                        </Badge>
                        <span className="text-sm text-gray-600">PKR {product.price.toFixed(2)}</span>
                        {product.import_count > 0 && (
                          <Badge className="bg-purple-100 text-purple-700 text-xs">
                            {product.import_count} imports
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleEdit(product)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (await confirmDialog({ title: 'Delete?', body: 'Delete this product?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                          deleteProductMutation.mutate(product.id);
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Edit Product' : 'Add Product'}</DialogTitle>
            <DialogDescription>
              {editingProduct ? 'Update product details' : 'Add a new product to the library'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div>
              <Label>Product Name *</Label>
              <Input
                value={formData.product_name}
                onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                placeholder="Margherita Pizza"
              />
            </div>

            <div>
              <Label>Country/Category *</Label>
              <Input
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="Italian"
              />
            </div>

            <div>
              <Label>Price (PKR) *</Label>
              <Input
                type="number"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                placeholder="12.99"
                step="0.01"
              />
            </div>

            <div>
              <Label>Description (optional)</Label>
              <Input
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Fresh tomatoes, mozzarella..."
              />
            </div>

            <div>
              <Label>Image URL (optional)</Label>
              <Input
                value={formData.image_url}
                onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => { setShowEditDialog(false); setEditingProduct(null); resetForm(); }}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!formData.product_name || !formData.category || !formData.price}
            >
              {editingProduct ? 'Update' : 'Add'} Product
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}