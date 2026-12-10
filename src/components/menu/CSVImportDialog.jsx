import { toast } from '@/lib/dialogs';
import React, { useState, useRef, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, FileSpreadsheet, CheckCircle, AlertCircle, Loader2, X } from 'lucide-react';
import { normalizePackage } from '@/lib/packageTier';
import { vendorScope } from '@/lib/vendorScope';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Switch } from '@/components/ui/switch';
import { computeRowPlan, countCreates, countUpdates, rowAction, buildItemPayloadFromRow } from '@/lib/csvImportPlan';

const SAMPLE_CSV_DATA = `category,name,price,description,image_url,is_available,is_featured,is_vege,is_halal,size_variations,addons,preferences,customization_groups,tags,ingredients,preparation_time,serves,flavours,flavour_count
Food Station Stake,Fajita Stake,1100.00,Fajita Stake (with Fries / Fried Rice),https://images.deliveryhero.io/image/fd-pk/Products/47830704.jpg,true,true,false,false,,,,,,,,,15,1-2 people,,
Exclusive Discounted Deals,Family Pizza Deal,1900.00,2 Small pizza; 4 hot wings & 1 ltr soft drink,https://images.deliveryhero.io/image/fd-pk/products/8427667.jpg,true,false,false,false,,,,,,,,"popular,deal",,25,2-3 people,Chicken Tikka:+0|Pepperoni:+0|Kabab Crust:+0|Supreme:+0|Bone Fire:+0,2
Pizza,Chicken Tikka Pizza,599.00,Best in town,https://images.deliveryhero.io/image/fd-pk/products/9580807.jpg,true,true,false,false,Small:+0|Medium:+551|Large:+1011,,,,,,,,20,2-3 people,,
Burger,Zinger Burger,540.00,Serve 1,https://images.deliveryhero.io/image/fd-pk/products/6094520.jpg,true,false,false,false,"Extra Cheese:150|Bacon:200",,,,,,,,,12,1 person,,
Wraps N Roll,Shawarma,140.00,Small/Large,https://images.deliveryhero.io/image/fd-pk/products/3890140.jpg,true,false,false,false,Small:+0|Large:+80,"No Onions|Extra Sauce",,,,,,10,1 person,,
Beverages,Cold drink 300 ml,120.00,Chilled regular drink,https://images.deliveryhero.io/image/fd-pk/products/9638960.jpg,true,false,false,false,,,,,,,,,5,1 person,,`;

