import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ArrowDown, ArrowUp, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';

// One banner in the vendor's Banners list. Presentational: it edits the draft row
// the section holds and uploads the image (public storage — the customer menu
// renders these URLs). The image is required; the linked product is optional and
// only decides what a tap opens.
export default function BannerRow({
  banner, products = [], onChange, onRemove, onMoveUp, onMoveDown, isFirst, isLast,
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onChange({ image_url: file_url });
    } catch {
      toast.error('Failed to upload the banner image');
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const linked = products.find((p) => p.id === banner.product_id);

  return (
    <div className="rounded-lg border p-3 space-y-2.5">
      <div className="flex gap-3">
        <div className="w-24 h-12 rounded-md bg-muted flex items-center justify-center overflow-hidden shrink-0">
          {banner.image_url ? (
            <img src={banner.image_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-gray-400" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" />
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            {uploading ? 'Uploading...' : banner.image_url ? 'Replace image' : 'Upload image'}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            {banner.image_url
              ? (banner.orientation === 'vertical' ? 'Portrait crops best (roughly 3:4).' : 'Wide works best (roughly 2:1).')
              : 'Required — the banner is the photo.'}
          </p>
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Opens (optional)</Label>
        <Select
          value={banner.product_id || 'none'}
          onValueChange={(v) => onChange({ product_id: v === 'none' ? '' : v })}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="No product — display only" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No product — display only</SelectItem>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-muted-foreground">
          {linked ? `Tapping this banner opens ${linked.name}.` : 'Without a product the banner is display only.'}
        </p>
      </div>

      <div className="flex items-center gap-1">
        <Label className="text-xs mr-1">Show</Label>
        <Switch checked={banner.is_active !== false} onCheckedChange={(v) => onChange({ is_active: v })} />
        <div className="ml-auto flex items-center gap-1">
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={onMoveUp} disabled={isFirst}>
            <ArrowUp className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={onMoveDown} disabled={isLast}>
            <ArrowDown className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-red-600" onClick={onRemove}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}