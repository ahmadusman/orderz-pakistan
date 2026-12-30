import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sparkles, Eye, Check, Loader2, Layers } from 'lucide-react';
import { confirmDialog, toast } from '@/lib/dialogs';
import { isSeasonalWindowActive } from '@/lib/seasonalWindow';
import { resolveLayoutVariant } from '@/lib/layoutResolver';
import { CLASSIC_DESIGNS } from '@/lib/classicDesigns';
import ClassicDesignThumb from '../ClassicDesignThumb';
import Disclosure from '../Disclosure';
import useVendorTemplates from '@/hooks/useVendorTemplates';
import MyTemplatesPanel from '../myTemplates/MyTemplatesPanel';

// Gallery reads PUBLISHED, in-season, in-market templates from the managed
// DesignTemplate entity. Hardcoded definitions are gone — the gallery renders
// identically from the database once an admin has run the one-time migration.
const TEMPLATE_CATEGORIES = [
  { id: 'palettes', name: '🎨 Colour Palettes', description: 'Bold, versatile colour combinations' },
  { id: 'business', name: '🏢 Business Types', description: 'Fine Dining, Fast Food, Café, Bakery & Food Truck' },
  { id: 'regional', name: '🌍 Regional Cuisines', description: 'Indian, Pakistani, Chinese, Asian, Thai, Italian, Greek, Mexican, Middle Eastern, African & South American' },
  { id: 'popular', name: '🎨 Popular Palettes', description: 'Versatile, on-brand colour combinations' },
  { id: 'general', name: '✨ General Themes', description: 'Versatile designs for any restaurant' },
  { id: 'islamic', name: '🌙 Islamic Occasions', description: 'Ramadan, Eid and Islamic celebrations' },
  { id: 'pakistan', name: '🇵🇰 Pakistan', description: 'Pakistani national celebrations' },
  { id: 'canada', name: '🍁 Canada', description: 'Canadian celebrations' },
  { id: 'family', name: '👨‍👩‍👧 Family Days', description: "Mother's & Father's Day" },
  { id: 'seasonal', name: '🎃 Seasonal', description: 'Halloween, Christmas & New Year' },
];

const QUICK_PRESETS = [
  { name: 'Pink Pop', primary: '#D70F64', secondary: '#000', accent: '#FFB800', bg: '#F8F8F8', card: '#FFFFFF', header: '#D70F64', hText: '#FFFFFF' },
  { name: 'Fresh Green', primary: '#06C167', secondary: '#000', accent: '#FFD700', bg: '#F8F9FA', card: '#FFFFFF', header: '#FFFFFF', hText: '#000000' },
  { name: 'Bold Red', primary: '#FF3008', secondary: '#191919', accent: '#FFB800', bg: '#FFFFFF', card: '#FFFFFF', header: '#FFFFFF', hText: '#191919' },
  { name: 'Sunset', primary: '#E23744', secondary: '#1C1C1C', accent: '#FFB800', bg: '#FFFFFF', card: '#FFFFFF', header: '#FFFFFF', hText: '#1C1C1C' },
  { name: 'Mint', primary: '#00CCBC', secondary: '#2E3333', accent: '#00A896', bg: '#FFFFFF', card: '#FFFFFF', header: '#00CCBC', hText: '#FFFFFF' },
  { name: 'Desert Orange', primary: '#FF5A00', secondary: '#333', accent: '#FF8C00', bg: '#FFFFFF', card: '#FFFFFF', header: '#FF5A00', hText: '#FFFFFF' },
  { name: 'Dark Mode', primary: '#BB86FC', secondary: '#03DAC6', accent: '#CF6679', bg: '#121212', card: '#1E1E1E', header: '#1E1E1E', hText: '#FFFFFF' },
  { name: 'Organic', primary: '#2E7D32', secondary: '#8BC34A', accent: '#FF6F00', bg: '#F1F8E9', card: '#FFFFFF', header: '#FFFFFF', hText: '#2E7D32' },
  { name: 'Luxury Gold', primary: '#D4AF37', secondary: '#1A1A1A', accent: '#8B4513', bg: '#FAF9F6', card: '#FFFFFF', header: '#1A1A1A', hText: '#D4AF37' },
  { name: 'Minimal Blue', primary: '#2563EB', secondary: '#1E40AF', accent: '#F59E0B', bg: '#F8FAFC', card: '#FFFFFF', header: '#FFFFFF', hText: '#111827' },
  { name: 'Royal Purple', primary: '#7C3AED', secondary: '#6D28D9', accent: '#EC4899', bg: '#F5F3FF', card: '#FFFFFF', header: '#1B1B4B', hText: '#FFFFFF' },
  { name: 'Citrus Sunset', primary: '#F97316', secondary: '#EA580C', accent: '#FCD34D', bg: '#FFF7ED', card: '#FFFFFF', header: '#FFFFFF', hText: '#111827' },
];

