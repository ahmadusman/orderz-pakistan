import React, { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ArrowDown, ArrowUp, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';

// One row of the vendor's Deals list: a deal FEATURES a menu item (required),
// with optional copy over it. The photo defaults to the product's own photo, so
// the optional upload is only an override. Presentational — it edits the draft
// row the section holds.
export default function DealRow({
  deal, products = [], onChange, onRemove, onMoveUp, onMoveDown, isFirst, isLast,
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const product = products.find((p) => p.id === deal.product_id);
  const photo = deal.image_url || product?.image_url || '';

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onChange({ image_url: file_url });
    } catch {
      toast.error('Failed to upload the deal image');
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="rounded-lg border p-3 space-y-2.5">
      <div className="flex gap-3">
        <div className="w-16 h-16 rounded-md bg-muted flex items-center justify-center overflow-hidden shrink-0">
          {photo ? (
            <img src={photo} alt="" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-gray-400" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <Label className="text-xs">Product this deal features</Label>
          <Select
            value={deal.product_id || 'none'}
            onValueChange={(v) => onChange({ product_id: v === 'none' ? '' : v })}
          >
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder="Pick a product" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Pick a product…</SelectItem>
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={deal.headline || ''}
            onChange={(e) => onChange({ headline: e.target.value })}
            placeholder={product ? `Headline (default: ${product.name})` : 'Headline, e.g. 20% off'}
            className="h-8 text-sm font-medium"
          />
          <Input
            value={deal.eyebrow || ''}
            onChange={(e) => onChange({ eyebrow: e.target.value })}
            placeholder="Eyebrow (optional), e.g. LIMITED TIME"
            className="h-8 text-xs"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" />
        <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
          <Upload className="w-3.5 h-3.5 mr-1.5" />
          {uploading ? 'Uploading...' : deal.image_url ? 'Replace photo' : 'Override photo'}
        </Button>
        {deal.image_url && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ image_url: '' })}>
            <X className="w-3.5 h-3.5 mr-1" /> Use product photo
          </Button>
        )}

        <div className="ml-auto flex items-center gap-1">
          <Label className="text-xs mr-1">Show</Label>
          <Switch checked={deal.is_active !== false} onCheckedChange={(v) => onChange({ is_active: v })} />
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