import { toast } from '@/lib/dialogs';
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import VideoHeaderSection from './VideoHeaderSection';
import DrillInHomeCardSection from './DrillInHomeCardSection';
import { DESIGN_SETTINGS_BY_ID } from '@/lib/designSettingsRegistry';
import { usesLayoutVariant } from '@/lib/layoutResolver';

// ── Items Display Card ────────────────────────────────────────────────────────
export function ItemsDisplayCard({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  return (
    <Card>
      <CardHeader><CardTitle>🍽️ Menu Item Display</CardTitle><CardDescription>Control how individual menu items appear to customers</CardDescription></CardHeader>
      <CardContent className="space-y-5">

        <div className="space-y-2">
          <Label>Item Image Shape</Label>
          <div className="grid grid-cols-3 gap-2">
            {['rounded','circle','square'].map(s => (
              <button key={s} onClick={() => sc({ image_shape: s })}
                className={`py-2 border-2 rounded-lg text-sm font-medium capitalize transition ${config.image_shape === s ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600'}`}>{s}</button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Image Overlay Opacity: {config.image_overlay_opacity}%</Label>
          <Input type="range" min="0" max="80" value={config.image_overlay_opacity} onChange={(e) => sc({ image_overlay_opacity: +e.target.value })} />
        </div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Item Badges & Labels</Label>
          {[
            { key: 'show_most_liked_badge', label: '🏆 Show "Most Liked" Badge', desc: 'Badge on featured items' },
            { key: 'show_halal_badge', label: '🟢 Show Halal Badge', desc: 'Halal-certified indicator' },
            { key: 'show_vege_badge', label: '🥗 Show Vegetarian Badge', desc: 'Veg indicator' },
            { key: 'show_discount_badge', label: '🔥 Show Discount Badge', desc: 'Sale/promo label' },
            { key: 'show_item_description', label: '📝 Show Item Description', desc: 'Short description text' },
            { key: 'show_prep_time', label: '⏱️ Show Prep Time', desc: 'Estimated prep time' },
            { key: 'show_calories', label: '🔢 Show Calories', desc: 'Calorie info on card' },
            { key: 'show_allergens', label: '⚠️ Show Allergen Info', desc: 'Allergen tags' },
          ].map(opt => (
            <div key={opt.key} className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <Label className="text-sm font-medium">{opt.label}</Label>
                <p className="text-xs text-gray-500">{opt.desc}</p>
              </div>
              {/* Registry-driven default so the switch matches the render:
                  prep time / calories / most-liked are opt-in (default false),
                  description & allergens default true. */}
              <Switch checked={config[opt.key] ?? (DESIGN_SETTINGS_BY_ID[opt.key]?.default ?? false)} onCheckedChange={(v) => sc({ [opt.key]: v })} />
            </div>
          ))}
        </div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Featured Section</Label>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <Label className="text-sm">Show Featured Section</Label>
            <Switch checked={config.show_featured !== false} onCheckedChange={(v) => sc({ show_featured: v })} />
          </div>
          {config.show_featured !== false && (
            <>
              <div>
                <Label className="text-sm">Section Title</Label>
                <Input value={config.featured_title || 'Featured Items'} onChange={(e) => sc({ featured_title: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-sm">Featured Style</Label>
                <Select value={config.featured_style || 'strip'} onValueChange={(v) => sc({ featured_style: v })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="strip">Strip — horizontal carousel</SelectItem>
                    <SelectItem value="story">Story — large hero cards</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(config.featured_style || 'strip') === 'story' && (
                <div>
                  <Label className="text-sm">Dishes Shown in Story</Label>
                  <Select value={String(config.featured_max || 4)} onValueChange={(v) => sc({ featured_max: Number(v) })}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 dishes</SelectItem>
                      <SelectItem value="4">4 dishes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Special Offers Section</Label>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <Label className="text-sm">Show Special Offers</Label>
            <Switch checked={config.show_special_offers !== false} onCheckedChange={(v) => sc({ show_special_offers: v })} />
          </div>
          {config.show_special_offers !== false && (
            <div>
              <Label className="text-sm">Section Title</Label>
              <Input value={config.special_offers_title || '🔥 Special Offers'} onChange={(e) => sc({ special_offers_title: e.target.value })} className="mt-1" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Header Basic Card (style presets, image, colours, headline) ────────────────
export function HeaderBasicCard({ config, setConfig, user, setUser, uploading, setUploading }) {
  const sc = (patch) => setConfig({ ...config, ...patch });

  const handleHeaderBgUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading((p) => ({ ...p, headerBg: true }));
    try {
      const { file_url } = await (await import('@/api/base44Client')).base44.integrations.Core.UploadFile({ file });
      setUser((p) => ({ ...p, vendor_header_bg_image: file_url }));
    } catch { toast.error('Upload failed'); }
    setUploading((p) => ({ ...p, headerBg: false }));
  };

  return (
    <Card>
      <CardHeader><CardTitle>🖼️ Header</CardTitle><CardDescription>The top of your customer menu</CardDescription></CardHeader>
      <CardContent className="space-y-5">

        <div className="space-y-2">
          <Label>Header Background Image</Label>
          {user?.vendor_header_bg_image ? (
            <div className="relative inline-block w-full">
              <img src={user.vendor_header_bg_image} alt="Header BG" className="w-full h-24 object-cover rounded-lg border-2 border-gray-200" />
              <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0" onClick={() => setUser((p) => ({ ...p, vendor_header_bg_image: '' }))}><X className="w-3 h-3" /></Button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
              <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
              <Input type="file" accept="image/*" disabled={uploading?.headerBg} className="max-w-xs mx-auto cursor-pointer" onChange={handleHeaderBgUpload} />
              {uploading?.headerBg && <p className="text-xs text-gray-500 mt-1">Uploading...</p>}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Header BG Color</Label><Input type="color" value={config.header_bg} onChange={(e) => sc({ header_bg: e.target.value })} /></div>
          <div className="space-y-2"><Label>Header Text Color</Label><Input type="color" value={config.header_text_color} onChange={(e) => sc({ header_text_color: e.target.value })} /></div>
        </div>

        <div className="border-t pt-4 space-y-3">
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label className="text-sm">Show Headline Overlay</Label><p className="text-xs text-gray-500">Display a headline & subheadline over the header</p></div>
            <Switch checked={config.hero_enabled === true} onCheckedChange={(v) => sc({ hero_enabled: v })} />
          </div>
          {config.hero_enabled && (
            <>
              <div className="space-y-2">
                <Label>Headline</Label>
                <Input value={config.hero_headline || ''} onChange={(e) => sc({ hero_headline: e.target.value })} placeholder="e.g., Authentic Flavors, Made Fresh Daily" />
              </div>
              <div className="space-y-2">
                <Label>Subheadline</Label>
                <Input value={config.hero_subheadline || ''} onChange={(e) => sc({ hero_subheadline: e.target.value })} placeholder="e.g., Order online for pickup or delivery" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Text Position</Label>
                  <Select value={config.hero_text_position || 'center'} onValueChange={(v) => sc({ hero_text_position: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="top">Top</SelectItem>
                      <SelectItem value="center">Center</SelectItem>
                      <SelectItem value="bottom">Bottom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Text Alignment</Label>
                  <Select value={config.hero_text_align || 'center'} onValueChange={(v) => sc({ hero_text_align: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="left">Left</SelectItem>
                      <SelectItem value="center">Center</SelectItem>
                      <SelectItem value="right">Right</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Text Color</Label>
                <div className="flex gap-2">
                  <Input type="color" value={config.hero_text_color || '#FFFFFF'} onChange={(e) => sc({ hero_text_color: e.target.value })} className="w-16 h-10" />
                  <Input value={config.hero_text_color || '#FFFFFF'} onChange={(e) => sc({ hero_text_color: e.target.value })} className="flex-1" />
                </div>
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Header Advanced Card (video, sizing, logo, sticky) ─────────────────────────
export function HeaderAdvancedCard({ config, setConfig, user, setUser, uploading, setUploading, menuItems }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  return (
    <Card>
      <CardHeader><CardTitle>Header — Advanced</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {usesLayoutVariant(config, 'drillin') && (
          <DrillInHomeCardSection config={config} setConfig={setConfig} menuItems={menuItems} vendor={user} />
        )}
        <VideoHeaderSection config={config} setConfig={setConfig} menuItems={menuItems} vendor={user} />

        <div className="space-y-2">
          <Label>Header Text Size: {config.header_text_size}px</Label>
          <Input type="range" min="14" max="32" value={config.header_text_size} onChange={(e) => sc({ header_text_size: +e.target.value })} />
        </div>

        <div className="space-y-2">
          <Label>BG Color Opacity: {config.header_bg_opacity}%</Label>
          <Input type="range" min="0" max="100" value={config.header_bg_opacity} onChange={(e) => sc({ header_bg_opacity: +e.target.value })} />
        </div>

        <div className="space-y-2">
          <Label>Header Height: {config.hero_height || 200}px</Label>
          <Input type="range" min="80" max="400" value={config.hero_height || 200} onChange={(e) => sc({ hero_height: +e.target.value })} />
        </div>

        <div className="space-y-2">
          <Label>Overlay Darkness: {config.hero_overlay_opacity || 0}%</Label>
          <Input type="range" min="0" max="80" value={config.hero_overlay_opacity || 0} onChange={(e) => sc({ hero_overlay_opacity: +e.target.value })} />
        </div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Logo Options</Label>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm">Logo Shape</Label>
              <Select value={config.logo_shape || 'circle'} onValueChange={(v) => sc({ logo_shape: v })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="circle">Circle</SelectItem>
                  <SelectItem value="square">Square</SelectItem>
                  <SelectItem value="rounded">Rounded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm">Logo Position</Label>
              <Select value={config.logo_position || 'center'} onValueChange={(v) => sc({ logo_position: v })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-sm">Logo Size: {config.logo_size || 80}px</Label>
            <Input type="range" min="40" max="140" value={config.logo_size || 80} onChange={(e) => sc({ logo_size: +e.target.value })} />
          </div>
          {[
            { key: 'show_store_description', label: 'Show Store Description' },
            { key: 'show_rating_in_header', label: 'Show Rating Stars' },
            { key: 'show_operating_hours', label: 'Show Operating Hours' },
          ].map(opt => (
            <div key={opt.key} className="flex items-center justify-between p-2.5 border rounded-lg">
              <Label className="text-sm">{opt.label}</Label>
              <Switch checked={config[opt.key] !== false} onCheckedChange={(v) => sc({ [opt.key]: v })} />
            </div>
          ))}
        </div>

      </CardContent>
    </Card>
  );
}

// ── Colors Advanced Card (full palette + gradients) ────────────────────────────
export function ColorsAdvancedCard({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  return (
    <Card>
      <CardHeader><CardTitle>🖌️ Full Color Palette</CardTitle><CardDescription>Fine-tune every color in your design</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {[
          { key: 'primary_color', label: 'Primary Brand Color', hint: 'Buttons, active tabs, highlights' },
          { key: 'secondary_color', label: 'Secondary Color', hint: 'Supporting elements, hover states' },
          { key: 'accent_color', label: 'Accent Color', hint: 'Badges, prices, special labels' },
          { key: 'background_color', label: 'Page Background', hint: 'Overall page body' },
          { key: 'card_bg_color', label: 'Card Background', hint: 'Menu item card fill' },
          { key: 'header_bg', label: 'Header Background', hint: 'Top header bar' },
          { key: 'header_text_color', label: 'Header Text', hint: 'Store name & header text' },
          ].map(({ key, label, hint }) => (
          <div key={key} className="flex items-center justify-between">
            <div className="flex-1">
              <Label className="text-sm font-medium">{label}</Label>
              <p className="text-xs text-gray-400">{hint}</p>
            </div>
            <div className="flex items-center gap-2 ml-2">
              <Input type="color" value={config[key] || '#000000'} onChange={(e) => sc({ [key]: e.target.value })} className="w-10 h-9 p-1 cursor-pointer" />
              <Input value={config[key] || ''} onChange={(e) => sc({ [key]: e.target.value })} className="w-24 text-xs" placeholder="#000000" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ── Spacing Card ───────────────────────────────────────────────────────────────
export function SpacingCard({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  return (
    <Card>
      <CardHeader><CardTitle>📐 Spacing & Density</CardTitle><CardDescription>Control padding, gaps and visual density</CardDescription></CardHeader>
      <CardContent className="space-y-5">

        <div className="space-y-2">
          <Label>Overall Density</Label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { val: 'compact', label: '🔲 Compact', desc: 'More items visible' },
              { val: 'normal', label: '▪ Normal', desc: 'Balanced spacing' },
              { val: 'roomy', label: '⬜ Roomy', desc: 'Airy & relaxed' },
            ].map(opt => (
              <button key={opt.val} onClick={() => sc({ density: opt.val })}
                className={`p-2.5 border-2 rounded-lg text-center transition ${config.density === opt.val ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <p className="font-bold text-xs">{opt.label}</p>
                <p className="text-[10px] text-gray-500">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2"><Label>Page Padding: {config.page_padding}px</Label><Input type="range" min="0" max="48" value={config.page_padding} onChange={(e) => sc({ page_padding: +e.target.value })} /></div>
        <div className="space-y-2"><Label>Card Gap: {config.card_gap || 12}px</Label><Input type="range" min="4" max="32" value={config.card_gap || 12} onChange={(e) => sc({ card_gap: +e.target.value })} /></div>
        <div className="space-y-2"><Label>Section Gap: {config.section_gap || 24}px</Label><Input type="range" min="8" max="64" value={config.section_gap || 24} onChange={(e) => sc({ section_gap: +e.target.value })} /></div>
        <div className="space-y-2"><Label>Card Padding: {config.card_padding || 12}px</Label><Input type="range" min="4" max="28" value={config.card_padding || 12} onChange={(e) => sc({ card_padding: +e.target.value })} /></div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Card Effects</Label>
          <div className="space-y-2">
            <Label className="text-sm">Card Border Style</Label>
            <Select value={config.card_border_style || 'none'} onValueChange={(v) => sc({ card_border_style: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No Border</SelectItem>
                <SelectItem value="solid">Solid Border</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Shadow Intensity: {config.shadow_intensity ?? 10}</Label>
            <Input type="range" min="0" max="30" value={config.shadow_intensity ?? 10} onChange={(e) => sc({ shadow_intensity: +e.target.value })} />
          </div>
        </div>

        <div className="border-t pt-4 space-y-3">
          <Label className="font-semibold">Scroll & Animation</Label>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label className="text-sm">Sticky Category Bar</Label><p className="text-xs text-gray-500">Category bar sticks while scrolling</p></div>
            <Switch checked={config.sticky_categories !== false} onCheckedChange={(v) => sc({ sticky_categories: v })} />
          </div>

        </div>
      </CardContent>
    </Card>
  );
}