const LAYOUT_VARIANT_LABEL = { classic: 'Classic', drillin: 'Drill-In', showcase: 'Showcase', storefront: 'Storefront' };

export default function TemplatesSection({ config, setConfig, commit, onPreviewTemplate, onApplyTemplate, vendorTimezone = 'UTC', vendorMarket = 'both', vendorId, onApplied, readOnly = false }) {
  const [applying, setApplying] = useState(null);
  const [forking, setForking] = useState(null);
  // The foundational layout choice, made here in the Start step. 'both' writes
  // the shared layout_variant; 'web'/'mobile' write the matching override
  // (resolution: override → shared → surface default, see resolveLayoutVariant).
  const [layoutSurface, setLayoutSurface] = useState('both');
  const scLayout = (patch) => { if (readOnly) return; setConfig((prev) => ({ ...prev, ...patch })); };
  const activeLayoutVariant = layoutSurface === 'web'
    ? resolveLayoutVariant(config, 'web')
    : layoutSurface === 'mobile'
      ? resolveLayoutVariant(config, 'mobile')
      : (config.layout_variant || 'classic');
  // The Classic design sub-picker shows when the phone menu resolves to Classic.
  const mobileIsClassic = resolveLayoutVariant(config, 'mobile') === 'classic';

  // The store's own GROUP templates (one set per group, shared by every store).
  const { templates: myTemplates, schedules: mySchedules, isGrouped, isLoading: loadingMine, call: callMine } = useVendorTemplates(vendorId);

  // Fork a catalog theme into the group's own editable template.
  const forkTemplate = async (t) => {
    if (readOnly) return;
    setForking(t.id);
    try {
      await callMine({ action: 'fork_catalog', template_id: t.id });
      toast.success(`“${t.name}” saved to My Templates`);
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || 'Could not save this template');
    }
    setForking(null);
  };

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['published-design-templates'],
    queryFn: () => base44.entities.DesignTemplate.filter({ published: true }, 'sort_order', 200),
    staleTime: 60 * 1000,
  });

  const visible = useMemo(() => templates.filter((t) => {
    if (t.market && t.market !== 'both' && t.market !== vendorMarket) return false;
    return isSeasonalWindowActive(t.seasonal_window, vendorTimezone || 'UTC');
  }), [templates, vendorTimezone, vendorMarket]);

  // Theme presets (template_type === 'preset') are no longer offered in the
  // Design Studio: only the colour palettes and themed templates render below.
  const themed = useMemo(() => visible.filter((t) => t.template_type !== 'preset'), [visible]);

  const applyTemplate = async (t) => {
    if (readOnly) return;
    const ok = await confirmDialog({
      title: `Apply ${t.name}?`,
      body: 'This copies the template into your draft design — your current draft is replaced. Nothing changes your live menu until you publish. Applying a template never links back to it, so later edits to the template will not affect you.',
      tone: 'warning', confirmLabel: 'Apply template', cancelLabel: 'Keep current design',
    });
    if (!ok) return;
    setApplying(t.id);
    try {
      const res = await base44.functions.invoke('manageDesignTemplate', { action: 'apply', template_id: t.id });
      if (res.data.error) { toast.error(res.data.error); return; }
      onApplyTemplate({ config: res.data.config, name: res.data.template_name });
      toast.success(`Applied “${res.data.template_name}” to your draft`);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not apply template'); }
    setApplying(null);
  };

  const applyPreset = (p) => {
    if (readOnly) return;
    commit((prev) => ({ ...prev, primary_color: p.primary, secondary_color: p.secondary, accent_color: p.accent, background_color: p.bg, card_bg_color: p.card, header_bg: p.header, header_text_color: p.hText }), `Apply ${p.name} preset`);
  };

  return (
    <div className="space-y-6">
      {/* Choose your layout — the foundational structure choice, made first in
          the Start step so Brand/Menu/Header style whatever is chosen here. */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Layers className="w-5 h-5 text-blue-600" />Choose your layout</CardTitle>
          <CardDescription>The overall structure customers navigate. Pick this first — everything else styles what you choose here.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-sm font-medium">Layout for</span>
            {['both', 'web', 'mobile'].map((s) => (
              <button
                key={s}
                type="button"
                disabled={readOnly}
                onClick={() => setLayoutSurface(s)}
                className={`px-3 py-1.5 rounded-md border text-sm font-medium transition ${layoutSurface === s ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 hover:border-gray-300'}`}
              >
                {s === 'both' ? 'Both' : s === 'web' ? 'Web' : 'Mobile'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { v: 'classic', t: 'Classic', d: 'Single-page menu' },
              { v: 'drillin', t: 'Drill-In', d: 'Home → Categories → Items' },
              // Storefront and Showcase are web-only (no mobile renderer), so
              // they appear for Both/Web and write the web override.
              ...(layoutSurface === 'mobile' ? [] : [
                { v: 'storefront', t: 'Storefront', d: 'Full-width web storefront' },
                { v: 'showcase', t: 'Showcase', d: 'Alternative web storefront' },
              ]),
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                disabled={readOnly}
                onClick={() => (['showcase', 'storefront'].includes(o.v) || layoutSurface === 'web')
                  ? scLayout({ web_layout_variant: o.v })
                  : layoutSurface === 'mobile' ? scLayout({ mobile_layout_variant: o.v }) : scLayout({ layout_variant: o.v })}
                className={`p-3 border-2 rounded-lg text-center transition ${activeLayoutVariant === o.v ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <p className="text-sm font-bold">{o.t}</p>
                <p className="text-xs text-gray-500 mt-0.5">{o.d}</p>
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-0.5 text-xs text-muted-foreground">
            <p><strong>Web:</strong> {LAYOUT_VARIANT_LABEL[resolveLayoutVariant(config, 'web')] || 'Classic'}{config.web_layout_variant ? ' — set for Web' : ' — default'}</p>
            <p><strong>Mobile:</strong> {LAYOUT_VARIANT_LABEL[resolveLayoutVariant(config, 'mobile')] || 'Classic'}{config.mobile_layout_variant ? ' — set for Mobile' : ' — default'}</p>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            <strong>Drill-In applies on phones</strong> unless you set it for Web too. <strong>Storefront and Showcase are web-only</strong> and leave your phone menu on its own layout.
          </p>
        </CardContent>
      </Card>

      {/* Classic design — which Classic look, shown when the phone menu is
          Classic. Sits with "Choose your layout" so every layout-type choice is
          in one place (the Start step). */}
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
                    disabled={readOnly}
                    onClick={() => scLayout({ classic_design: d.id })}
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
                      disabled={readOnly}
                      aria-pressed={active}
                      onClick={() => scLayout({ banner_orientation: option.id })}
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
                {' '}Add or reorder banners in the Banners step.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <MyTemplatesPanel
        templates={myTemplates}
        schedules={mySchedules}
        isLoading={loadingMine}
        isGrouped={isGrouped}
        vendorTimezone={vendorTimezone}
        call={callMine}
        onApplied={onApplied}
        readOnly={readOnly}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-600" />Design Templates</CardTitle>
          <CardDescription>Preview a look, then apply it to your draft. Applying is a snapshot — later changes to a template never affect your menu.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>}
          {!isLoading && themed.length === 0 && (
            <div className="text-center py-10 text-muted-foreground">
              <p className="font-medium">No templates available yet.</p>
              <p className="text-sm mt-1">An admin needs to publish templates before they appear here.</p>
            </div>
          )}
          <div className="space-y-8">
            {TEMPLATE_CATEGORIES.map((category) => {
              const categoryTemplates = themed.filter((t) => t.category === category.id);
              if (categoryTemplates.length === 0) return null;
              return (
                <div key={category.id} className="space-y-4">
                  <div className="border-b pb-2">
                    <h3 className="text-lg font-bold text-gray-900">{category.name}</h3>
                    <p className="text-sm text-gray-500">{category.description}</p>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    {categoryTemplates.map((template) => (
                      <div key={template.id} className="border rounded-lg p-4 hover:border-purple-300 transition">
                        <div className="flex items-start justify-between mb-3 gap-2">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-lg">{template.name}</h3>
                            <p className="text-sm text-gray-600">{template.description}</p>
                          </div>
                          {template.seasonal_window?.enabled && <Badge className="bg-amber-500 text-[10px]">SEASONAL</Badge>}
                        </div>
                        <div className="flex gap-2 mb-3">
                          {(template.preview_colors || []).slice(0, 4).map((color, idx) => (
                            <div key={idx} className="w-12 h-12 rounded-lg border-2 border-gray-200" style={{ backgroundColor: color }} />
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="secondary" className="text-xs">{template.config?.font_family || 'Inter'}</Badge>
                          <Badge variant="secondary" className="text-xs">{template.config?.menu_layout === 'list' ? 'List Layout' : 'Grid Layout'}</Badge>
                          <Badge variant="secondary" className="text-xs">{template.config?.button_shape || 'rounded'} buttons</Badge>
                        </div>
                        <div className="mt-4 border rounded-lg overflow-hidden">
                          <div className="p-3 text-center text-xs font-semibold" style={{ backgroundColor: template.config?.header_bg, color: template.config?.header_text_color, fontFamily: template.config?.font_family }}>{template.config?.featured_title || 'Featured'}</div>
                          <div className="p-2" style={{ backgroundColor: template.config?.background_color }}>
                            <div className="p-2 text-center text-xs" style={{ backgroundColor: template.config?.card_bg_color, borderRadius: `${template.config?.card_border_radius || 12}px`, boxShadow: template.config?.card_shadow ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}>
                              <div className="h-8 mb-1" style={{ backgroundColor: '#E5E7EB', borderRadius: template.config?.image_shape === 'circle' ? '50%' : template.config?.image_shape === 'square' ? '0' : '4px' }} />
                              <div className="text-xs font-medium px-2 py-1 mt-1 inline-block" style={{ backgroundColor: template.config?.button_style === 'filled' ? template.config?.primary_color : 'transparent', color: template.config?.button_style === 'filled' ? '#fff' : template.config?.primary_color, border: template.config?.button_style === 'outline' ? `1px solid ${template.config?.primary_color}` : 'none', borderRadius: template.config?.button_shape === 'pill' ? '999px' : template.config?.button_shape === 'square' ? '0' : '4px' }}>Order</div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex gap-2">
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => onPreviewTemplate({ ...template, config: template.published_config || template.config })}>
                            <Eye className="w-4 h-4 mr-1" />Preview
                          </Button>
                          {!readOnly && (
                            <Button size="sm" className="flex-1" onClick={() => applyTemplate(template)} disabled={applying === template.id}>
                              {applying === template.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Check className="w-4 h-4 mr-1" />}Apply
                            </Button>
                          )}
                        </div>
                        {!readOnly && (
                          <Button size="sm" variant="secondary" className="w-full mt-2" onClick={() => forkTemplate(template)} disabled={forking === template.id}>
                            {forking === template.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Layers className="w-4 h-4 mr-1" />}Save to My Templates
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {!readOnly && (
        <Disclosure id="quick-presets" section="templates" label="Quick Colour Presets">
          <Card>
            <CardHeader><CardTitle>🎨 Quick Colour Presets</CardTitle><CardDescription>One-click full colour themes — undoable like any change</CardDescription></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                {QUICK_PRESETS.map((p) => (
                  <button key={p.name} onClick={() => applyPreset(p)} className="p-3 border rounded-lg hover:border-blue-400 hover:shadow transition text-left">
                    <div className="flex gap-1.5 mb-1.5">
                      {[p.primary, p.secondary, p.accent, p.bg].map((c, i) => (
                        <div key={i} className="w-6 h-6 rounded border border-gray-200" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <p className="font-semibold text-sm">{p.name}</p>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </Disclosure>
      )}
    </div>
  );
}