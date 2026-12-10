import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Exports the vendor menu as CSV in the EXACT column format CSVImportDialog
 * parses, so a vendor can round-trip: export → edit in any spreadsheet
 * (prices, descriptions, availability, barcodes) → re-import with
 * "Update existing items" on. The JSON export (MenuExportButton) remains the
 * full backup format; this one is the editable working format.
 *
 * The `id` column is what makes re-import rename-safe: the importer matches
 * on it first, before falling back to name-within-category.
 */

const csvEscape = (val) => {
  const s = val == null ? '' : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const HEADER = [
  'id', 'category', 'name', 'base_price', 'description', 'image_url', 'barcode',
  'is_available', 'is_featured', 'is_vege', 'is_halal', 'has_discount',
  'discount_type', 'discount_value', 'tags', 'ingredients', 'allergens',
  'calories', 'protein', 'carbs', 'fat', 'addons', 'size_variations',
  'preferences', 'customization_groups', 'preparation_time', 'serves', 'sort_order'
];

const bool = (v) => (v ? 'true' : 'false');
const withSign = (n) => `${n >= 0 ? '+' : ''}${n}`;

const rowFor = (item, catMap) => [
  item.id || '',
  catMap.get(item.category_id)?.name || 'Uncategorized',
  item.name || '',
  item.base_price ?? 0,
  // Newlines are flattened: the importer splits rows on \n before parsing
  // quotes, so a quoted multi-line description would break the round-trip.
  (item.description || '').replace(/\s*\r?\n\s*/g, ' '),
  item.image_url || '',
  item.barcode || '',
  bool(item.is_available),
  bool(item.is_featured),
  bool(item.is_vege),
  bool(item.is_halal),
  bool(item.has_discount),
  item.discount_type || 'percentage',
  item.discount_value ?? 0,
  (item.tags || []).join(', '),
  (item.ingredients || []).join(', '),
  (item.allergens || []).join(', '),
  item.nutritional_info?.calories ?? '',
  item.nutritional_info?.protein ?? '',
  item.nutritional_info?.carbs ?? '',
  item.nutritional_info?.fat ?? '',
  (item.addons || []).map(a => `${a.name}:${a.price ?? 0}`).join('|'),
  (item.size_variations || []).map(v => `${v.name}:${withSign(v.price_adjustment ?? 0)}`).join('|'),
  (item.preferences || []).map(p => (p.price_adjustment ? `${p.name}:${p.price_adjustment}` : p.name)).join('|'),
  (item.customization_groups || []).map(g => [
    g.name || 'Options',
    g.selection_type === 'multiple' ? 'multiple' : 'single',
    g.max_selections ?? 1,
    bool(g.is_required),
    (g.options || []).map(o => `${o.name}:${withSign(o.price_adjustment ?? 0)}`).join(';')
  ].join('~')).join('|'),
  item.preparation_time ?? 15,
  item.serves || '',
  item.sort_order ?? 0
];

export default function MenuCSVExportButton({ categories = [], menuItems = [], vendorName = 'Vendor' }) {
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const catMap = new Map((categories || []).map(c => [c.id, c]));
      const lines = [HEADER.join(',')];
      (menuItems || []).forEach(item => {
        lines.push(rowFor(item, catMap).map(csvEscape).join(','));
      });

      const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().split('T')[0];
      const safeName = (vendorName || 'vendor').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      a.href = url;
      a.download = `menu-${safeName}-${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${(menuItems || []).length} items. Edit the CSV, then re-import with "Update existing items" on to apply your changes.`);
    } catch (err) {
      console.error('Menu CSV export failed:', err);
      toast.error('Failed to export menu CSV. Please try again.');
    }
    setExporting(false);
  };

  return (
    <Button
      variant="outline"
      className="border-emerald-500 text-emerald-700 hover:bg-emerald-50"
      onClick={handleExport}
      disabled={exporting || menuItems.length === 0}
      title="Export the menu as an editable CSV — round-trips back through Import CSV"
    >
      {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />}
      Export CSV
    </Button>
  );
}