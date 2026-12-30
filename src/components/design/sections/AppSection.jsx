import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Smartphone, Upload, X, ImageIcon } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { GOOGLE_FONTS } from '@/lib/googleFonts';
import { DESIGN_TEMPLATES } from '@/lib/designTemplates';
import { usesLayoutVariant } from '@/lib/layoutResolver';
import FooterNavTab from '../FooterNavTab';
import Disclosure from '../Disclosure';
import { SurfaceControl, SurfaceNote } from '../SurfaceControl';
import DrillInScopeNotice from '../DrillInScopeNotice';

export default function AppSection({ config, setConfig, user, onWebEdit }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const [uploadingSplashBg, setUploadingSplashBg] = useState(false);
  const [uploadingWelcomeImg, setUploadingWelcomeImg] = useState(false);
  const [footerSurface, setFooterSurface] = useState('web');
  // Surface-aware: the variant may come from a per-surface override rather
  // than the shared key (usesLayoutVariant covers both).
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // Opting out must clear every surface, or a surviving override keeps the
  // variant alive on one surface after the vendor switched away.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });

  const handleSplashBackgroundUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSplashBg(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfig((prev) => ({ ...prev, splash_bg_image: file_url }));
    } catch { toast.error('Failed to upload splash background image'); }
    setUploadingSplashBg(false);
  };

  // One welcome control for both looks: the optional image shows on the Classic
  // in-header strip (welcome_strip_image); the text and enable toggle are mirrored
  // to both field sets so the vendor sets the welcome once.
  const handleWelcomeImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingWelcomeImg(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfig((prev) => ({ ...prev, welcome_strip_image: file_url }));
    } catch { toast.error('Failed to upload welcome image'); }
    setUploadingWelcomeImg(false);
  };

  return (
    <div className="space-y-6">
      {isDrillin && <DrillInScopeNotice onSwitchToClassic={switchToClassic} />}
      {!isFoodgo && (
        <>
      {/* Basic toggles */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Smartphone className="w-5 h-5 text-purple-600" />App Features</CardTitle><CardDescription>Turn features on or off — fine-tune in Advanced</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label>Enable Splash Screen</Label><p className="text-sm text-gray-500">Show splash screen when menu loads</p></div>
            <Switch checked={config.splash_enabled === true} onCheckedChange={(v) => sc({ splash_enabled: v })} />
          </div>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label>Show Search Bar</Label><p className="text-sm text-gray-500">Display search bar in customer menu</p></div>
            <Switch checked={config.show_search_bar !== false} onCheckedChange={(v) => sc({ show_search_bar: v })} />
          </div>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label>Show Welcome Message</Label><p className="text-sm text-gray-500">A banner on most layouts, and the in-header strip on the Classic design</p></div>
            <Switch checked={config.show_welcome_message !== false} onCheckedChange={(v) => sc({ show_welcome_message: v, welcome_strip_enabled: v })} />
          </div>
        </CardContent>
      </Card>

      <Disclosure id="advanced" section="app" label="Advanced options">
        {/* Splash full */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Smartphone className="w-5 h-5 text-purple-600" />Splash Screen</CardTitle><CardDescription>Design a branded splash screen shown when customers open your menu</CardDescription></CardHeader>
          {config.splash_enabled && (
            <CardContent className="space-y-6">
              <div className="border-2 border-purple-200 rounded-lg p-4 bg-purple-50">
                <Label className="text-base font-semibold mb-3 block text-purple-900">Generate from Template</Label>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-2">
                  {DESIGN_TEMPLATES.map((template) => (
                    <Button key={template.id} type="button" variant="outline" className="h-auto py-3 flex flex-col items-start gap-2 hover:border-purple-400" onClick={() => setConfig((prev) => ({ ...prev, splash_bg_color: template.config.primary_color, splash_text_color: template.config.header_text_color }))}>
                      <div className="flex gap-1 w-full">{template.preview_colors.slice(0, 2).map((color, idx) => <div key={idx} className="w-8 h-8 rounded" style={{ backgroundColor: color }} />)}</div>
                      <span className="text-xs font-medium text-left">{template.name.replace(/[🎉💝🌙🕌🇵🇰🐐👨👩🍁🛡️🎃🎄]/g, '').trim()}</span>
                    </Button>
                  ))}
                </div>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                <Label className="text-base font-semibold mb-3 block">Upload Background Image</Label>
                {config.splash_bg_image ? (
                  <div className="space-y-3">
                    <div className="relative inline-block">
                      <img src={config.splash_bg_image} alt="Splash Background" className="w-full max-w-xs h-40 object-cover rounded-lg border-2 border-gray-200" />
                      <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-8 h-8 p-0" onClick={() => sc({ splash_bg_image: '' })}><X className="w-4 h-4" /></Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center">
                    <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                    <Input type="file" accept="image/*" onChange={handleSplashBackgroundUpload} disabled={uploadingSplashBg} className="max-w-xs mx-auto cursor-pointer" />
                    {uploadingSplashBg && <p className="text-sm text-gray-500 mt-2">Uploading...</p>}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Background Color {config.splash_bg_image && '(fallback)'}</Label>
                  <div className="flex gap-2"><Input type="color" value={config.splash_bg_color || '#3B82F6'} onChange={(e) => sc({ splash_bg_color: e.target.value })} className="w-16 h-10" /><Input value={config.splash_bg_color || '#3B82F6'} onChange={(e) => sc({ splash_bg_color: e.target.value })} placeholder="#3B82F6" className="flex-1" /></div>
                </div>
                <div className="space-y-2">
                  <Label>Text Color</Label>
                  <div className="flex gap-2"><Input type="color" value={config.splash_text_color || '#FFFFFF'} onChange={(e) => sc({ splash_text_color: e.target.value })} className="w-16 h-10" /><Input value={config.splash_text_color || '#FFFFFF'} onChange={(e) => sc({ splash_text_color: e.target.value })} placeholder="#FFFFFF" className="flex-1" /></div>
                </div>
              </div>

              <div className="space-y-2"><Label>Logo Size: {config.splash_logo_size || 120}px</Label><Input type="range" min="60" max="200" value={config.splash_logo_size || 120} onChange={(e) => sc({ splash_logo_size: parseInt(e.target.value) })} /></div>
              <div className="flex items-center justify-between p-3 border rounded-lg"><div><Label>Show Store Name</Label><p className="text-sm text-gray-500">Display store name below logo</p></div><Switch checked={config.splash_show_store_name !== false} onCheckedChange={(checked) => sc({ splash_show_store_name: checked })} /></div>
              <div className="space-y-2"><Label>Tagline (Optional)</Label><Input value={config.splash_tagline || ''} onChange={(e) => sc({ splash_tagline: e.target.value })} placeholder="e.g., Fresh & Delicious Food" /></div>
              {config.splash_tagline && <div className="space-y-2"><Label>Tagline Size: {config.splash_tagline_size || 16}px</Label><Input type="range" min="12" max="24" value={config.splash_tagline_size || 16} onChange={(e) => sc({ splash_tagline_size: parseInt(e.target.value) })} /></div>}
              <div className="space-y-2"><Label>Duration: {config.splash_duration || 2} seconds</Label><Input type="range" min="1" max="5" step="0.5" value={config.splash_duration || 2} onChange={(e) => sc({ splash_duration: parseFloat(e.target.value) })} /></div>
              <div className="space-y-2"><Label>Animation Style</Label><Select value={config.splash_animation || 'fade'} onValueChange={(value) => sc({ splash_animation: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fade">Fade Out</SelectItem><SelectItem value="slide-up">Slide Up</SelectItem><SelectItem value="zoom">Zoom Out</SelectItem><SelectItem value="none">No Animation</SelectItem></SelectContent></Select></div>

              <div className="border-t pt-4"><Label className="text-base font-semibold mb-4 block">Preview</Label>
                <div className="rounded-lg overflow-hidden shadow-lg mx-auto relative" style={{ width: '200px', height: '350px', backgroundColor: config.splash_bg_color || '#3B82F6', backgroundImage: config.splash_bg_image ? `url(${config.splash_bg_image})` : 'none', backgroundSize: 'cover', backgroundPosition: 'center' }}>
                  {config.splash_bg_image && <div className="absolute inset-0" style={{ backgroundColor: config.splash_bg_color || '#3B82F6', opacity: 0.7 }} />}
                  <div className="h-full flex flex-col items-center justify-center p-4 relative z-10">
                    {user.vendor_logo_url ? (
                      <img src={user.vendor_logo_url} alt="Logo" style={{ width: `${Math.min(config.splash_logo_size || 120, 150)}px`, height: `${Math.min(config.splash_logo_size || 120, 150)}px`, objectFit: 'contain', borderRadius: config.logo_shape === 'circle' ? '50%' : config.logo_shape === 'rounded' ? '16px' : '8px' }} />
                    ) : (
                      <div className="flex items-center justify-center bg-white/20 rounded-full" style={{ width: `${Math.min(config.splash_logo_size || 120, 150)}px`, height: `${Math.min(config.splash_logo_size || 120, 150)}px` }}><ImageIcon className="w-12 h-12" style={{ color: config.splash_text_color || '#FFFFFF' }} /></div>
                    )}
                    {config.splash_show_store_name !== false && <h3 className="mt-4 font-bold text-center" style={{ color: config.splash_text_color || '#FFFFFF', fontSize: '18px' }}>{user.vendor_store_name || 'Your Store'}</h3>}
                    {config.splash_tagline && <p className="mt-2 text-center opacity-90" style={{ color: config.splash_text_color || '#FFFFFF', fontSize: `${config.splash_tagline_size || 16}px` }}>{config.splash_tagline}</p>}
                    <div className="mt-6"><div className="w-8 h-8 border-3 border-t-transparent rounded-full animate-spin" style={{ borderColor: `${config.splash_text_color || '#FFFFFF'}40`, borderTopColor: config.splash_text_color || '#FFFFFF' }} /></div>
                  </div>
                </div>
              </div>
            </CardContent>
          )}
        </Card>

        <FooterNavTab config={config} setConfig={setConfig} user={user} />

        {/* Search bar */}
        <Card>
          <CardHeader><CardTitle>Search Bar</CardTitle><CardDescription>Control search bar style</CardDescription></CardHeader>
          {config.show_search_bar !== false && (
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Search Bar Design</Label>
                <Select value={config.search_style || 'rounded'} onValueChange={(value) => sc({ search_style: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rounded">Rounded (Foodpanda Style)</SelectItem>
                    <SelectItem value="square">Square</SelectItem>
                    <SelectItem value="minimal">Minimal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          )}
        </Card>

        {/* Welcome message — ONE control for both looks. The message and the
            enable toggle are mirrored to both field sets (welcome_message* and
            welcome_strip*), so the vendor sets the welcome once: it shows as a
            coloured banner on most layouts, and as the in-header strip (with the
            optional image) on the Classic design. Text colour is NOT mirrored —
            the banner uses the chosen colour on its coloured background while the
            strip keeps its auto, always-readable colour. */}
        <Card>
          <CardHeader><CardTitle>Welcome Message</CardTitle><CardDescription>Shown as a banner on most layouts, and inside the header on the Classic design. Set it once here.</CardDescription></CardHeader>
          {config.show_welcome_message !== false && (
            <CardContent className="space-y-4">
              <div className="space-y-2"><Label>Welcome Message Text</Label><Input value={config.welcome_message || ''} onChange={(e) => sc({ welcome_message: e.target.value, welcome_strip_text: e.target.value })} placeholder="e.g., Welcome back! Enjoy great deals" /></div>

              <div className="space-y-2">
                <Label>Header image <span className="text-xs text-muted-foreground">(optional PNG — shows on the Classic design header)</span></Label>
                {config.welcome_strip_image ? (
                  <div className="relative inline-block">
                    <img src={config.welcome_strip_image} alt="Welcome" className="h-16 w-auto max-w-[200px] object-contain rounded-lg border-2 border-gray-200 bg-gray-50 p-1" />
                    <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-8 h-8 p-0" onClick={() => sc({ welcome_strip_image: '' })}><X className="w-4 h-4" /></Button>
                  </div>
                ) : (
                  <div>
                    <Input type="file" accept="image/png,image/*" onChange={handleWelcomeImageUpload} disabled={uploadingWelcomeImg} className="hidden" id="welcome-image-upload" />
                    <Button size="sm" variant="outline" onClick={() => document.getElementById('welcome-image-upload').click()} disabled={uploadingWelcomeImg}><Upload className="w-4 h-4 mr-2" />{uploadingWelcomeImg ? 'Uploading...' : 'Upload image'}</Button>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label>Font Family <span className="text-xs text-muted-foreground">(banner)</span></Label>
                <Select value={config.welcome_message_font || 'Inter'} onValueChange={(value) => sc({ welcome_message_font: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{GOOGLE_FONTS.map(font => <SelectItem key={font} value={font}>{font}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Text Size: {config.welcome_message_size || 20}px <span className="text-xs text-muted-foreground">(banner)</span></Label><Input type="range" min="16" max="32" value={config.welcome_message_size || 20} onChange={(e) => sc({ welcome_message_size: parseInt(e.target.value) })} /></div>
                <div className="space-y-2"><Label>Font Weight: {config.welcome_message_weight || 600} <span className="text-xs text-muted-foreground">(banner)</span></Label><Input type="range" min="400" max="800" step="100" value={config.welcome_message_weight || 600} onChange={(e) => sc({ welcome_message_weight: parseInt(e.target.value) })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Background Color <span className="text-xs text-muted-foreground">(banner)</span></Label><Input type="color" value={config.welcome_bg_color || config.primary_color || '#3B82F6'} onChange={(e) => sc({ welcome_bg_color: e.target.value })} /></div>
                <div className="space-y-2"><Label>Text Color <span className="text-xs text-muted-foreground">(banner)</span></Label><Input type="color" value={config.welcome_text_color || '#FFFFFF'} onChange={(e) => sc({ welcome_text_color: e.target.value })} /></div>
              </div>
            </CardContent>
          )}
        </Card>

        {/* Button & icon styling */}
        <Card>
          <CardHeader><CardTitle>Button & Icon Styling</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label>Button Style</Label><Select value={config.button_style} onValueChange={(value) => sc({ button_style: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="filled">Filled</SelectItem><SelectItem value="outline">Outline</SelectItem><SelectItem value="ghost">Ghost</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Button Shape</Label><Select value={config.button_shape} onValueChange={(value) => sc({ button_shape: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="rounded">Rounded</SelectItem><SelectItem value="square">Square</SelectItem><SelectItem value="pill">Pill</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Icon Style</Label><Select value={config.icon_style} onValueChange={(value) => sc({ icon_style: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="outline">Outline</SelectItem><SelectItem value="solid">Solid</SelectItem><SelectItem value="rounded">Rounded</SelectItem></SelectContent></Select></div>
          </CardContent>
        </Card>
      </Disclosure>
      </>
      )}
    </div>
  );
}