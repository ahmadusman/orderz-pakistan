import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Exports the full vendor menu — categories and every menu item with all of
 * its nested options: size variations, customization groups (with options),
 * preferences, addons, combo suggestions, tags, ingredients, allergens and
 * nutritional info — as a downloadable JSON file.
 *
 * The exported file is structured so it can be re-imported or used as a
 * complete backup of the menu configuration.
 */
export default function MenuExportButton({ categories = [], menuItems = [], vendorName = 'Vendor' }) {
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const catMap = new Map((categories || []).map(c => [c.id, c]));

      const items = (menuItems || []).map(item => {
        const category = item.category_id ? catMap.get(item.category_id) : null;
        return {
          name: item.name,
          category: category?.name || null,
          description: item.description || '',
          base_price: item.base_price ?? 0,
          currency: item.currency || null,
          image_url: item.image_url || '',
          barcode: item.barcode || '',
          is_available: item.is_available ?? true,
          is_featured: item.is_featured ?? false,
          is_halal: item.is_halal ?? false,
          is_vege: item.is_vege ?? false,
          sort_order: item.sort_order ?? 0,
          discount: item.has_discount
            ? { type: item.discount_type, value: item.discount_value }
            : null,
          size_variations: (item.size_variations || []).map(s => ({
            name: s.name,
            price_adjustment: s.price_adjustment ?? 0,
          })),
          customization_groups: (item.customization_groups || []).map(g => ({
            id: g.id,
            name: g.name,
            is_required: g.is_required ?? false,
            selection_type: g.selection_type || 'single',
            min_selections: g.min_selections ?? 0,
            max_selections: g.max_selections ?? 1,
            options: (g.options || []).map(o => ({
              name: o.name,
              price_adjustment: o.price_adjustment ?? 0,
              is_default: o.is_default ?? false,
            })),
          })),
          preferences: (item.preferences || []).map(p => ({
            name: p.name,
            type: p.type || 'remove',
            price_adjustment: p.price_adjustment ?? 0,
          })),
          addons: (item.addons || []).map(a => ({
            name: a.name,
            price: a.price ?? 0,
          })),
          combo_suggestions: (item.combo_suggestions || []).map(c => ({
            item_id: c.item_id,
            item_name: c.item_name,
            discount_percentage: c.discount_percentage ?? 0,
          })),
          tags: item.tags || [],
          preparation_time: item.preparation_time ?? 15,
          serves: item.serves || '',
          ingredients: item.ingredients || [],
          allergens: item.allergens || [],
          nutritional_info: item.nutritional_info || null,
        };
      });

      const exportPayload = {
        exported_at: new Date().toISOString(),
        vendor: vendorName,
        summary: {
          categories: categories.length,
          items: items.length,
          size_variations: items.reduce((n, i) => n + (i.size_variations?.length || 0), 0),
          customization_groups: items.reduce((n, i) => n + (i.customization_groups?.length || 0), 0),
          addons: items.reduce((n, i) => n + (i.addons?.length || 0), 0),
        },
        categories: (categories || []).map(c => ({
          name: c.name,
          description: c.description || '',
          image_url: c.image_url || '',
          is_active: c.is_active ?? true,
          sort_order: c.sort_order ?? 0,
        })),
        menu_items: items,
      };

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().split('T')[0];
      const safeName = (vendorName || 'vendor').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      a.href = url;
      a.download = `menu-export-${safeName}-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Menu export failed:', err);
      toast.error('Failed to export menu. Please try again.');
    }
    setExporting(false);
  };

  return (
    <Button
      variant="outline"
      className="border-blue-500 text-blue-700 hover:bg-blue-50"
      onClick={handleExport}
      disabled={exporting || menuItems.length === 0}
      title="Export the full menu (items, options, choices, addons and groups) as JSON"
    >
      {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
      Export Menu
    </Button>
  );
}