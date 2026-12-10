import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Plus, Copy, Pencil, Trash2, Globe, Eye, EyeOff, Sparkles, Loader2, Wand2 } from 'lucide-react';
import TemplateEditorDialog from './templates/TemplateEditorDialog';
import OccasionImageryReportsCard from './OccasionImageryReportsCard';
import { DESIGN_TEMPLATES } from '@/lib/designTemplates';
import { isSeasonalWindowActive } from '@/lib/seasonalWindow';

const CATEGORIES = [
  { id: 'all', name: 'All categories' },
  { id: 'popular', name: 'Popular Palettes' },
  { id: 'regional', name: 'Regional Cuisines' },
  { id: 'seasonal', name: 'Seasonal & Occasions' },
  { id: 'business', name: 'Business Types' },
  { id: 'general', name: 'General Themes' },
  { id: 'palettes', name: 'Colour Palettes' },
  { id: 'islamic', name: 'Islamic Occasions' },
  { id: 'pakistan', name: 'Pakistan' },
  { id: 'canada', name: 'Canada' },
  { id: 'family', name: 'Family Days' },
];

// Seasonal auto-appear windows keyed by legacy template id (MM-DD).
const SEASONAL_WINDOWS = {
  ramadan: { enabled: true, start: '03-01', end: '04-10' },
  'eid-fitr': { enabled: true, start: '04-01', end: '04-15' },
  'eid-adha': { enabled: true, start: '06-15', end: '07-05' },
  'eid-milad': { enabled: true, start: '09-15', end: '09-30' },
  'muharram-ashura': { enabled: true, start: '06-15', end: '07-10' },
  'shab-e-miraj': { enabled: true, start: '02-01', end: '02-10' },
  'shab-e-barat': { enabled: true, start: '03-15', end: '03-25' },
  'lailatul-qadr': { enabled: true, start: '03-25', end: '04-10' },
  'new-year': { enabled: true, start: '12-20', end: '01-10' },
  'valentines-day': { enabled: true, start: '02-01', end: '02-16' },
  'canada-day': { enabled: true, start: '06-20', end: '07-05' },
  'pakistan-day': { enabled: true, start: '03-15', end: '03-25' },
  'defence-day': { enabled: true, start: '09-01', end: '09-10' },
  'independence-day': { enabled: true, start: '08-01', end: '08-20' },
  halloween: { enabled: true, start: '10-10', end: '10-31' },
  christmas: { enabled: true, start: '12-01', end: '12-31' },
  'fathers-day': { enabled: true, start: '06-01', end: '06-21' },
  'mothers-day': { enabled: true, start: '05-01', end: '05-12' },
};

function marketFor(t) {
  if (t.category === 'canada') return 'canada';
  if (t.category === 'pakistan' || t.category === 'islamic') return 'pakistan';
  return 'both';
}

function buildSeedRecords() {
  return DESIGN_TEMPLATES.map((t, i) => ({
    legacy_id: t.id,
    name: t.name,
    description: t.description,
    category: t.category,
    market: marketFor(t),
    preview_colors: t.preview_colors,
    config: t.config,
    sort_order: i,
    seasonal_window: SEASONAL_WINDOWS[t.id] || { enabled: false },
  }));
}

