import React from 'react';
import { GripVertical, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import PackageFeatureEditor from '@/components/admin/PackageFeatureEditor';
import PackagePreviewCard from '@/components/admin/PackagePreviewCard';

// One editable package: every field the PlatformSettings.packages row stores,
// plus a live preview built from the same normalizer the pricing pages use.
export default function PackageEditorCard({ plan, onChange, onRemove, dragHandleProps, canRemove }) {
  const set = (patch) => onChange(patch);
  const setPrice = (field, value) =>
    set({ [field]: value === '' ? null : Number(value) });

  return (
    <Card className="border-gray-200 shadow-sm">
      <CardContent className="p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              {...dragHandleProps}
              className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600"
              title="Drag to reorder"
            >
              <GripVertical className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 truncate">{plan.name || 'Untitled package'}</p>
              <p className="text-xs text-gray-500 truncate">key: {plan.key || '—'}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onRemove} disabled={!canRemove} title="Remove package">
            <Trash2 className="w-4 h-4 text-red-500" />
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Package name</Label>
                <Input value={plan.name || ''} onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Key</Label>
                <Input value={plan.key || ''} onChange={(e) => set({ key: e.target.value })} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                value={plan.description || ''}
                onChange={(e) => set({ description: e.target.value })}
                placeholder="Everything for a single restaurant"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Monthly price</Label>
                <Input
                  type="number"
                  min="0"
                  value={plan.price_monthly ?? ''}
                  onChange={(e) => setPrice('price_monthly', e.target.value)}
                  placeholder="—"
                  disabled={plan.is_custom === true}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Yearly price</Label>
                <Input
                  type="number"
                  min="0"
                  value={plan.price_yearly ?? ''}
                  onChange={(e) => setPrice('price_yearly', e.target.value)}
                  placeholder="—"
                  disabled={plan.is_custom === true}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Input
                  value={plan.currency || 'PKR'}
                  onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
                  placeholder="PKR"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Badge</Label>
              <Input
                value={plan.badge || ''}
                onChange={(e) => set({ badge: e.target.value })}
                placeholder="BEST VALUE"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <Switch
                  checked={plan.yearly_only === true}
                  onCheckedChange={(checked) => set({ yearly_only: checked })}
                />
                Yearly billing only
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <Switch
                  checked={plan.is_custom === true}
                  onCheckedChange={(checked) => set({ is_custom: checked })}
                />
                Custom — "Contact us"
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <Switch
                  checked={plan.is_highlighted === true}
                  onCheckedChange={(checked) => set({ is_highlighted: checked })}
                />
                Highlighted
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <Switch
                  checked={plan.is_active !== false}
                  onCheckedChange={(checked) => set({ is_active: checked })}
                />
                Active (shown for sale)
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <Switch
                  checked={plan.is_hidden === true}
                  onCheckedChange={(checked) => set({ is_hidden: checked })}
                />
                Hidden from pricing pages
              </label>
            </div>

            <PackageFeatureEditor
              features={plan.features || []}
              onFeaturesChange={(features) => set({ features })}
              includedModules={plan.included_modules || []}
              onModulesChange={(included_modules) => set({ included_modules })}
            />
          </div>

          <div className="lg:sticky lg:top-4 self-start">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Live preview</p>
            <PackagePreviewCard plan={plan} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}