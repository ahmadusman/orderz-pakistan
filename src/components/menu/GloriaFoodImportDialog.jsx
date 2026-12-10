import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Loader2, Check, ChevronRight, AlertCircle, ShoppingBag, Store } from 'lucide-react';

export default function GloriaFoodImportDialog({ vendorId, categories, onImportComplete, children }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1); // 1=url, 2=review, 3=done
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [importedData, setImportedData] = useState(null);
  const [selectedItems, setSelectedItems] = useState({});
  const [applyProfile, setApplyProfile] = useState(true);
  const [importing, setImporting] = useState(false);

  // Impersonation-safe write target: when an admin is viewing a vendor, all
  // writes must land on the impersonated restaurant — never the admin's own
  // account (the bug that put imported items on the wrong profile before).
  // The effective vendor (including unclaimed listings) wins; the vendorId
  // prop is only a fallback for non-dashboard contexts.
  const { effectiveUser } = useEffectiveVendor();
  const writeVendorId = effectiveUser?.id || vendorId;

  const reset = () => {
    setStep(1);
    setInput('');
    setError('');
    setImportedData(null);
    setSelectedItems({});
    setApplyProfile(true);
    setLoading(false);
    setImporting(false);
  };

  const handleClose = () => { setOpen(false); reset(); };

  const handleFetch = async () => {
    if (!input.trim()) { setError('Please enter your GloriaFood restaurant URL or name'); return; }
    setLoading(true);
    setError('');
    try {
      const isUrl = input.trim().startsWith('http');
      const res = await base44.functions.invoke('importFromGloriaFood', {
        restaurantUrl: isUrl ? input.trim() : undefined,
        restaurantName: !isUrl ? input.trim() : undefined,
      });

      // Check for backend error response
      if (res.data?.error) {
        setError(res.data.error);
        setLoading(false);
        return;
      }

      const data = res.data?.data;
      if (!data?.categories?.length && !data?.restaurant?.name) {
        setError('Could not extract your GloriaFood menu. Try pasting the direct GloriaFood ordering/menu URL.');
        setLoading(false);
        return;
      }

      const sel = {};
      (data.categories || []).forEach((cat, ci) => {
        cat.items?.forEach((_, ii) => { sel[`${ci}_${ii}`] = true; });
      });
      setSelectedItems(sel);
      setImportedData(data);
      setStep(2);
    } catch (e) {
      setError(e.message || 'Failed to fetch your GloriaFood data. Please try again.');
    }
    setLoading(false);
  };

  const toggleItem = (key) => setSelectedItems(prev => ({ ...prev, [key]: !prev[key] }));
  const toggleCategory = (ci, cat) => {
    const allSelected = cat.items.every((_, ii) => selectedItems[`${ci}_${ii}`]);
    const updated = { ...selectedItems };
    cat.items.forEach((_, ii) => { updated[`${ci}_${ii}`] = !allSelected; });
    setSelectedItems(updated);
  };

  const totalSelected = Object.values(selectedItems).filter(Boolean).length;
  const r = importedData?.restaurant || {};

  const handleImport = async () => {
    setImporting(true);
    try {
      // 1. Update vendor profile with extracted restaurant details (optional)
      if (applyProfile && importedData.restaurant) {
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: writeVendorId });
        if (profiles.length > 0) {
          const profile = profiles[0];
          const update = {};
          if (r.name) update.vendor_store_name = r.name;
          if (r.description) update.vendor_description = r.description;
          if (r.currency) update.vendor_currency = r.currency;
          if (r.phone) update.vendor_phone = r.phone;
          if (r.whatsapp) update.vendor_whatsapp = r.whatsapp;
          if (r.email) update.vendor_email = r.email;
          if (r.address) update.vendor_location = { ...(profile.vendor_location || {}), address: r.address };
          if (r.order_types?.length) update.vendor_order_types = r.order_types;
          if (r.operating_hours && Object.keys(r.operating_hours).length) update.vendor_operating_hours = r.operating_hours;
          if (Object.keys(update).length) await base44.entities.PublicVendorProfile.update(profile.id, update);
        }
      }

      // 2. Create categories + menu items
      for (let ci = 0; ci < (importedData.categories || []).length; ci++) {
        const cat = importedData.categories[ci];
        const itemsForCat = cat.items.filter((_, ii) => selectedItems[`${ci}_${ii}`]);
        if (!itemsForCat.length) continue;

        let categoryId = categories?.find(c => c.name.toLowerCase() === cat.name.toLowerCase())?.id;
        if (!categoryId) {
          const newCat = await base44.entities.Category.create({
            vendor_id: writeVendorId,
            name: cat.name,
            is_active: true,
            sort_order: ci,
          });
          categoryId = newCat.id;
        }

        for (const item of itemsForCat) {
          await base44.entities.MenuItem.create({
            vendor_id: writeVendorId,
            category_id: categoryId,
            name: item.name,
            description: item.description || '',
            base_price: item.price || 0,
            is_available: item.is_available !== false,
            is_featured: false,
          });
        }
      }

      setStep(3);
      if (onImportComplete) onImportComplete();
    } catch (e) {
      setError('Import failed: ' + e.message);
    }
    setImporting(false);
  };

  const hasProfileData = r.name || r.description || r.currency || r.phone || r.email || r.address;

  return (
    <>
      <div onClick={() => setOpen(true)}>{children}</div>
      <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Store className="w-5 h-5 text-orange-600" />
              Import from GloriaFood
              {step > 1 && (
                <Badge style={{ backgroundColor: '#F97316' }} className="text-white ml-2">GloriaFood</Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            {/* Step 1: Enter URL */}
            {step === 1 && (
              <div className="space-y-4 p-1">
                <div className="rounded-xl p-4 border bg-orange-50 border-orange-200">
                  <p className="text-sm font-medium text-gray-700 mb-1">Paste your GloriaFood restaurant menu/ordering URL</p>
                  <p className="text-xs text-gray-500">We'll extract your full menu plus restaurant details (name, description, currency, contact, hours) and bring them into OrderFlow.</p>
                </div>

                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1.5">GloriaFood Restaurant URL or Name</label>
                  <Input
                    placeholder="https://www.gloriafood.com/your-restaurant or your restaurant name"
                    value={input}
                    onChange={(e) => { setInput(e.target.value); setError(''); }}
                    onKeyDown={(e) => e.key === 'Enter' && handleFetch()}
                    className="text-sm"
                  />
                  {error && (
                    <div className="flex items-center gap-2 mt-2 text-red-600 text-sm">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {error}
                    </div>
                  )}
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-700">
                  💡 <strong>Tip:</strong> For best results, paste the direct URL of your GloriaFood ordering page (the page customers use to view your menu). You can also type just the restaurant name.
                </div>

                <Button onClick={handleFetch} disabled={loading || !input.trim()} className="w-full" style={{ backgroundColor: '#F97316' }}>
                  {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Extracting your menu & details...</> : <><Store className="w-4 h-4 mr-2" /> Import from GloriaFood</>}
                </Button>
              </div>
            )}

            {/* Step 2: Review */}
            {step === 2 && importedData && (
              <div className="space-y-4 p-1">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-gray-800">{r.name || 'GloriaFood Restaurant'}</p>
                    <p className="text-sm text-gray-500">{totalSelected} items selected for import</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setStep(1)}>← Back</Button>
                </div>

                {/* Restaurant details card */}
                {hasProfileData ? (
                  <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-gray-700">Restaurant Details</p>
                      <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                        <input type="checkbox" checked={applyProfile} onChange={(e) => setApplyProfile(e.target.checked)} className="accent-orange-600" />
                        Apply to my store profile
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {r.currency && <div><span className="text-gray-400">Currency:</span> <span className="font-medium text-gray-700">{r.currency}</span></div>}
                      {r.phone && <div><span className="text-gray-400">Phone:</span> <span className="font-medium text-gray-700">{r.phone}</span></div>}
                      {r.email && <div><span className="text-gray-400">Email:</span> <span className="font-medium text-gray-700 truncate">{r.email}</span></div>}
                      {r.whatsapp && <div><span className="text-gray-400">WhatsApp:</span> <span className="font-medium text-gray-700">{r.whatsapp}</span></div>}
                      {r.address && <div className="col-span-2"><span className="text-gray-400">Address:</span> <span className="font-medium text-gray-700">{r.address}</span></div>}
                      {r.description && <div className="col-span-2"><span className="text-gray-400">Description:</span> <span className="text-gray-700">{r.description}</span></div>}
                      {r.order_types?.length > 0 && <div className="col-span-2"><span className="text-gray-400">Order types:</span> <span className="font-medium text-gray-700">{r.order_types.join(', ')}</span></div>}
                    </div>
                  </div>
                ) : null}

                {error && (
                  <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 p-3 rounded-lg">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}

                {/* Menu review */}
                <div className="space-y-3">
                  {(importedData.categories || []).map((cat, ci) => {
                    const allSelected = cat.items.every((_, ii) => selectedItems[`${ci}_${ii}`]);
                    const someSelected = cat.items.some((_, ii) => selectedItems[`${ci}_${ii}`]);
                    return (
                      <div key={ci} className="border rounded-xl overflow-hidden">
                        <button onClick={() => toggleCategory(ci, cat)} className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition">
                          <div className="flex items-center gap-2">
                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition ${allSelected ? 'bg-blue-500 border-blue-500' : someSelected ? 'bg-blue-200 border-blue-400' : 'border-gray-300'}`}>
                              {(allSelected || someSelected) && <Check className="w-3 h-3 text-white" />}
                            </div>
                            <span className="font-semibold text-gray-800">{cat.name}</span>
                            <Badge variant="outline" className="text-xs">{cat.items.length} items</Badge>
                          </div>
                        </button>
                        <div className="divide-y">
                          {cat.items.map((item, ii) => {
                            const key = `${ci}_${ii}`;
                            return (
                              <button key={ii} onClick={() => toggleItem(key)} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 transition text-left">
                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${selectedItems[key] ? 'bg-blue-500 border-blue-500' : 'border-gray-300'}`}>
                                  {selectedItems[key] && <Check className="w-2.5 h-2.5 text-white" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm text-gray-800 truncate">{item.name}</p>
                                  {item.description && <p className="text-xs text-gray-500 truncate">{item.description}</p>}
                                </div>
                                {item.price > 0 && <span className="text-sm font-bold text-blue-600 shrink-0">{item.price.toFixed(2)}</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Done */}
            {step === 3 && (
              <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
                  <Check className="w-8 h-8 text-green-600" />
                </div>
                <div>
                  <p className="text-xl font-bold text-gray-800">Import Complete!</p>
                  <p className="text-sm text-gray-500 mt-1">Your GloriaFood menu{applyProfile && hasProfileData ? ' and restaurant details' : ''} {applyProfile && hasProfileData ? 'have' : 'has'} been imported into OrderFlow.</p>
                </div>
                <Button onClick={handleClose} className="bg-green-600 hover:bg-green-700">Done</Button>
              </div>
            )}
          </div>

          {/* Footer actions */}
          {step === 2 && (
            <div className="border-t pt-4 flex items-center justify-between shrink-0">
              <p className="text-sm text-gray-500">{totalSelected} items will be imported{applyProfile && hasProfileData ? ' + profile updated' : ''}</p>
              <Button onClick={handleImport} disabled={importing || totalSelected === 0} className="bg-orange-600 hover:bg-orange-700">
                {importing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Importing...</> : <><ShoppingBag className="w-4 h-4 mr-2" />Import Now</>}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}