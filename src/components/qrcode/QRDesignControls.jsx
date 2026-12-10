import React from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function QRDesignControls({ design, setDesign }) {
  const update = (key, val) => setDesign(prev => ({ ...prev, [key]: val }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs text-gray-500">QR Color</Label>
          <Input type="color" value={design.fgColor} onChange={e => update('fgColor', e.target.value)} className="h-10 p-1 cursor-pointer" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-gray-500">Background</Label>
          <Input type="color" value={design.bgColor} onChange={e => update('bgColor', e.target.value)} className="h-10 p-1 cursor-pointer" />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
        <Label className="text-sm cursor-pointer">Overlay Logo</Label>
        <Switch checked={design.showLogo} onCheckedChange={v => update('showLogo', v)} />
      </div>

      {design.showLogo && (
        <div className="space-y-1">
          <Label className="text-xs text-gray-500">Logo Size: {design.logoSize}%</Label>
          <input type="range" min="10" max="30" value={design.logoSize} onChange={e => update('logoSize', Number(e.target.value))} className="w-full accent-blue-500" />
        </div>
      )}

      <div className="space-y-1">
        <Label className="text-xs text-gray-500">Frame Style</Label>
        <Select value={design.frameStyle} onValueChange={v => update('frameStyle', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No Frame</SelectItem>
            <SelectItem value="simple">Simple Border</SelectItem>
            <SelectItem value="rounded">Rounded Border</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {design.frameStyle !== 'none' && (
        <div className="space-y-1">
          <Label className="text-xs text-gray-500">Label Text</Label>
          <Input value={design.labelText} onChange={e => update('labelText', e.target.value)} placeholder="Scan to View Menu" />
        </div>
      )}

      <div className="space-y-1">
        <Label className="text-xs text-gray-500">Download Size</Label>
        <Select value={String(design.downloadSize)} onValueChange={v => update('downloadSize', Number(v))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="500">500 × 500 px</SelectItem>
            <SelectItem value="1000">1000 × 1000 px</SelectItem>
            <SelectItem value="2000">2000 × 2000 px (HD)</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}