export default function AdminTemplateManager() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null); // null | 'new' | template
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterState, setFilterState] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [seeding, setSeeding] = useState(false);
  const [seedingPresets, setSeedingPresets] = useState(false);

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['admin-design-templates'],
    queryFn: () => base44.entities.DesignTemplate.filter({}, 'sort_order', 200),
  });

  const filtered = templates.filter((t) => {
    if (filterCategory !== 'all' && t.category !== filterCategory) return false;
    if (filterState === 'published' && !t.published) return false;
    if (filterState === 'draft' && t.published) return false;
    if (filterType !== 'all' && (t.template_type || 'theme') !== filterType) return false;
    return true;
  });

  const seed = async () => {
    const ok = await confirmDialog({
      title: 'Migrate hardcoded templates?',
      body: `This imports ${DESIGN_TEMPLATES.length} templates into the managed system with corrected, trademark-safe names. Run once — skipped if templates already exist.`,
      tone: 'default', confirmLabel: 'Migrate', cancelLabel: 'Cancel',
    });
    if (!ok) return;
    setSeeding(true);
    try {
      const res = await base44.functions.invoke('manageDesignTemplate', { action: 'seed', templates: buildSeedRecords() });
      if (res.data.invalid?.length) toast.error(`${res.data.invalid.length} template(s) rejected as invalid — run the design-template validation test for details.`);
      else if (res.data.seeded) toast.success(`Migrated ${res.data.seeded} template(s)${res.data.skipped?.length ? ` · ${res.data.skipped.length} already existed` : ''}.`);
      else toast.info(`All ${res.data.skipped?.length || 0} templates already exist — nothing to migrate.`);
      qc.invalidateQueries({ queryKey: ['admin-design-templates'] });
    } catch (e) { toast.error(e?.response?.data?.error || 'Migration failed'); }
    setSeeding(false);
  };

  const seedPresets = async () => {
    const ok = await confirmDialog({
      title: 'Seed theme presets?',
      body: 'Creates the bundled theme presets (Classic, Bold, Minimal, Photo First, Desi, Dark, Quick Serve, Single Column, Text Menu, Split View) as published preset templates. Idempotent — presets that already exist are skipped.',
      tone: 'default', confirmLabel: 'Seed presets', cancelLabel: 'Cancel',
    });
    if (!ok) return;
    setSeedingPresets(true);
    try {
      const res = await base44.functions.invoke('manageDesignTemplate', { action: 'seed_presets' });
      if (res.data.invalid?.length) toast.error(`${res.data.invalid.length} preset(s) rejected as invalid: ${res.data.invalid.map((i) => i.id).join(', ')}`);
      else if (res.data.seeded) toast.success(`Seeded ${res.data.seeded} preset(s)${res.data.skipped?.length ? ` · ${res.data.skipped.length} already existed` : ''}.`);
      else toast.info(`All ${res.data.skipped?.length || 0} presets already exist — nothing to seed.`);
      qc.invalidateQueries({ queryKey: ['admin-design-templates'] });
    } catch (e) { toast.error(e?.response?.data?.error || 'Seeding presets failed'); }
    setSeedingPresets(false);
  };

  const togglePublish = async (t) => {
    try {
      if (t.published) {
        await base44.functions.invoke('manageDesignTemplate', { action: 'unpublish', id: t.id });
        toast.success('Unpublished — no longer visible to vendors');
      } else {
        await base44.functions.invoke('manageDesignTemplate', { action: 'publish', id: t.id });
        toast.success('Published — visible to vendors');
      }
      qc.invalidateQueries({ queryKey: ['admin-design-templates'] });
    } catch (e) { toast.error(e?.response?.data?.error || 'Failed'); }
  };

  const duplicate = async (t) => {
    try {
      await base44.functions.invoke('manageDesignTemplate', {
        action: 'save',
        name: `${t.name} (copy)`, description: t.description, category: t.category, market: t.market,
        cuisine_tags: t.cuisine_tags, plan_requirement: t.plan_requirement, sort_order: t.sort_order,
        seasonal_window: t.seasonal_window, preview_colors: t.preview_colors, config: t.config, template_type: t.template_type || 'theme',
      });
      toast.success('Duplicated as a draft');
      qc.invalidateQueries({ queryKey: ['admin-design-templates'] });
    } catch (e) { toast.error('Duplicate failed'); }
  };

  const remove = async (t) => {
    const ok = await confirmDialog({
      title: `Delete “${t.name}”?`,
      body: 'Deleting a template does NOT affect vendors who already applied it — application is a snapshot, so their live design is untouched. This only removes the template from the gallery.',
      tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Keep',
    });
    if (!ok) return;
    try {
      await base44.functions.invoke('manageDesignTemplate', { action: 'delete', id: t.id });
      toast.success('Template deleted');
      qc.invalidateQueries({ queryKey: ['admin-design-templates'] });
    } catch (e) { toast.error('Delete failed'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-600" />Design Templates</h2>
          <p className="text-sm text-muted-foreground">Create, edit and publish design templates vendors can apply. Applying is a snapshot — editing or deleting a template never changes a vendor's live design.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={seed} disabled={seeding}>
            {seeding ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}Migrate hardcoded
          </Button>
          <Button variant="outline" size="sm" onClick={seedPresets} disabled={seedingPresets}>
            {seedingPresets ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Wand2 className="w-4 h-4 mr-1" />}Seed presets
          </Button>
          <Button size="sm" onClick={() => setEditing('new')}><Plus className="w-4 h-4 mr-1" />New template</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filterState} onValueChange={setFilterState}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="draft">Drafts</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="theme">Themes</SelectItem>
            <SelectItem value="overlay">Overlays</SelectItem>
            <SelectItem value="preset">Presets</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>}
      {!isLoading && filtered.length === 0 && (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          <p className="font-medium">No templates yet.</p>
          <p className="text-sm mt-1">Migrate the hardcoded templates to get started, or create one from scratch.</p>
        </CardContent></Card>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((t) => {
          const active = isSeasonalWindowActive(t.seasonal_window, 'UTC');
          return (
            <Card key={t.id} className="overflow-hidden flex flex-col">
              <div className="h-20 flex">
                {(t.preview_colors || []).slice(0, 4).map((c, i) => (
                  <div key={i} className="flex-1" style={{ backgroundColor: c }} />
                ))}
              </div>
              <CardContent className="p-4 flex flex-col gap-2 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{t.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{t.description}</p>
                  </div>
                  {t.published ? <Badge className="bg-emerald-600 text-[10px]">LIVE</Badge> : <Badge variant="secondary" className="text-[10px]">DRAFT</Badge>}
                </div>
                <div className="flex flex-wrap gap-1 text-[10px]">
                  <Badge variant="outline">{t.category}</Badge>
                  <Badge variant="outline"><Globe className="w-3 h-3 mr-0.5" />{t.market}</Badge>
                  {t.template_type === 'overlay' && <Badge variant="outline" className="text-purple-600">Overlay</Badge>}
                  {t.template_type === 'preset' && <Badge variant="outline" className="text-blue-600">Preset</Badge>}
                  {t.seasonal_window?.enabled && <Badge variant="outline" className={active ? 'text-emerald-600' : 'text-muted-foreground'}>{active ? 'In season' : 'Seasonal'}</Badge>}
                  <Badge variant="outline">{t.applied_count || 0} applied</Badge>
                </div>
                <div className="flex gap-1 mt-auto pt-2 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => setEditing(t)}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="outline" onClick={() => duplicate(t)} title="Duplicate"><Copy className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="outline" onClick={() => togglePublish(t)} title={t.published ? 'Unpublish' : 'Publish'}>{t.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</Button>
                  <Button size="sm" variant="outline" className="text-red-600" onClick={() => remove(t)} title="Delete"><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <OccasionImageryReportsCard />

      {editing && (
        <TemplateEditorDialog
          open={true}
          onClose={() => setEditing(null)}
          template={editing === 'new' ? null : editing}
          onSaved={() => qc.invalidateQueries({ queryKey: ['admin-design-templates'] })}
        />
      )}
    </div>
  );
}