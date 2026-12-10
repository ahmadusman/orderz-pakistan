import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { Plus, Trash2, Store, Upload, Loader2, CheckCircle, Link as LinkIcon, ExternalLink, Copy, FileUp, Globe, Download } from 'lucide-react';
import { createPageUrl } from '@/utils';
import { buildCustomizationGroupsFromRow, SAMPLE_MENU_CSV } from '@/lib/menuImport';

function generateToken() {
  return 'clm_' + Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
}

function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// --- Menu field parsers (pipe / tilde separated) ---
function parseList(str) {
  if (!str) return [];
  return String(str).split('|').map(s => s.trim()).filter(Boolean);
}
function parseSizeVariations(str) {
  return parseListPairs(str).map(([name, adj]) => ({ name, price_adjustment: adj }));
}
function parseAddons(str) {
  return parseListPairs(str).map(([name, price]) => ({ name, price }));
}
function parsePreferences(str) {
  if (!str) return [];
  return String(str).split('|').map(s => {
    const [name, type, price] = s.split(':');
    return { name: name.trim(), type: (type || 'remove').trim(), price_adjustment: parseFloat(price) || 0 };
  }).filter(v => v.name);
}
function parseListPairs(str) {
  if (!str) return [];
  return String(str).split('|').map(s => {
    const [name, val] = s.split(':');
    return [name.trim(), parseFloat(val) || 0];
  }).filter(([name]) => name);
}
function parseCustomizationGroups(str) {
  if (!str) return [];
  return String(str).split('|').map(g => {
    const parts = g.split('~');
    if (parts.length < 2) return null;
    const name = parts[0].trim();
    const selection_type = parts[1].trim() === 'multiple' ? 'multiple' : 'single';
    const max = parseInt(parts[2]) || 1;
    const is_required = (parts[3] || '').trim().toLowerCase() === 'true';
    const options = (parts[4] || '').split(';').map(o => {
      const [oname, oadj] = o.split(':');
      return { name: oname.trim(), price_adjustment: parseFloat(oadj) || 0, is_default: false };
    }).filter(o => o.name);
    return { id: '', name, selection_type, max_selections: max, min_selections: is_required ? 1 : 0, is_required, options };
  }).filter(Boolean);
}
function parseBool(str, def = false) {
  if (str === undefined || str === '') return def;
  return String(str).trim().toLowerCase() === 'true' || str === '1';
}

// Build a full item object (with all rich fields) from a parsed row object
function buildItemFromRow(r) {
  const item = {
    name: (r.name || r.item_name || '').trim(),
    price: String(r.price ?? r.cost ?? ''),
    description: (r.description || r.desc || '').trim(),
    image_url: (r.image_url || r.image || '').trim(),
    is_available: parseBool(r.is_available, true),
    is_featured: parseBool(r.is_featured, false),
    is_vege: parseBool(r.is_vege || r.is_vegetarian, false),
    is_halal: parseBool(r.is_halal, false),
    size_variations: parseSizeVariations(r.size_variations || r.sizes || ''),
    addons: parseAddons(r.addons || ''),
    preferences: parsePreferences(r.preferences || ''),
    customization_groups: buildCustomizationGroupsFromRow(r),
    tags: parseList(r.tags || ''),
    ingredients: parseList(r.ingredients || ''),
    preparation_time: parseInt(r.preparation_time) || 15,
    serves: (r.serves || '').trim(),
  };
  return item;
}

// Sample CSV template imported from @/lib/menuImport (flavours-aware)