export default function CSVImportDialog({ vendorId, categories, children, onImportComplete }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [errors, setErrors] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);
  const parsedRowsRef = useRef([]);
  const queryClient = useQueryClient();
  const { effectiveUser } = useEffectiveVendor();
  const [updateExisting, setUpdateExisting] = useState(false);
  const [rowPlan, setRowPlan] = useState([]);

  // Existing items power the import preview: which rows would create vs update.
  const { data: existingItems = [] } = useQuery({
    queryKey: ['csv-import-menu-items', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId }),
    enabled: !!vendorId && open,
    staleTime: 60 * 1000
  });

  // Re-classify rows once the live menu finishes loading (e.g. first open).
  useEffect(() => {
    if (parsedRowsRef.current.length) setRowPlan(planRows(parsedRowsRef.current));
  }, [existingItems]);

  const planCounts = React.useMemo(() => ({
    creates: countCreates(rowPlan, updateExisting),
    updates: countUpdates(rowPlan, updateExisting)
  }), [rowPlan, updateExisting]);

  const createCategoryMutation = useMutation({
    mutationFn: (data) => base44.entities.Category.create(data),
  });

  const createMenuItemMutation = useMutation({
    mutationFn: (data) => base44.entities.MenuItem.create(data),
  });

  const updateMenuItemMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.MenuItem.update(id, data),
  });

  const downloadSampleCSV = () => {
    const blob = new Blob([SAMPLE_CSV_DATA], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'menu_import_sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const parseCSV = (text) => {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length < 2) return { headers: [], rows: [] };
    
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const rows = [];
    
    for (let i = 1; i < lines.length; i++) {
      const values = [];
      let current = '';
      let inQuotes = false;
      
      for (let ci = 0; ci < lines[i].length; ci++) {
        const char = lines[i][ci];
        if (char === '"') {
          // Standard CSV: a doubled quote inside a quoted field is a literal ".
          if (inQuotes && lines[i][ci + 1] === '"') {
            current += '"';
            ci++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      values.push(current.trim());
      
      const row = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || '';
      });
      rows.push(row);
    }
    
    return { headers, rows };
  };

  // Resolve a value from a row using a list of possible column-name aliases
  const getColumn = (row, ...keys) => {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== '') return row[k];
    }
    return '';
  };

  // Matching rules live in @/lib/csvImportPlan (unit-tested) — this binds
  // them to the live menu currently in view.
  const planRows = (rows) => computeRowPlan(rows, existingItems, categories);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    
    setFile(selectedFile);
    setErrors([]);
    setImportResult(null);
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      const { headers, rows } = parseCSV(text);
      
      // Validate required fields (support aliases: category/category_name, price/base_price)
      const hasCategory = headers.includes('category') || headers.includes('category_name');
      const hasPrice = headers.includes('price') || headers.includes('base_price');
      const missingFields = [];
      if (!hasCategory) missingFields.push('category (or category_name)');
      if (!headers.includes('name')) missingFields.push('name');
      if (!hasPrice) missingFields.push('price (or base_price)');
      
      if (missingFields.length > 0) {
        setErrors([`Missing required columns: ${missingFields.join(', ')}`]);
        setPreview([]);
        setRowPlan([]);
        return;
      }
      
      parsedRowsRef.current = rows;
      setRowPlan(planRows(rows));
      setPreview(rows.slice(0, 5));
    };
    reader.readAsText(selectedFile);
  };

  const handleImport = async () => {
    if (!file) return;

    // Fail loudly if no vendor account is selected — never default to the
    // session user (an admin would otherwise import items to their own account).
    try { vendorScope(vendorId); } catch (e) { toast.error(e.message); return; }

    // Check package limits for Starter (free) users — use the EFFECTIVE vendor's
    // plan, not the session user's, so admin impersonation is still capped.
    try {
      const currentUser = effectiveUser;
      const reader = new FileReader();
      const text = await new Promise((resolve) => {
        reader.onload = (e) => resolve(e.target.result);
        reader.readAsText(file);
      });
      const { rows } = parseCSV(text);
      const plan = planRows(rows);
      const createCount = countCreates(plan, updateExisting);
      
      if (normalizePackage(currentUser?.subscription_package) === 'starter') {
        const totalAfterImport = existingItems.length + createCount;
        if (totalAfterImport > 10) {
          toast.info(`Starter plan limit: You can have up to 10 menu items.\n\nCurrent items: ${existingItems.length}\nNew items this import: ${createCount}\nTotal would be: ${totalAfterImport}\n\nPlease upgrade to Standard for unlimited items.`);
          return;
        }
      }
    } catch (error) {
      console.error('Failed to check package limits:', error);
    }
    
    setImporting(true);
    setErrors([]);
    setImportResult(null);
    
    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target.result;
      const { rows } = parseCSV(text);
      
      let successCount = 0;
      let updateCount = 0;
      let errorCount = 0;
      const importErrors = [];
      const categoryMap = {};
      
      // Build map of existing categories
      categories.forEach(cat => {
        categoryMap[cat.name.toLowerCase()] = cat.id;
      });
      
      const plan = planRows(rows);

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        try {
          const categoryName = getColumn(row, 'category_name', 'category').trim();
          if (!categoryName) {
            importErrors.push(`Row with item "${getColumn(row, 'name')}": Missing category name`);
            errorCount++;
            continue;
          }
          
          // Create category if it doesn't exist
          let categoryId = categoryMap[categoryName.toLowerCase()];
          if (!categoryId) {
            const newCategory = await createCategoryMutation.mutateAsync({
              vendor_id: vendorId,
              name: categoryName,
              is_active: true,
              sort_order: Object.keys(categoryMap).length
            });
            categoryId = newCategory.id;
            categoryMap[categoryName.toLowerCase()] = categoryId;
          }
          
          // Full payload built from the row — update mode replaces every field, never merges.
          const payload = buildItemPayloadFromRow(row, { vendorId, categoryId, sortOrder: successCount });

          // Matched row + update switch on → update the existing item; otherwise create.
          const planEntry = plan[i];
          if (rowAction(planEntry, updateExisting) === 'update') {
            await updateMenuItemMutation.mutateAsync({ id: planEntry.matchId, data: payload });
            updateCount++;
          } else {
            await createMenuItemMutation.mutateAsync(payload);
            successCount++;
          }
        } catch (error) {
          importErrors.push(`Row with item "${getColumn(row, 'name')}": ${error.message}`);
          errorCount++;
        }
      }
      
      setImportResult({ successCount, updateCount, errorCount });
      setErrors(importErrors);
      setImporting(false);
      
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-menu-items'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-categories'] });
      if (onImportComplete) onImportComplete({ successCount, errorCount });
    };
    reader.readAsText(file);
  };

  const resetDialog = () => {
    setFile(null);
    setPreview([]);
    setRowPlan([]);
    parsedRowsRef.current = [];
    setErrors([]);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (!isOpen) resetDialog();
    }}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-green-600" />
            Import Menu from CSV
          </DialogTitle>
          <DialogDescription>
            Upload a CSV file to bulk import menu items. Categories will be created automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Download Sample */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-medium text-blue-900">Download Sample CSV</p>
                <p className="text-sm text-blue-700 mt-1">
                  Get a sample file with the correct format and example data
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={downloadSampleCSV}>
                <Download className="w-4 h-4 mr-2" />
                Download Sample
              </Button>
            </div>
          </div>

          {/* CSV Format Info */}
          <div className="bg-gray-50 border rounded-lg p-4">
            <p className="font-medium text-gray-900 mb-2">Required Columns (aliases accepted):</p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">category</Badge>
              <Badge variant="secondary">name</Badge>
              <Badge variant="secondary">price</Badge>
            </div>
            <p className="text-xs text-gray-500 mt-1">Also accepts: <code>category_name</code> / <code>base_price</code></p>
            <p className="font-medium text-gray-900 mt-3 mb-2">Optional Columns:</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">description</Badge>
              <Badge variant="outline">image_url</Badge>
              <Badge variant="outline">is_available</Badge>
              <Badge variant="outline">is_featured</Badge>
              <Badge variant="outline">is_vege</Badge>
              <Badge variant="outline">is_halal</Badge>
              <Badge variant="outline">size_variations</Badge>
              <Badge variant="outline">addons</Badge>
              <Badge variant="outline">preferences</Badge>
              <Badge variant="outline">customization_groups</Badge>
              <Badge variant="outline">tags</Badge>
              <Badge variant="outline">ingredients</Badge>
              <Badge variant="outline">preparation_time</Badge>
              <Badge variant="outline">serves</Badge>
              <Badge variant="outline">flavours</Badge>
              <Badge variant="outline">flavour_count</Badge>
              <Badge variant="outline">barcode</Badge>
              <Badge variant="outline">id</Badge>
            </div>
            <div className="mt-3 text-xs text-gray-600 space-y-1">
              <p><strong>addons:</strong> <code>name:price|name:price</code></p>
              <p><strong>size_variations:</strong> <code>Small:+0|Medium:+551|Large:+1011</code></p>
              <p><strong>customization_groups:</strong> <code>Name~single~1~true~Opt1:+0;Opt2:+2.45|Name2~...</code></p>
              <p><strong>tags / ingredients:</strong> comma-separated, e.g. <code>popular, deal</code></p>
              <p><strong>flavours:</strong> <code>Chicken Tikka:+0|Pepperoni:+0|Kabab Crust:+0</code> — auto-creates a "Flavours" choice group</p>
              <p><strong>flavour_count:</strong> how many flavours a customer picks (1 = single, 2+ = multi-select up to that number)</p>
            </div>
          </div>

          {/* Update mode */}
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-purple-900">Update existing items</p>
                <p className="text-sm text-purple-700 mt-1">
                  Matched rows update the existing item instead of creating duplicates. Rows match by the
                  <code> id</code> column (included in an OrderFlow CSV export) or by exact name within category.
                </p>
              </div>
              <Switch checked={updateExisting} onCheckedChange={setUpdateExisting} />
            </div>
          </div>

          {/* File Upload */}
          <div className="border-2 border-dashed rounded-lg p-6 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
              id="csv-upload"
            />
            <label htmlFor="csv-upload" className="cursor-pointer">
              <Upload className="w-10 h-10 mx-auto text-gray-400 mb-3" />
              <p className="font-medium text-gray-700">
                {file ? file.name : 'Click to upload CSV file'}
              </p>
              <p className="text-sm text-gray-500 mt-1">
                or drag and drop
              </p>
            </label>
            {file && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => {
                  setFile(null);
                  setPreview([]);
                  setRowPlan([]);
                  parsedRowsRef.current = [];
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
              >
                <X className="w-4 h-4 mr-1" />
                Remove
              </Button>
            )}
          </div>

          {/* Preview */}
          {preview.length > 0 && (
            <div className="border rounded-lg overflow-hidden">
              <div className="bg-gray-100 px-4 py-2 font-medium text-sm flex items-center justify-between flex-wrap gap-2">
                <span>Preview (first 5 of {rowPlan.length} rows)</span>
                <span className="flex gap-2">
                  <Badge className="bg-green-500">{planCounts.creates} new</Badge>
                  {planCounts.updates > 0 && (
                    updateExisting
                      ? <Badge className="bg-blue-500">{planCounts.updates} updates</Badge>
                      : <Badge className="bg-amber-500">{planCounts.updates} name matches (would duplicate)</Badge>
                  )}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-left">Name</th>
                      <th className="px-3 py-2 text-left">Price</th>
                      <th className="px-3 py-2 text-left">Available</th>
                      <th className="px-3 py-2 text-left">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((row, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-3 py-2">{getColumn(row, 'category_name', 'category')}</td>
                        <td className="px-3 py-2">{getColumn(row, 'name')}</td>
                        <td className="px-3 py-2">{getColumn(row, 'base_price', 'price')}</td>
                        <td className="px-3 py-2">
                          <Badge className={getColumn(row, 'is_available').toLowerCase() !== 'false' ? 'bg-green-500' : 'bg-gray-500'}>
                            {getColumn(row, 'is_available').toLowerCase() !== 'false' ? 'Yes' : 'No'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          {(() => {
                            const p = rowPlan[idx];
                            if (!p) return null;
                            if (!p.matched) return <Badge className="bg-green-500">New item</Badge>;
                            if (updateExisting) return <Badge className="bg-blue-500">Update</Badge>;
                            return <Badge className="bg-amber-500">Duplicate name</Badge>;
                          })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Errors */}
          {errors.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside space-y-1">
                  {errors.slice(0, 5).map((error, idx) => (
                    <li key={idx} className="text-sm">{error}</li>
                  ))}
                  {errors.length > 5 && (
                    <li className="text-sm">...and {errors.length - 5} more errors</li>
                  )}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Import Result */}
          {importResult && (
            <Alert className={importResult.errorCount === 0 ? 'border-green-500 bg-green-50' : 'border-yellow-500 bg-yellow-50'}>
              <CheckCircle className={`h-4 w-4 ${importResult.errorCount === 0 ? 'text-green-600' : 'text-yellow-600'}`} />
              <AlertDescription>
                <p className="font-medium">
                  Import completed: {importResult.successCount} created
                  {importResult.updateCount > 0 && `, ${importResult.updateCount} updated`}
                  {importResult.errorCount > 0 && `, ${importResult.errorCount} failed`}
                </p>
              </AlertDescription>
            </Alert>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {importResult ? 'Close' : 'Cancel'}
            </Button>
            {!importResult && (
              <Button 
                onClick={handleImport} 
                disabled={!file || preview.length === 0 || importing}
              >
                {importing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Import {planCounts.creates} new{updateExisting && planCounts.updates > 0 ? ` + ${planCounts.updates} updates` : ''}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}