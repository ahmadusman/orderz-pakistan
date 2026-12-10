import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Upload, X, ImageIcon, Sparkles, Wand2, Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { GOOGLE_FONTS } from '@/lib/googleFonts';
import { usesLayoutVariant } from '@/lib/layoutResolver';
import { normalizeHex } from '@/lib/designTemplateValidation';
import { DESIGN_TEMPLATES } from '@/lib/designTemplates';
import { ColorsAdvancedCard } from '../AdvancedDesignTabs';
import ContrastChecker from '../ContrastChecker';
import Disclosure from '../Disclosure';
import { SurfaceControl, SurfaceNote } from '../SurfaceControl';
import { WebSeoCard } from './WebSurfaceCards';
import FoodgoScopeNotice from '../FoodgoScopeNotice';

export default function BrandSection({ config, setConfig, user, setUser, uploading, setUploading, PATTERN_BACKGROUNDS, onWebEdit }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const [surface, setSurface] = useState('web');
  // Surface-aware: the variant may come from a per-surface override rather
  // than the shared key (usesLayoutVariant covers both).
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  // Opting out must clear every surface, or a surviving override keeps the
  // variant alive on one surface after the vendor switched away.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });

  const [suggestedPalette, setSuggestedPalette] = useState(null);
  const [generatingPalette, setGeneratingPalette] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading((prev) => ({ ...prev, logo: true }));
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setUser((prev) => ({ ...prev, vendor_logo_url: file_url }));
      generateColorPalette(file_url);
    } catch { toast.error('Failed to upload logo'); }
    setUploading((prev) => ({ ...prev, logo: false }));
  };

  const generateColorPalette = async (logoUrl) => {
    if (!logoUrl) return;
    setGeneratingPalette(true);
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: `Analyze this logo image and extract the dominant colors. Generate a beautiful, harmonious color palette suitable for a restaurant/food delivery app design.
Return a JSON with: primary_color, secondary_color, accent_color, background_color, header_bg, header_text_color, palette_name, description.
Make sure all colors work well together and provide good contrast.`,
        file_urls: [logoUrl],
        response_json_schema: { type: "object", properties: { primary_color: { type: "string" }, secondary_color: { type: "string" }, accent_color: { type: "string" }, background_color: { type: "string" }, header_bg: { type: "string" }, header_text_color: { type: "string" }, palette_name: { type: "string" }, description: { type: "string" } } }
      });
      setSuggestedPalette(response);
    } catch (error) { console.error('Failed to generate palette:', error); }
    setGeneratingPalette(false);
  };

  const applyGeneratedPalette = () => {
    if (!suggestedPalette) return;
    // The LLM can return shorthand ("#000") or malformed hex; normalise before
    // writing so a bad colour never lands in the draft (and never blocks save).
    const norm = (c) => normalizeHex(c) || undefined;
    setConfig((prev) => ({
      ...prev,
      primary_color: norm(suggestedPalette.primary_color) || prev.primary_color,
      secondary_color: norm(suggestedPalette.secondary_color) || prev.secondary_color,
      accent_color: norm(suggestedPalette.accent_color) || prev.accent_color,
      background_color: norm(suggestedPalette.background_color) || prev.background_color,
      header_bg: norm(suggestedPalette.header_bg) || prev.header_bg,
      header_text_color: norm(suggestedPalette.header_text_color) || prev.header_text_color,
    }));
    toast.success('Color palette applied! Click "Save & Enforce" to keep these colors.');
  };

  const handleBackgroundUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBackground(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfig((prev) => ({ ...prev, custom_background_url: file_url, custom_background_pattern: '' }));
    } catch { toast.error('Failed to upload background image'); }
    setUploadingBackground(false);
  };

  return (
    <div className="space-y-6">
      {isFoodgo && <FoodgoScopeNotice onSwitchToClassic={switchToClassic} />}
      {/* Logo */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ImageIcon className="w-5 h-5" />Store Logo</CardTitle><CardDescription>Upload your store logo (recommended: 200x200px)</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {user.vendor_logo_url ? (
            <div className="space-y-4">
              <div className="relative inline-block">
                <div className="p-3 rounded-lg border-2 border-gray-200" style={{ backgroundColor: user.vendor_logo_bg_color || '#FFFFFF', borderRadius: config.logo_shape === 'circle' ? '50%' : config.logo_shape === 'rounded' ? '16px' : '8px' }}>
                  <img src={user.vendor_logo_url} alt="Logo" className="w-32 h-32 object-cover" style={{ borderRadius: config.logo_shape === 'circle' ? '50%' : config.logo_shape === 'rounded' ? '12px' : '4px' }} />
                </div>
                <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-8 h-8 p-0" onClick={() => setUser((prev) => ({ ...prev, vendor_logo_url: '' }))}><X className="w-4 h-4" /></Button>
              </div>
              <div className="space-y-2">
                <Label>Logo Background Color</Label>
                <div className="flex gap-2 items-center">
                  <Input type="color" value={user.vendor_logo_bg_color || '#FFFFFF'} onChange={(e) => setUser((prev) => ({ ...prev, vendor_logo_bg_color: e.target.value }))} className="w-16 h-10" />
                  <Input value={user.vendor_logo_bg_color || '#FFFFFF'} onChange={(e) => setUser((prev) => ({ ...prev, vendor_logo_bg_color: e.target.value }))} placeholder="#FFFFFF" className="flex-1" />
                </div>
                <p className="text-xs text-gray-500">Background color for the logo shape</p>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
              <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <Input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploading.logo} className="max-w-xs mx-auto cursor-pointer" />
              {uploading.logo && <p className="text-sm text-gray-500 mt-2">Uploading...</p>}
            </div>
          )}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900"><strong>💡 Pro Tip:</strong> Your logo overlaps the header — half on the header, half below. Choose a logo background color that stands out.</p>
          </div>
        </CardContent>
      </Card>

      {!isFoodgo && (
        <>
      {/* Store name display */}
      <Card>
        <CardHeader><CardTitle>Store Name Display</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label htmlFor="show_logo">Show Logo</Label><p className="text-xs text-gray-500">Display logo image</p></div>
            <Switch id="show_logo" checked={config.show_logo} onCheckedChange={(checked) => sc({ show_logo: checked })} />
          </div>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label htmlFor="show_store_name">Show Store Name</Label><p className="text-xs text-gray-500">Display store name text</p></div>
            <Switch id="show_store_name" checked={config.show_store_name} onCheckedChange={(checked) => sc({ show_store_name: checked })} />
          </div>
        </CardContent>
      </Card>

      {/* Theme & Colors (basic) */}
      <Card>
        <CardHeader><CardTitle>Colours</CardTitle><CardDescription>Your brand colours</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Theme Mode</Label>
            <Select value={config.theme} onValueChange={(value) => sc({ theme: value })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Primary Color</Label><Input type="color" value={config.primary_color} onChange={(e) => sc({ primary_color: e.target.value })} /></div>
            <div className="space-y-2"><Label>Secondary Color</Label><Input type="color" value={config.secondary_color} onChange={(e) => sc({ secondary_color: e.target.value })} /></div>
            <div className="space-y-2"><Label>Accent Color</Label><Input type="color" value={config.accent_color} onChange={(e) => sc({ accent_color: e.target.value })} /></div>
            <div className="space-y-2"><Label>Background Color</Label><Input type="color" value={config.background_color} onChange={(e) => sc({ background_color: e.target.value })} /></div>
          </div>
          <div className="border-t pt-4 space-y-3">
            <Label className="font-semibold">Status Colours</Label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
              <div className="space-y-2"><Label className="text-xs">Star</Label><Input type="color" value={config.color_star || '#FFB400'} onChange={(e) => sc({ color_star: e.target.value })} /></div>
              <div className="space-y-2"><Label className="text-xs">Success</Label><Input type="color" value={config.color_success || '#16A34A'} onChange={(e) => sc({ color_success: e.target.value })} /></div>
              <div className="space-y-2"><Label className="text-xs">Danger</Label><Input type="color" value={config.color_danger || '#DC2626'} onChange={(e) => sc({ color_danger: e.target.value })} /></div>
              <div className="space-y-2"><Label className="text-xs">Warning</Label><Input type="color" value={config.color_warning || '#EA580C'} onChange={(e) => sc({ color_warning: e.target.value })} /></div>
              <div className="space-y-2"><Label className="text-xs">Info</Label><Input type="color" value={config.color_info || '#4F46E5'} onChange={(e) => sc({ color_info: e.target.value })} /></div>
            </div>
          </div>
        </CardContent>
      </Card>

      <ContrastChecker config={config} setConfig={setConfig} />

      {/* Fonts (basic) */}
      <Card>
        <CardHeader><CardTitle>Fonts</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Font Family</Label>
            <Select value={config.font_family} onValueChange={(value) => sc({ font_family: value })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{GOOGLE_FONTS.map(font => <SelectItem key={font} value={font}>{font}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Background toggle (basic) */}
      <Card>
        <CardHeader><CardTitle>Background</CardTitle><CardDescription>Use a custom background for your menu page</CardDescription></CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label htmlFor="custom_background_enabled">Enable Custom Background</Label><p className="text-sm text-gray-500">Use a pattern or image as page background</p></div>
            <Switch id="custom_background_enabled" checked={config.custom_background_enabled === true} onCheckedChange={(checked) => sc({ custom_background_enabled: checked })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div><CardTitle>Web & Mobile Brand</CardTitle><CardDescription>Surface-specific brand settings</CardDescription></div>
            <SurfaceControl value={surface} onChange={setSurface} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <SurfaceNote>Settings above apply to both web and mobile</SurfaceNote>
          {surface === 'web'
            ? (
              <div className="space-y-6">
                <div><h4 className="text-sm font-semibold mb-3">SEO &amp; favicon</h4><WebSeoCard config={config} setConfig={setConfig} user={user} onWebEdit={onWebEdit} /></div>
              </div>
            )
            : <p className="text-sm text-muted-foreground">Mobile inherits the shared logo, colours, fonts and background shown above.</p>}
        </CardContent>
      </Card>

      <Disclosure id="advanced" section="brand" label="Advanced options">
        {/* AI palette */}
        {user.vendor_logo_url && (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-600" />AI Color Palette Generator</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {!suggestedPalette ? (
                <div className="space-y-3">
                  <p className="text-sm text-purple-800">Let AI analyze your logo and suggest a perfect color palette.</p>
                  <Button onClick={() => generateColorPalette(user.vendor_logo_url)} disabled={generatingPalette} className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                    {generatingPalette ? <><div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2" />Analyzing Logo...</> : <><Wand2 className="w-4 h-4 mr-2" />Generate Color Palette</>}
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h5 className="font-semibold text-purple-900 mb-1">{suggestedPalette.palette_name}</h5>
                    <p className="text-sm text-purple-700">{suggestedPalette.description}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[['Primary','primary_color'],['Secondary','secondary_color'],['Accent','accent_color']].map(([lbl,k]) => (
                      <div key={k} className="space-y-1"><div className="h-12 rounded-lg border-2 border-white shadow-md" style={{ backgroundColor: suggestedPalette[k] }} /><p className="text-xs text-center text-gray-600">{lbl}</p></div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={applyGeneratedPalette} className="flex-1 bg-gradient-to-r from-green-600 to-teal-600"><Check className="w-4 h-4 mr-2" />Apply Palette</Button>
                    <Button variant="outline" onClick={() => generateColorPalette(user.vendor_logo_url)} disabled={generatingPalette}><Wand2 className="w-4 h-4" /></Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <ColorsAdvancedCard config={config} setConfig={setConfig} />

        <Card>
          <CardHeader><CardTitle>Typography</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label>Font Size: {config.font_size}px</Label><Input type="range" min="14" max="18" value={config.font_size} onChange={(e) => sc({ font_size: parseInt(e.target.value) })} /></div>
            <div className="space-y-2"><Label>Font Weight: {config.font_weight}</Label><Input type="range" min="300" max="700" step="100" value={config.font_weight} onChange={(e) => sc({ font_weight: parseInt(e.target.value) })} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Page Padding</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label>Page Padding: {config.page_padding}px</Label><Input type="range" min="0" max="48" value={config.page_padding} onChange={(e) => sc({ page_padding: parseInt(e.target.value) })} /></div>
          </CardContent>
        </Card>

        {config.custom_background_enabled && (
          <Card>
            <CardHeader><CardTitle>Custom Background Image</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6">
                {config.custom_background_url && !config.custom_background_pattern ? (
                  <div className="space-y-4">
                    <div className="relative inline-block">
                      <img src={config.custom_background_url} alt="Background Preview" className="w-full max-w-xs h-40 object-cover rounded-lg border-2 border-gray-200" />
                      <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-8 h-8 p-0" onClick={() => sc({ custom_background_url: '' })}><X className="w-4 h-4" /></Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center">
                    <Upload className="w-10 h-10 mx-auto mb-3 text-gray-400" />
                    <Input type="file" accept="image/*" onChange={handleBackgroundUpload} disabled={uploadingBackground} className="max-w-xs mx-auto cursor-pointer" />
                    {uploadingBackground && <p className="text-sm text-gray-500 mt-2">Uploading...</p>}
                    <p className="text-xs text-gray-500 mt-2">Recommended: High resolution image (1080x1920px or higher)</p>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-4"><div className="flex-1 h-px bg-gray-300" /><span className="text-sm text-gray-500 font-medium">OR</span><div className="flex-1 h-px bg-gray-300" /></div>
              <div>
                <Label className="text-base font-semibold mb-3 block">Choose Premade Pattern</Label>
                <div className="grid grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-2">
                  <div className={`relative cursor-pointer rounded-lg border-2 overflow-hidden transition-all ${!config.custom_background_pattern && !config.custom_background_url ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-400'}`} onClick={() => sc({ custom_background_pattern: '', custom_background_url: '' })}>
                    <div className="h-24 flex items-center justify-center bg-gray-100"><span className="text-xs text-gray-500">None</span></div>
                  </div>
                  {Object.entries(PATTERN_BACKGROUNDS).map(([templateId, pattern]) => {
                    const template = DESIGN_TEMPLATES.find(t => t.id === templateId);
                    const isSelected = config.custom_background_pattern === templateId;
                    return (
                      <div key={templateId} className={`relative cursor-pointer rounded-lg border-2 overflow-hidden transition-all ${isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-400'}`} onClick={() => sc({ custom_background_pattern: templateId, custom_background_url: '' })}>
                        <div className="h-24 bg-cover bg-center" style={{ backgroundImage: pattern, backgroundSize: 'cover' }} />
                        <div className="p-1.5 bg-white text-center"><span className="text-[10px] font-medium truncate block">{template?.name?.replace(/[🎉💝🌙🕌🇵🇰🐐👨👩🍁🛡️🎃🎄]/g, '').trim() || templateId}</span></div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </Disclosure>
      </>
      )}
      {isFoodgo && (
        <>
          <Card>
            <CardHeader><CardTitle>Brand Colour</CardTitle><CardDescription>The accent colour used across the Foodgo layout</CardDescription></CardHeader>
            <CardContent>
              <div className="space-y-2"><Label>Primary Color</Label><Input type="color" value={config.primary_color} onChange={(e) => sc({ primary_color: e.target.value })} /></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Font</CardTitle><CardDescription>The typeface used across the Foodgo layout</CardDescription></CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>Font Family</Label>
                <Select value={config.font_family} onValueChange={(value) => sc({ font_family: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{GOOGLE_FONTS.map(font => <SelectItem key={font} value={font}>{font}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}