function downloadSampleMenuCsv() {
  const blob = new Blob([SAMPLE_MENU_CSV], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample_menu_format.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function BulkRestaurantCreator() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ---- Single Restaurant Form ----
  const [form, setForm] = useState({
    vendor_store_name: '',
    vendor_whatsapp: '',
    vendor_phone: '',
    vendor_currency: 'USD',
    vendor_description: '',
    address: '',
    subscription_package: 'standard',
  });
  const [categories, setCategories] = useState([{ name: '', items: [{ name: '', price: '', description: '' }] }]);
  const [createdProfile, setCreatedProfile] = useState(null);
  const [gloriaUrl, setGloriaUrl] = useState('');
  const [importingGloria, setImportingGloria] = useState(false);

  // ---- CSV Bulk ----
  const [csvText, setCsvText] = useState('');
  const [csvResults, setCsvResults] = useState(null);

  // ---- List of admin-created restaurants ----
  const { data: unclaimedProfiles, isLoading } = useQuery({
    queryKey: ['admin-created-restaurants'],
    queryFn: async () => {
      const res = await base44.entities.PublicVendorProfile.filter({ claim_status: 'unclaimed' }, '-created_date', 100);
      return res;
    },
  });

  const createSingleMutation = useMutation({
    mutationFn: async () => {
      if (!form.vendor_store_name) throw new Error('Store name is required');
      const tempVendorId = crypto.randomUUID();
      const claimToken = generateToken();
      let slug = slugify(form.vendor_store_name);

      // Ensure slug uniqueness
      const existing = await base44.entities.PublicVendorProfile.filter({ vendor_slug: slug });
      if (existing.length > 0) slug = slug + '-' + Math.random().toString(36).substring(2, 6);

      // Geocode address if provided
      let location = null;
      if (form.address) {
        try {
          const geoRes = await base44.functions.invoke('geocodeAddress', { address: form.address });
          if (geoRes.data?.location) location = geoRes.data.location;
        } catch { /* ignore geocoding failures */ }
      }

      // Create the profile
      const profile = await base44.entities.PublicVendorProfile.create({
        vendor_id: tempVendorId,
        vendor_slug: slug,
        vendor_store_name: form.vendor_store_name,
        vendor_whatsapp: form.vendor_whatsapp,
        vendor_phone: form.vendor_phone,
        vendor_currency: form.vendor_currency,
        vendor_description: form.vendor_description,
        vendor_location: location || { address: form.address },
        subscription_package: 'standard', // admin-created listings always start on Standard with a 30-day trial (starts on claim)
        claim_status: 'unclaimed',
        is_admin_created: true,
        is_preview_mode: true,
        vendor_order_types: ['pickup', 'delivery'],
        vendor_delivery_zone_type: 'radius',
        vendor_delivery_zone_polygon: [],
        vendor_banners: [],
        pwa_config: {},
      });
      // claim_token lives in the restricted VendorPaymentCredentials entity (not the public profile)
      await base44.entities.VendorPaymentCredentials.create({ vendor_id: tempVendorId, claim_token: claimToken });

      // Create categories + menu items
      for (let i = 0; i < categories.length; i++) {
        const cat = categories[i];
        if (!cat.name) continue;
        const createdCat = await base44.entities.Category.create({
          vendor_id: tempVendorId,
          name: cat.name,
          sort_order: i,
          is_active: true,
        });
        for (const item of cat.items) {
          if (!item.name) continue;
          await base44.entities.MenuItem.create({
            vendor_id: tempVendorId,
            category_id: createdCat.id,
            name: item.name,
            description: item.description || '',
            base_price: parseFloat(item.price) || 0,
            image_url: item.image_url || '',
            is_available: item.is_available !== undefined ? item.is_available : true,
            is_featured: item.is_featured || false,
            is_vege: item.is_vege || false,
            is_halal: item.is_halal || false,
            size_variations: item.size_variations || [],
            addons: item.addons || [],
            preferences: item.preferences || [],
            customization_groups: item.customization_groups || [],
            tags: item.tags || [],
            ingredients: item.ingredients || [],
            preparation_time: item.preparation_time || 15,
            serves: item.serves || '',
            sort_order: 0,
          });
        }
      }

      return { profile, claimToken, slug };
    },
    onSuccess: (data) => {
      setCreatedProfile(data);
      queryClient.invalidateQueries({ queryKey: ['admin-created-restaurants'] });
      toast({ title: 'Restaurant created!', description: `${data.profile.vendor_store_name} is ready to be claimed.` });
    },
    onError: (err) => toast({ title: 'Error', description: err.message, variant: 'destructive' }),
  });

  const createBulkMutation = useMutation({
    mutationFn: async () => {
      const lines = csvText.trim().split('\n');
      if (lines.length < 2) throw new Error('CSV needs a header row plus at least one data row');
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const results = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map(c => c.trim());
        const row = {};
        headers.forEach((h, idx) => row[h] = cols[idx] || '');
        if (!row.store_name) { results.push({ store_name: '', status: 'skipped (no name)' }); continue; }

        const tempVendorId = crypto.randomUUID();
        const claimToken = generateToken();
        let slug = slugify(row.store_name);
        const existing = await base44.entities.PublicVendorProfile.filter({ vendor_slug: slug });
        if (existing.length > 0) slug = slug + '-' + Math.random().toString(36).substring(2, 6);

        let location = null;
        if (row.address) {
          try {
            const geoRes = await base44.functions.invoke('geocodeAddress', { address: row.address });
            if (geoRes.data?.location) location = geoRes.data.location;
          } catch { /* ignore */ }
        }

        await base44.entities.PublicVendorProfile.create({
          vendor_id: tempVendorId,
          vendor_slug: slug,
          vendor_store_name: row.store_name,
          vendor_whatsapp: row.whatsapp || '',
          vendor_phone: row.phone || '',
          vendor_currency: row.currency || 'USD',
          vendor_description: row.description || '',
          vendor_location: location || { address: row.address || '' },
          subscription_package: 'standard', // admin-created listings always start on Standard with a 30-day trial (starts on claim)
          claim_status: 'unclaimed',
          is_admin_created: true,
          is_preview_mode: true,
          vendor_order_types: ['pickup', 'delivery'],
          vendor_delivery_zone_type: 'radius',
          vendor_delivery_zone_polygon: [],
          vendor_banners: [],
          pwa_config: {},
        });
        // claim_token lives in the restricted VendorPaymentCredentials entity (not the public profile)
        await base44.entities.VendorPaymentCredentials.create({ vendor_id: tempVendorId, claim_token: claimToken });
        results.push({ store_name: row.store_name, slug, claim_token: claimToken, status: 'created' });
      }
      return results;
    },
    onSuccess: (data) => {
      setCsvResults(data);
      queryClient.invalidateQueries({ queryKey: ['admin-created-restaurants'] });
      toast({ title: `Created ${data.filter(r => r.status === 'created').length} restaurants` });
    },
    onError: (err) => toast({ title: 'Error', description: err.message, variant: 'destructive' }),
  });

  const handleMenuUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      try {
        if (file.name.endsWith('.json')) {
          const data = JSON.parse(text);
          // Accept [{category, name, price, description}, ...] or {CategoryName: [{name, price, description}]}
          let parsed = [];
          if (Array.isArray(data)) {
            parsed = data;
          } else if (typeof data === 'object') {
            parsed = Object.entries(data).flatMap(([cat, items]) =>
              (Array.isArray(items) ? items : [items]).map(it => ({ category: cat, ...it }))
            );
          }
          const catsMap = {};
          parsed.forEach(r => {
            const cat = (r.category || r.cat || 'Uncategorized').trim();
            if (!catsMap[cat]) catsMap[cat] = [];
            catsMap[cat].push(buildItemFromRow(r));
          });
          const newCats = Object.entries(catsMap).map(([name, items]) => ({ name, items: items.filter(i => i.name) }));
          if (newCats.length && newCats.some(c => c.items.length)) {
            setCategories(newCats);
            toast({ title: `Imported ${newCats.reduce((n, c) => n + c.items.length, 0)} items in ${newCats.length} categories` });
          } else {
            toast({ title: 'No valid menu items found in JSON', variant: 'destructive' });
          }
        } else {
          // CSV (quote-aware): supports category,name,price,description + all rich columns
          const lines = text.trim().split(/\r?\n/).filter(l => l.trim());
          if (lines.length < 2) { toast({ title: 'CSV needs a header row + data', variant: 'destructive' }); return; }
          const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
          const nameIdx = headers.findIndex(h => ['name', 'item_name', 'item'].includes(h));
          if (nameIdx < 0) { toast({ title: 'CSV must have a "name" column', variant: 'destructive' }); return; }
          const catIdx = headers.findIndex(h => ['category', 'cat', 'category_name'].includes(h));
          const parseRow = (line) => {
            const cols = [];
            let cur = '', inQ = false;
            for (const ch of line) {
              if (ch === '"') inQ = !inQ;
              else if (ch === ',' && !inQ) { cols.push(cur.trim()); cur = ''; }
              else cur += ch;
            }
            cols.push(cur.trim());
            return cols;
          };
          const catsMap = {};
          for (let i = 1; i < lines.length; i++) {
            const cols = parseRow(lines[i]);
            const cat = (catIdx >= 0 ? cols[catIdx] : 'Uncategorized') || 'Uncategorized';
            if (!catsMap[cat]) catsMap[cat] = [];
            const row = {};
            headers.forEach((h, idx) => row[h] = cols[idx] !== undefined ? cols[idx] : '');
            catsMap[cat].push(buildItemFromRow(row));
          }
          const newCats = Object.entries(catsMap).map(([name, items]) => ({ name, items: items.filter(it => it.name) }));
          if (newCats.length && newCats.some(c => c.items.length)) {
            setCategories(newCats);
            toast({ title: `Imported ${newCats.reduce((n, c) => n + c.items.length, 0)} items in ${newCats.length} categories` });
          } else {
            toast({ title: 'No valid menu items found in CSV', variant: 'destructive' });
          }
        }
      } catch (err) {
        toast({ title: 'Failed to parse file', description: err.message, variant: 'destructive' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to clipboard' });
  };

  const handleGloriaImport = async () => {
    if (!gloriaUrl.trim()) return;
    setImportingGloria(true);
    try {
      const res = await base44.functions.invoke('importFromGloriaFood', { restaurantUrl: gloriaUrl.trim() });
      // invoke() wraps the reply; the function nests its payload under `data`
      // again ({ success, data: { restaurant, categories } }).
      if (res?.data?.error) throw new Error(res.data.error);
      const data = res?.data?.data;
      if (!data) throw new Error('No data returned');
      const r = data.restaurant || {};
      setForm(f => ({
        ...f,
        vendor_store_name: f.vendor_store_name || r.name || '',
        vendor_whatsapp: f.vendor_whatsapp || r.whatsapp || '',
        vendor_phone: f.vendor_phone || r.phone || '',
        vendor_currency: f.vendor_currency && f.vendor_currency !== 'USD' ? f.vendor_currency : (r.currency || 'USD'),
        vendor_description: f.vendor_description || r.description || '',
        address: f.address || r.address || '',
      }));
      toast({ title: `Imported from GloriaFood`, description: 'Store details loaded.' });
    } catch (err) {
      toast({ title: 'GloriaFood import failed', description: err.message, variant: 'destructive' });
    } finally {
      setImportingGloria(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="single">
        <TabsList>
          <TabsTrigger value="single"><Store className="w-4 h-4 mr-2" />Single Restaurant</TabsTrigger>
          <TabsTrigger value="bulk"><Upload className="w-4 h-4 mr-2" />Bulk CSV</TabsTrigger>
          <TabsTrigger value="list"><CheckCircle className="w-4 h-4 mr-2" />Unclaimed ({unclaimedProfiles?.length || 0})</TabsTrigger>
        </TabsList>

        {/* Single Restaurant Form */}
        <TabsContent value="single">
          <Card>
            <CardHeader><CardTitle>Create Restaurant Listing</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {createdProfile ? (
                <div className="bg-green-50 border border-green-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <p className="font-bold text-green-900">{createdProfile.profile.vendor_store_name} created successfully!</p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Label className="text-sm w-20">Menu URL:</Label>
                      <Input readOnly value={`${window.location.origin}${createPageUrl('WebMenu')}?slug=${createdProfile.slug}`} className="flex-1 text-sm" />
                      <Button size="sm" variant="outline" onClick={() => copyToClipboard(`${window.location.origin}${createPageUrl('WebMenu')}?slug=${createdProfile.slug}`)}><Copy className="w-3.5 h-3.5" /></Button>
                      <a href={`${window.location.origin}${createPageUrl('WebMenu')}?slug=${createdProfile.slug}`} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline"><ExternalLink className="w-3.5 h-3.5" /></Button></a>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-sm w-20">Claim URL:</Label>
                      <Input readOnly value={`${window.location.origin}${createPageUrl('ClaimRestaurant')}?token=${createdProfile.claimToken}`} className="flex-1 text-sm" />
                      <Button size="sm" variant="outline" onClick={() => copyToClipboard(`${window.location.origin}${createPageUrl('ClaimRestaurant')}?token=${createdProfile.claimToken}`)}><Copy className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                  <p className="text-xs text-green-700">Share the Claim URL with the restaurant owner so they can take over this listing.</p>
                  <Button variant="outline" onClick={() => { setCreatedProfile(null); setForm({ vendor_store_name: '', vendor_whatsapp: '', vendor_phone: '', vendor_currency: 'USD', vendor_description: '', address: '', subscription_package: 'standard' }); setCategories([{ name: '', items: [{ name: '', price: '', description: '' }] }]); }}>Create Another</Button>
                </div>
              ) : (
                <>
                  {/* Import from GloriaFood */}
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-blue-600" />
                      <p className="font-semibold text-sm text-blue-900">Import from GloriaFood</p>
                    </div>
                    <p className="text-xs text-blue-700">Paste the restaurant's GloriaFood ordering page URL to auto-fill the profile details and menu below.</p>
                    <div className="flex items-center gap-2">
                      <Input
                        value={gloriaUrl}
                        onChange={e => setGloriaUrl(e.target.value)}
                        placeholder="https://www.gloriafood.com/menu/..."
                        className="flex-1"
                      />
                      <Button onClick={handleGloriaImport} disabled={importingGloria || !gloriaUrl.trim()} size="sm">
                        {importingGloria ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Importing...</> : <><FileUp className="w-4 h-4 mr-2" />Import</>}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Store Name *</Label><Input value={form.vendor_store_name} onChange={e => setForm({ ...form, vendor_store_name: e.target.value })} placeholder="Pizza Palace" /></div>
                    <div><Label>WhatsApp</Label><Input value={form.vendor_whatsapp} onChange={e => setForm({ ...form, vendor_whatsapp: e.target.value })} placeholder="+1234567890" /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Phone</Label><Input value={form.vendor_phone} onChange={e => setForm({ ...form, vendor_phone: e.target.value })} /></div>
                    <div><Label>Currency</Label>
                      <Select value={form.vendor_currency} onValueChange={v => setForm({ ...form, vendor_currency: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="USD">USD</SelectItem><SelectItem value="CAD">CAD</SelectItem><SelectItem value="EUR">EUR</SelectItem><SelectItem value="GBP">GBP</SelectItem><SelectItem value="PKR">PKR</SelectItem><SelectItem value="AED">AED</SelectItem><SelectItem value="INR">INR</SelectItem></SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div><Label>Address</Label><Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="123 Main St, City, Country" /></div>
                  <div><Label>Description</Label><Textarea value={form.vendor_description} onChange={e => setForm({ ...form, vendor_description: e.target.value })} rows={2} /></div>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900">
                    <p className="font-semibold">Standard package · 30-day trial</p>
                    <p className="text-xs text-blue-700 mt-1">Admin-created listings always start on the Standard package. The 30-day trial begins the moment the owner claims the listing.</p>
                  </div>

                  {/* Menu Categories + Items */}
                  <div className="border-t pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="font-semibold text-sm">Menu (optional)</p>
                      <div className="flex items-center gap-2">
                        <label>
                          <input type="file" accept=".csv,.json" className="hidden" onChange={handleMenuUpload} />
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md cursor-pointer hover:bg-accent transition"><FileUp className="w-3.5 h-3.5" />Upload Menu File</span>
                        </label>
                        <Button size="sm" variant="outline" onClick={downloadSampleMenuCsv}><Download className="w-3.5 h-3.5 mr-1" />Sample CSV</Button>
                        <Button size="sm" variant="outline" onClick={() => setCategories([...categories, { name: '', items: [{ name: '', price: '', description: '' }] }])}><Plus className="w-3.5 h-3.5 mr-1" />Category</Button>
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mb-2">Use <span className="text-blue-600 font-medium">Sample CSV</span> to see the full format. Optional columns include <code className="bg-gray-100 px-1 rounded">image_url,is_available,is_featured,is_vege,is_halal,size_variations,addons,preferences,customization_groups,tags,ingredients,preparation_time,serves</code>.</p>
                    {categories.map((cat, ci) => (
                      <div key={ci} className="bg-gray-50 rounded-xl p-3 mb-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <Input placeholder="Category name (e.g. Pizza)" value={cat.name} onChange={e => { const c = [...categories]; c[ci].name = e.target.value; setCategories(c); }} className="flex-1" />
                          {categories.length > 1 && <Button size="icon" variant="ghost" onClick={() => setCategories(categories.filter((_, i) => i !== ci))}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                        </div>
                        {cat.items.map((item, ii) => (
                          <div key={ii} className="flex items-center gap-2 pl-4">
                            <Input placeholder="Item name" value={item.name} onChange={e => { const c = [...categories]; c[ci].items[ii].name = e.target.value; setCategories(c); }} className="flex-1" />
                            <Input placeholder="Price" type="number" value={item.price} onChange={e => { const c = [...categories]; c[ci].items[ii].price = e.target.value; setCategories(c); }} className="w-20" />
                            {cat.items.length > 1 && <Button size="icon" variant="ghost" onClick={() => { const c = [...categories]; c[ci].items = c[ci].items.filter((_, i) => i !== ii); setCategories(c); }}><Trash2 className="w-3.5 h-3.5 text-red-500" /></Button>}
                          </div>
                        ))}
                        <Button size="sm" variant="ghost" onClick={() => { const c = [...categories]; c[ci].items.push({ name: '', price: '', description: '' }); setCategories(c); }}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>
                      </div>
                    ))}
                  </div>

                  <Button onClick={() => createSingleMutation.mutate()} disabled={createSingleMutation.isPending || !form.vendor_store_name} className="w-full">
                    {createSingleMutation.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : 'Create Restaurant Listing'}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bulk CSV */}
        <TabsContent value="bulk">
          <Card>
            <CardHeader><CardTitle>Bulk Import via CSV</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900">
                <p className="font-semibold mb-1">CSV Format (comma-separated, first row = headers):</p>
                <code className="text-xs">store_name,whatsapp,phone,address,currency,description,package</code>
              </div>
              <Textarea rows={8} value={csvText} onChange={e => setCsvText(e.target.value)} placeholder="store_name,whatsapp,phone,address,currency,description,package&#10;Pizza Palace,+1234567890,,123 Main St,USD,Best pizza,standard&#10;Burger Barn,+1987654320,,456 Oak Ave,USD,Gourmet burgers,all_in_one" />
              <Button onClick={() => createBulkMutation.mutate()} disabled={createBulkMutation.isPending || !csvText.trim()}>
                {createBulkMutation.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Importing...</> : 'Import Restaurants'}
              </Button>
              {csvResults && (
                <div className="space-y-2">
                  <p className="font-semibold text-sm">{csvResults.filter(r => r.status === 'created').length} created:</p>
                  {csvResults.map((r, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg p-2">
                      {r.status === 'created' ? <CheckCircle className="w-4 h-4 text-green-500" /> : <span className="text-amber-500 text-xs">⚠</span>}
                      <span className="font-medium">{r.store_name || 'Unknown'}</span>
                      {r.slug && <Badge variant="secondary" className="text-xs">{r.slug}</Badge>}
                      {r.status !== 'created' && <span className="text-xs text-amber-600">{r.status}</span>}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* List of unclaimed */}
        <TabsContent value="list">
          <Card>
            <CardHeader><CardTitle>Unclaimed Restaurant Listings</CardTitle></CardHeader>
            <CardContent>
              {isLoading ? <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin" /></div> :
                !unclaimedProfiles || unclaimedProfiles.length === 0 ? <p className="text-center py-8 text-gray-400">No unclaimed listings</p> :
                <div className="space-y-2">
                  {unclaimedProfiles.map(p => (
                    <div key={p.id} className="flex items-center gap-3 bg-gray-50 rounded-xl p-3">
                      <Store className="w-5 h-5 text-gray-400" />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{p.vendor_store_name}</p>
                        <p className="text-xs text-gray-400">{p.vendor_whatsapp || 'No WhatsApp'} · {p.vendor_currency}</p>
                      </div>
                      <a href={`${window.location.origin}${createPageUrl('WebMenu')}?slug=${p.vendor_slug}`} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline"><ExternalLink className="w-3.5 h-3.5" /></Button></a>
                      <Button size="sm" variant="outline" onClick={async () => {
                        try {
                          const creds = await base44.entities.VendorPaymentCredentials.filter({ vendor_id: p.vendor_id });
                          const tk = creds[0]?.claim_token;
                          if (!tk) { alert('No claim token found for this listing.'); return; }
                          copyToClipboard(`${window.location.origin}${createPageUrl('ClaimRestaurant')}?token=${tk}`);
                        } catch (e) { alert('Could not load claim link: ' + (e.message || e)); }
                      }}><LinkIcon className="w-3.5 h-3.5" /></Button>
                    </div>
                  ))}
                </div>
              }
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}