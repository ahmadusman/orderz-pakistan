import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Loader2, Search } from 'lucide-react';

// Capture path: pick a vendor, read its current design settings server-side,
// strip vendor-specific bits, return the sanitized config to the editor.
export default function CaptureVendorDialog({ open, onClose, onCaptured }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [capturing, setCapturing] = useState(null);

  const search = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const vendors = await base44.entities.User.filter({ role: 'user' }, '-created_date', 50);
      const q = query.toLowerCase();
      setResults(vendors.filter((v) => (v.vendor_store_name || v.full_name || v.email || '').toLowerCase().includes(q)));
    } catch { toast.error('Search failed'); }
    setLoading(false);
  };

  const capture = async (vendor) => {
    setCapturing(vendor.id);
    try {
      const res = await base44.functions.invoke('manageDesignTemplate', { action: 'capture', vendor_id: vendor.id });
      onCaptured({ config: res.data.config, preview_colors: res.data.preview_colors, vendor_name: res.data.vendor_name });
      onClose();
      toast.success(`Captured design from ${res.data.vendor_name || vendor.vendor_store_name}`);
    } catch (e) { toast.error(e?.response?.data?.error || 'Capture failed'); }
    setCapturing(null);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Capture from a vendor</DialogTitle>
          <DialogDescription>Pick a vendor whose Design Studio settings you want to save as a reusable template. Vendor-specific images, logo and store name are stripped automatically.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search vendor name…" onKeyDown={(e) => e.key === 'Enter' && search()} />
          <Button onClick={search} variant="outline"><Search className="w-4 h-4" /></Button>
        </div>
        <div className="max-h-64 overflow-y-auto space-y-1">
          {loading && <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin" /></div>}
          {results.map((v) => (
            <button key={v.id} onClick={() => capture(v)} disabled={capturing === v.id} className="w-full text-left px-3 py-2 border rounded-lg hover:bg-muted transition flex items-center justify-between">
              <div>
                <p className="font-medium text-sm">{v.vendor_store_name || v.full_name}</p>
                <p className="text-xs text-muted-foreground">{v.email}</p>
              </div>
              {capturing === v.id && <Loader2 className="w-4 h-4 animate-spin" />}
            </button>
          ))}
          {!loading && results.length === 0 && query && <p className="text-sm text-muted-foreground text-center py-4">No vendors found.</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}