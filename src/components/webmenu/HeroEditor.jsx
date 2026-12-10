import React from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Upload, X, Loader2 } from 'lucide-react';

function ColorRow({ label, configKey, config, setConfig, hint }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex-1 min-w-0">
        <Label className="text-sm font-medium">{label}</Label>
        {hint && <p className="text-xs text-gray-400">{hint}</p>}
      </div>
      <div className="flex items-center gap-1.5 ml-2">
        <input type="color" value={config[configKey] || '#000000'}
          onChange={(e) => setConfig(p => ({ ...p, [configKey]: e.target.value }))}
          className="w-8 h-8 rounded cursor-pointer border border-gray-200 p-0.5" />
        <Input value={config[configKey] || ''} onChange={(e) => setConfig(p => ({ ...p, [configKey]: e.target.value }))}
          className="w-20 text-xs h-8" placeholder="#000000" />
      </div>
    </div>
  );
}

export default function HeroEditor({ config, setConfig, user, uploadFile, uploading, onRemoveImage }) {
  const set = (k, v) => setConfig(p => ({ ...p, [k]: v }));
  const toggle = (k) => setConfig(p => ({ ...p, [k]: !p[k] }));

  return (
    <div className="space-y-5 bg-white rounded-xl p-4 border">
      {/* Enable */}
      <div className="flex items-center justify-between p-2 border rounded-lg">
        <div>
          <Label className="text-sm">Show Hero Banner</Label>
          <p className="text-xs text-gray-400">The top banner of your web menu</p>
        </div>
        <Switch checked={!!config.hero_enabled} onCheckedChange={() => toggle('hero_enabled')} />
      </div>

      {!config.hero_enabled && (
        <p className="text-xs text-gray-400 text-center">Hero banner is hidden. Toggle on to edit its content and styling.</p>
      )}

      {config.hero_enabled && (
        <>
          {/* Hero Background */}
          <div className="space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Hero Background</p>
            {user?.vendor_header_bg_image ? (
              <div className="relative">
                <img src={user.vendor_header_bg_image} alt="Hero" className="w-full h-28 object-cover rounded-lg border"/>
                <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0"
                  onClick={onRemoveImage}>
                  <X className="w-3 h-3"/>
                </Button>
              </div>
            ) : (
              <label className="flex items-center gap-2 cursor-pointer p-4 border-2 border-dashed rounded-lg hover:bg-gray-50">
                {uploading === 'header_bg' ? <Loader2 className="w-5 h-5 animate-spin text-gray-400"/> : <Upload className="w-5 h-5 text-gray-400"/>}
                <span className="text-sm text-gray-500">{uploading === 'header_bg' ? 'Uploading...' : 'Upload Hero Image'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={e => uploadFile(e, 'header_bg')} disabled={!!uploading}/>
              </label>
            )}
            <ColorRow label="Header BG Color" hint="Fallback when no image" configKey="header_bg" config={config} setConfig={setConfig}/>
            <div>
              <Label className="text-xs">Hero Height: {config.header_height}px</Label>
              <input type="range" min="80" max="320" value={config.header_height} onChange={e => set('header_height', +e.target.value)} className="w-full h-1.5 accent-blue-600 mt-1"/>
            </div>
            <div>
              <Label className="text-xs">Image Overlay Opacity: {config.header_overlay_opacity}%</Label>
              <input type="range" min="0" max="80" value={config.header_overlay_opacity} onChange={e => set('header_overlay_opacity', +e.target.value)} className="w-full h-1.5 accent-blue-600 mt-1"/>
            </div>
          </div>

          {/* Hero Text Content */}
          <div className="space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Hero Text Content</p>
            <div>
              <Label className="text-xs">Headline</Label>
              <Input value={config.hero_headline || ''} onChange={e => set('hero_headline', e.target.value)} className="h-9 text-sm mt-1" placeholder="e.g. Welcome to our table"/>
            </div>
            <div>
              <Label className="text-xs">Subheadline</Label>
              <Input value={config.hero_subheadline || ''} onChange={e => set('hero_subheadline', e.target.value)} className="h-9 text-sm mt-1" placeholder="e.g. Handcrafted dishes, made with love"/>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs mb-1.5 block">Text Position</Label>
                <div className="flex gap-1.5">
                  {['top','center','bottom'].map(p => (
                    <button key={p} onClick={() => set('hero_text_position', p)}
                      className={`flex-1 py-1.5 border-2 rounded-lg text-xs font-medium capitalize transition ${config.hero_text_position === p ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-gray-200 text-gray-600'}`}>{p}</button>
                  ))}
                </div>
              </div>
              <div>
                <Label className="text-xs mb-1.5 block">Text Align</Label>
                <div className="flex gap-1.5">
                  {['left','center','right'].map(p => (
                    <button key={p} onClick={() => set('hero_text_align', p)}
                      className={`flex-1 py-1.5 border-2 rounded-lg text-xs font-medium capitalize transition ${config.hero_text_align === p ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-gray-200 text-gray-600'}`}>{p}</button>
                  ))}
                </div>
              </div>
            </div>

            <ColorRow label="Hero Text Color" configKey="hero_text_color" config={config} setConfig={setConfig}/>
          </div>

          {/* CTA Button */}
          <div className="space-y-3">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Call-to-Action Button</p>
            <div className="flex items-center justify-between p-2 border rounded-lg">
              <div>
                <Label className="text-sm">Show CTA Button</Label>
                <p className="text-xs text-gray-400">A button overlaid on the hero</p>
              </div>
              <Switch checked={!!config.hero_cta_enabled} onCheckedChange={() => toggle('hero_cta_enabled')}/>
            </div>
            {config.hero_cta_enabled && (
              <div className="space-y-2">
                <div>
                  <Label className="text-xs">Button Text</Label>
                  <Input value={config.hero_cta_text || ''} onChange={e => set('hero_cta_text', e.target.value)} className="h-9 text-sm mt-1" placeholder="Order Now"/>
                </div>
                <div>
                  <Label className="text-xs">Button Link URL (optional)</Label>
                  <Input value={config.hero_cta_url || ''} onChange={e => set('hero_cta_url', e.target.value)} className="h-9 text-sm mt-1" placeholder="https:// or #section"/>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}