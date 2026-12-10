import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Upload, X, Globe, Image as ImageIcon } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { SurfaceTag } from '../SurfaceControl';

// Small upload helper shared by the web cards.
const useImageUpload = () => {
  const [uploading, setUploading] = useState(false);
  const upload = async (file) => {
    if (!file) return null;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      return file_url;
    } catch { toast.error('Upload failed'); return null; }
    finally { setUploading(false); }
  };
  return { upload, uploading };
};

// ── Web header settings (separate web image, transparency-on-scroll, nav style, sticky, hero height) ──
export function WebHeaderCard({ config, setConfig, user, setUser, onWebEdit }) {
  const sc = (patch) => { setConfig({ ...config, ...patch }); onWebEdit?.(); };
  const { upload, uploading } = useImageUpload();

  const handleWebHeaderUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await upload(file);
    if (url) sc({ web_header_bg_image: url });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Web header image<SurfaceTag surface="web" /></Label>
        {(config.web_header_bg_image || user?.vendor_header_bg_image) ? (
          <div className="relative inline-block w-full">
            <img src={config.web_header_bg_image || user?.vendor_header_bg_image} alt="Web header" className="w-full h-24 object-cover rounded-lg border-2 border-gray-200" />
            {config.web_header_bg_image && (
              <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0" onClick={() => sc({ web_header_bg_image: '' })}><X className="w-3 h-3" /></Button>
            )}
          </div>
        ) : (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
            <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
            <Input type="file" accept="image/*" disabled={uploading} className="max-w-xs mx-auto cursor-pointer" onChange={handleWebHeaderUpload} />
            {uploading && <p className="text-xs text-gray-500 mt-1">Uploading...</p>}
          </div>
        )}
        <p className="text-xs text-gray-400">Optional. Falls back to your main header image when not set. Use a wide (16:9) crop for desktop.</p>
      </div>

      <div className="space-y-2">
        <Label>Navigation style<SurfaceTag surface="web" /></Label>
        <Select value={config.web_nav_style || 'top-bar'} onValueChange={(v) => sc({ web_nav_style: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="top-bar">Top category bar</SelectItem>
            <SelectItem value="sidebar">Left sidebar</SelectItem>
            <SelectItem value="centered">Centered top bar</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

// ── Web menu settings (columns, max width, footer layout, hover, banner, spacing, search) ──
export function WebMenuCard({ config, setConfig, onWebEdit }) {
  const sc = (patch) => { setConfig({ ...config, ...patch }); onWebEdit?.(); };
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Columns per row<SurfaceTag surface="web" /></Label>
        <div className="grid grid-cols-5 gap-2">
          {[2, 3, 4, 5, 6].map((n) => (
            <button key={n} onClick={() => sc({ web_columns: n })} className={`p-2.5 border-2 rounded-lg text-center transition ${(config.web_columns ?? config.menu_columns ?? 2) === n ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <p className="font-bold text-sm">{n}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Max content width<SurfaceTag surface="web" /></Label>
        <Select value={config.web_max_width || 'standard'} onValueChange={(v) => sc({ web_max_width: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="narrow">Narrow (1024px)</SelectItem>
            <SelectItem value="standard">Standard (1152px)</SelectItem>
            <SelectItem value="wide">Wide (1280px)</SelectItem>
            <SelectItem value="full">Full width</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Search bar placement<SurfaceTag surface="web" /></Label>
        <Select value={config.web_search_placement || 'above-menu'} onValueChange={(v) => sc({ web_search_placement: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="in-header">In header</SelectItem>
            <SelectItem value="above-menu">Above menu</SelectItem>
            <SelectItem value="sticky">Sticky (stays on scroll)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between p-3 border rounded-lg">
        <div>
          <Label className="text-sm font-medium">Card hover effects<SurfaceTag surface="web" /></Label>
          <p className="text-xs text-gray-500">Lift/shadow on hover for web menu cards</p>
        </div>
        <Switch checked={config.web_hover_effects !== false} onCheckedChange={(v) => sc({ web_hover_effects: v })} />
      </div>
    </div>
  );
}

// ── Web SEO + favicon (page title, meta description, OG image, favicon) ──
export function WebSeoCard({ config, setConfig, user, onWebEdit }) {
  const sc = (patch) => { setConfig({ ...config, ...patch }); onWebEdit?.(); };
  const { upload, uploading } = useImageUpload();
  const handleOg = async (e) => { const url = await upload(e.target.files?.[0]); if (url) sc({ web_seo_og_image: url }); };
  const handleFavicon = async (e) => { const url = await upload(e.target.files?.[0]); if (url) sc({ web_favicon_url: url }); };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-blue-50/50 p-3 text-xs text-muted-foreground space-y-1">
        <p className="font-medium text-foreground flex items-center gap-1"><Globe className="w-3.5 h-3.5" /> Search & social preview</p>
        <p>Used when your menu link is shared on Google, WhatsApp, Facebook, etc. Leave blank to use sensible defaults from your store name and header image.</p>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Page title</Label>
        <Input value={config.web_seo_title || ''} onChange={(e) => sc({ web_seo_title: e.target.value })} placeholder={user?.vendor_store_name ? `${user.vendor_store_name} — Online Menu` : 'Your store — Online Menu'} />
        <p className="text-[11px] text-gray-400">Shows as the browser tab title and the blue search-result link.</p>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Meta description</Label>
        <Textarea value={config.web_seo_description || ''} onChange={(e) => sc({ web_seo_description: e.target.value })} placeholder="A one-line summary of your menu shown under the search result." rows={3} />
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Social share image (OG)</Label>
        {config.web_seo_og_image ? (
          <div className="relative inline-block">
            <img src={config.web_seo_og_image} alt="OG preview" className="w-full max-w-xs h-24 object-cover rounded-lg border-2 border-gray-200" />
            <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0" onClick={() => sc({ web_seo_og_image: '' })}><X className="w-3 h-3" /></Button>
          </div>
        ) : (
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
            <ImageIcon className="w-8 h-8 mx-auto mb-2 text-gray-400" />
            <Input type="file" accept="image/*" disabled={uploading} className="max-w-xs mx-auto cursor-pointer" onChange={handleOg} />
            {uploading && <p className="text-xs text-gray-500 mt-1">Uploading...</p>}
            <p className="text-[11px] text-gray-400 mt-1">Recommended 1200×630px. Falls back to your header image.</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-xs">Favicon</Label>
        {config.web_favicon_url ? (
          <div className="relative inline-block">
            <img src={config.web_favicon_url} alt="Favicon" className="w-10 h-10 object-contain rounded border border-gray-200" />
            <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-6 h-6 p-0" onClick={() => sc({ web_favicon_url: '' })}><X className="w-3 h-3" /></Button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-2 text-center flex-1">
              <Input type="file" accept="image/*" disabled={uploading} className="cursor-pointer" onChange={handleFavicon} />
              {uploading && <p className="text-xs text-gray-500 mt-1">Uploading...</p>}
            </div>
            <p className="text-[11px] text-gray-400">Defaults to your logo.</p>
          </div>
        )}
      </div>
    </div>
  );
}