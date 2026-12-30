import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Layers, Plus, Edit2, Upload, X, ChevronUp, ChevronDown, Wand2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast, confirmDialog } from '@/lib/dialogs';
import { BANNER_SIZES } from '@/lib/bannerSize';
import { usesLayoutVariant, resolveLayoutVariant } from '@/lib/layoutResolver';
import { CLASSIC_DESIGNS } from '@/lib/classicDesigns';
import ClassicDesignThumb from '../ClassicDesignThumb';
import { ItemsDisplayCard, SpacingCard } from '../AdvancedDesignTabs';
import PromoBannerEditor from '../PromoBannerEditor';
import Disclosure from '../Disclosure';
import { SurfaceControl, SurfaceNote, SurfaceTag } from '../SurfaceControl';
import { WebMenuCard } from './WebSurfaceCards';
import WelcomeStripSection from './WelcomeStripSection';
import DrillInScopeNotice from '../DrillInScopeNotice';

export default function MenuSection({ config, setConfig, categories, menuItems, banners, setBanners, uploading, setUploading, navigate, onWebEdit }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const [editingPromoBanner, setEditingPromoBanner] = useState(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [menuSurface, setMenuSurface] = useState('web');
  // Surface-aware: the variant may come from a per-surface override rather
  // than the shared key (usesLayoutVariant covers both).
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // The Classic design picker (and its Classic-only banner layout + welcome
  // strip) only apply when the phone menu resolves to Classic, so the card is
  // shown then and hidden otherwise. Moved here from the Layout step so "how the
  // menu looks" lives in one place.
  const mobileIsClassic = resolveLayoutVariant(config, 'mobile') === 'classic';
  // Opting out must clear every surface, or a surviving override keeps the
  // variant alive on one surface after the vendor switched away.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setBanners([...banners, { id: `banner-${Date.now()}`, image_url: file_url, banner_type: 'horizontal', corner_style: 'rounded', banner_size: 'medium', linked_product_id: '', is_active: true, order: banners.length }]);
    } catch { toast.error('Failed to upload banner'); }
    setUploadingBanner(false);
  };

  const createPromoBanner = () => {
    const newBanner = { id: `banner-${Date.now()}`, banner_type: 'promo', promo_config: { layout: 'image-left', bg_color: '#EC4899', bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)', title: 'Season Discount', title_color: '#FFFFFF', title_size: 16, highlight_text: '50% OFF', highlight_color: '#FFEB3B', highlight_size: 32, subtitle: 'Use Code', subtitle_color: '#FFFFFF', code_text: '"SEASON01"', code_color: '#FFFFFF', border_radius: 20, image_url: '' }, corner_style: 'rounded', linked_product_id: '', is_active: true, order: banners.length };
    setBanners([...banners, newBanner]);
    setEditingPromoBanner(newBanner);
  };

  const updateBanner = (id, field, value) => setBanners(banners.map(b => b.id === id ? { ...b, [field]: value } : b));
  const deleteBanner = async (id) => { if (await confirmDialog({ title: 'Delete?', body: 'Delete this banner?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) setBanners(banners.filter(b => b.id !== id)); };
  const moveBanner = (id, direction) => {
    const index = banners.findIndex(b => b.id === id); if (index === -1) return;
    const nb = [...banners];
    if (direction === 'up' && index > 0) [nb[index], nb[index - 1]] = [nb[index - 1], nb[index]];
    else if (direction === 'down' && index < nb.length - 1) [nb[index], nb[index + 1]] = [nb[index + 1], nb[index]];
    nb.forEach((b, i) => b.order = i);
    setBanners(nb);
  };

  return (
    <div className="space-y-6">
      {isDrillin && <DrillInScopeNotice onSwitchToClassic={switchToClassic} />}
      {isFoodgo && (
        <Card>
          <CardHeader><CardTitle>Products Per Line</CardTitle><CardDescription>Product cards per row on the Foodgo grid</CardDescription></CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map(n => (
                <button key={n} onClick={() => sc({ menu_columns: n })} className={`p-3 border-2 rounded-lg text-center transition ${(config.menu_columns || 2) === n ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}><p className="font-bold text-sm">{n} {n === 1 ? 'card' : 'cards'}</p></button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      {!isFoodgo && (
        <>
      {/* Basic: layout, columns, category style, banner carousel */}
      <Card>
        <CardHeader><CardTitle>Menu Layout</CardTitle><CardDescription>How your food is displayed</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Menu Layout Style</Label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { val: 'grid', label: '▦ Grid', desc: 'Cards' },
                { val: 'list', label: '☰ List', desc: 'Full-width rows' },
                { val: 'compact', label: '≡ Compact', desc: 'Tight rows' },
              ].map(opt => (
                <button key={opt.val} onClick={() => sc({ menu_layout: opt.val })} className={`p-3 border-2 rounded-lg text-center transition ${config.menu_layout === opt.val ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <p className="font-bold text-sm">{opt.label}</p><p className="text-xs text-gray-500">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Products Per Line<SurfaceTag surface="mobile" /></Label>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map(n => (
                <button key={n} onClick={() => sc({ menu_columns: n })} className={`p-3 border-2 rounded-lg text-center transition ${(config.menu_columns || 2) === n ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                  <p className="font-bold text-sm">{n} {n === 1 ? 'card' : 'cards'}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Category Style</Label>
            <Select value={config.category_style || 'circular'} onValueChange={(v) => sc({ category_style: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="circular">Circular</SelectItem>
                <SelectItem value="square">Square Cards</SelectItem>
                <SelectItem value="rounded">Rounded Cards</SelectItem>
                <SelectItem value="tabs">Tab Bar</SelectItem>
                <SelectItem value="pills">Text Pills</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div><Label>Show Banner Carousel</Label><p className="text-sm text-gray-500">Display rotating banners at the top of your menu</p></div>
            <Switch checked={config.show_banner_carousel} onCheckedChange={(checked) => sc({ show_banner_carousel: checked })} />
          </div>
        </CardContent>
      </Card>

      {/* Classic design — which version of the Classic phone menu, plus its
          Classic-only banner layout and welcome strip. Moved here from Layout. */}
      {mobileIsClassic && (
        <Card>
          <CardHeader>
            <CardTitle>Classic design</CardTitle>
            <CardDescription>Which version of the Classic phone menu to show. The web menu is unaffected.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {CLASSIC_DESIGNS.map((d) => {
                const selected = (config.classic_design || 'original') === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => sc({ classic_design: d.id })}
                    className={`p-2 border-2 rounded-lg text-left transition ${selected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <ClassicDesignThumb design={d.id} color={config.primary_color} />
                    <p className="mt-1.5 text-xs font-semibold">{d.label}</p>
                    <p className="text-[11px] text-gray-500 leading-snug">{d.description}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              <strong>Original</strong> keeps your current classic menu. Designs apply to the mobile/customer app only.
            </p>

            {/* Banner layout — how Classic Design 1's band lays banners out. */}
            <div className="mt-4 space-y-2 border-t pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">Banner layout</p>
                <span className="text-[11px] text-muted-foreground">Phone menu</span>
              </div>
              <div role="group" aria-label="Banner layout" className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                {[
                  { id: 'horizontal', label: 'Horizontal', w: 20, h: 9 },
                  { id: 'vertical', label: 'Vertical', w: 10, h: 15 },
                ].map((option) => {
                  const active = (config.banner_orientation || 'horizontal') === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => sc({ banner_orientation: option.id })}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`block rounded-[2px] ${active ? 'bg-blue-600' : 'bg-gray-300'}`}
                        style={{ width: option.w, height: option.h }}
                      />
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {(config.banner_orientation || 'horizontal') === 'vertical'
                  ? 'Banners scroll sideways as portrait cards, about two at a time, and never advance on their own.'
                  : 'Banners are full-width wide slides that advance on their own, with dots underneath.'}
                {' '}Add or reorder banners under Advanced options below.
              </p>
            </div>

            {/* Vendor welcome strip — Classic Design 1 only. */}
            <div className="mt-4 border-t pt-4">
              <WelcomeStripSection config={config} sc={sc} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Surface-specific (web) menu settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div><CardTitle>Web & Mobile Menu</CardTitle><CardDescription>Surface-specific menu settings</CardDescription></div>
            <SurfaceControl value={menuSurface} onChange={setMenuSurface} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <SurfaceNote>Settings above apply to both web and mobile</SurfaceNote>
          {menuSurface === 'web'
            ? (
              <div className="space-y-6">
                <WebMenuCard config={config} setConfig={setConfig} onWebEdit={onWebEdit} />
              </div>
            )
            : <p className="text-sm text-muted-foreground">Mobile menu options (cards per row above, footer nav in the App section) control the phone view.</p>}
        </CardContent>
      </Card>

      <Disclosure id="advanced" section="menu" label="Advanced options">
        <ItemsDisplayCard config={config} setConfig={setConfig} />

        {/* Cards */}
        <Card>
          <CardHeader><CardTitle>Cards</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label>Card Background Color</Label><Input type="color" value={config.card_bg_color} onChange={(e) => sc({ card_bg_color: e.target.value })} /></div>
            <div className="space-y-2"><Label>Card Border Radius: {config.card_border_radius}px</Label><Input type="range" min="0" max="24" value={config.card_border_radius} onChange={(e) => sc({ card_border_radius: parseInt(e.target.value) })} /></div>
            <div className="flex items-center justify-between"><Label>Enable Card Shadow</Label><Switch checked={config.card_shadow} onCheckedChange={(checked) => sc({ card_shadow: checked })} /></div>
          </CardContent>
        </Card>

        <SpacingCard config={config} setConfig={setConfig} />

        {/* Categories management */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Layers className="w-5 h-5 text-green-600" />Categories</CardTitle><CardDescription>Manage how your categories appear</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div><Label>Show Category Bar</Label><p className="text-sm text-gray-500">Display categories at the top of menu</p></div>
              <Switch checked={config.show_categories !== false} onCheckedChange={(checked) => sc({ show_categories: checked })} />
            </div>
            {config.show_categories !== false && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label>Card Size</Label><Select value={config.category_card_size || 'medium'} onValueChange={(v) => sc({ category_card_size: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="small">Small</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="large">Large</SelectItem></SelectContent></Select></div>
                </div>
              </>
            )}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-4">
                <Label className="text-base font-semibold">Your Categories ({categories.length})</Label>
                <Button size="sm" onClick={() => navigate('MenuManagement')} variant="outline"><Plus className="w-4 h-4 mr-2" />Manage Categories</Button>
              </div>
              {categories.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed rounded-lg">
                  <Layers className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                  <p className="text-gray-600 mb-4">No categories yet</p>
                  <Button variant="outline" onClick={() => navigate('MenuManagement')}>Create Your First Category</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {categories.map((category) => (
                    <div key={category.id} className="border rounded-lg p-4 flex items-center gap-4">
                      <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden">
                        {category.image_url ? <img src={category.image_url} alt={category.name} className="w-full h-full object-cover" /> : <Layers className="w-6 h-6 text-gray-400" />}
                      </div>
                      <div className="flex-1"><h4 className="font-semibold">{category.name}</h4><p className="text-sm text-gray-600">{category.description || 'No description'}</p></div>
                      <Button size="sm" variant="outline" onClick={() => navigate('MenuManagement')}><Edit2 className="w-4 h-4 mr-2" />Edit</Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Banners management */}
        <Card>
          <CardHeader><CardTitle>Banner Carousel</CardTitle><CardDescription>Upload and manage promotional banners</CardDescription></CardHeader>
          <CardContent className="space-y-6">
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-4">
                <Label className="text-base font-semibold">Your Banners ({banners.length})</Label>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={createPromoBanner} className="border-purple-300 text-purple-700 hover:bg-purple-50"><Wand2 className="w-4 h-4 mr-2" />Create Promo Banner</Button>
                  <Input type="file" accept="image/*" onChange={handleBannerUpload} disabled={uploadingBanner} className="hidden" id="banner-upload" />
                  <Button size="sm" onClick={() => document.getElementById('banner-upload').click()} disabled={uploadingBanner}><Upload className="w-4 h-4 mr-2" />{uploadingBanner ? 'Uploading...' : 'Upload Image'}</Button>
                </div>
              </div>
              {banners.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed rounded-lg">
                  <p className="text-gray-600 mb-4">No banners yet</p>
                  <Button variant="outline" onClick={() => document.getElementById('banner-upload').click()}>Upload Your First Banner</Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {banners.map((banner, index) => (
                    <div key={banner.id} className={`border rounded-lg p-4 space-y-3 ${banner.banner_type === 'promo' ? 'border-purple-300 bg-purple-50' : ''}`}>
                      {banner.banner_type === 'promo' ? (
                        <div>
                          <div className="mb-3 overflow-hidden" style={{ background: banner.promo_config?.bg_gradient || '#EC4899', borderRadius: `${banner.promo_config?.border_radius || 20}px`, padding: '12px' }}>
                            <div className={`flex items-center gap-3 ${banner.promo_config?.layout === 'image-right' ? 'flex-row-reverse' : ''} ${banner.promo_config?.layout === 'center' ? 'flex-col text-center' : ''}`}>
                              {banner.promo_config?.image_url && banner.promo_config?.layout !== 'center' && <img src={banner.promo_config.image_url} alt="Promo" className="w-16 h-16 object-cover rounded-lg flex-shrink-0" />}
                              <div className={`flex-1 flex flex-col ${banner.promo_config?.text_align === 'center' ? 'text-center items-center' : banner.promo_config?.text_align === 'right' ? 'text-right items-end' : 'text-left items-start'}`}>
                                {banner.promo_config?.title && <p style={{ color: banner.promo_config.title_color, fontSize: `${banner.promo_config.title_size}px` }}>{banner.promo_config.title}</p>}
                                {banner.promo_config?.highlight_text && <p style={{ color: banner.promo_config.highlight_color, fontSize: `${banner.promo_config.highlight_size}px`, fontWeight: 700 }}>{banner.promo_config.highlight_text}</p>}
                                {banner.promo_config?.subtitle && <p style={{ color: banner.promo_config.subtitle_color, fontSize: `${banner.promo_config.subtitle_size || 14}px` }}>{banner.promo_config.subtitle}</p>}
                                {banner.promo_config?.code_text && <p style={{ color: banner.promo_config.code_color, fontSize: `${banner.promo_config.code_size || 16}px`, fontWeight: 700 }}>{banner.promo_config.code_text}</p>}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2"><Switch checked={banner.is_active} onCheckedChange={(checked) => updateBanner(banner.id, 'is_active', checked)} /><Label className="text-sm">Active</Label></div>
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={() => setEditingPromoBanner(banner)} className="border-purple-300 text-purple-700"><Edit2 className="w-4 h-4 mr-2" />Edit Promo</Button>
                              <Button size="sm" variant="outline" onClick={() => moveBanner(banner.id, 'up')} disabled={index === 0}><ChevronUp className="w-4 h-4" /></Button>
                              <Button size="sm" variant="outline" onClick={() => moveBanner(banner.id, 'down')} disabled={index === banners.length - 1}><ChevronDown className="w-4 h-4" /></Button>
                              <Button size="sm" variant="destructive" onClick={() => deleteBanner(banner.id)}><X className="w-4 h-4" /></Button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-4">
                          <img src={banner.image_url} alt="Banner" className={`w-32 ${(banner.banner_size || 'medium') === 'square' ? 'h-32' : 'h-20'} object-cover rounded`} />
                          <div className="flex-1 space-y-3">
                            <div className="grid grid-cols-3 gap-3">
                              <div className="space-y-2"><Label>Size</Label><Select value={banner.banner_size || 'medium'} onValueChange={(value) => updateBanner(banner.id, 'banner_size', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{BANNER_SIZES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
                              <div className="space-y-2"><Label>Corner Style</Label><Select value={banner.corner_style} onValueChange={(value) => updateBanner(banner.id, 'corner_style', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="rounded">Rounded</SelectItem><SelectItem value="square">Square</SelectItem></SelectContent></Select></div>
                              <div className="space-y-2"><Label>Link to Product</Label><Select value={banner.linked_product_id || ""} onValueChange={(value) => updateBanner(banner.id, 'linked_product_id', value)}><SelectTrigger><SelectValue placeholder="No product linked" /></SelectTrigger><SelectContent><SelectItem value={null}>No product</SelectItem>{menuItems.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div>
                            </div>
                            <div className="flex items-center gap-2"><Switch checked={banner.is_active} onCheckedChange={(checked) => updateBanner(banner.id, 'is_active', checked)} /><Label>Active</Label></div>
                          </div>
                          <div className="flex flex-col gap-2">
                            <Button size="sm" variant="outline" onClick={() => moveBanner(banner.id, 'up')} disabled={index === 0}><ChevronUp className="w-4 h-4" /></Button>
                            <Button size="sm" variant="outline" onClick={() => moveBanner(banner.id, 'down')} disabled={index === banners.length - 1}><ChevronDown className="w-4 h-4" /></Button>
                            <Button size="sm" variant="destructive" onClick={() => deleteBanner(banner.id)}><X className="w-4 h-4" /></Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </Disclosure>
      </>
      )}

      {editingPromoBanner && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="max-w-3xl w-full max-h-[95vh] flex flex-col overflow-hidden">
            <CardHeader><CardTitle className="flex items-center gap-2"><Wand2 className="w-5 h-5 text-purple-600" />Edit Promo Banner</CardTitle><CardDescription>Customize your promotional banner</CardDescription></CardHeader>
            <CardContent className="overflow-y-auto flex-1">
              <PromoBannerEditor banner={editingPromoBanner} onUpdate={(b) => { setBanners(banners.map(x => x.id === b.id ? b : x)); setEditingPromoBanner(null); }} onClose={() => setEditingPromoBanner(null)} menuItems={menuItems} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}