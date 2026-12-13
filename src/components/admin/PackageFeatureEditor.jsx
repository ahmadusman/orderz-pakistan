import React from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { NAV_ITEMS_BY_ID } from '@/lib/vendorNav';

// Feature bullets + the module ids a package unlocks. Both write straight into
// the stored package row, so saving persists them to PlatformSettings.packages.
export default function PackageFeatureEditor({
  features = [],
  onFeaturesChange,
  includedModules = [],
  onModulesChange,
}) {
  const moduleOptions = Object.values(NAV_ITEMS_BY_ID)
    .map((item) => ({ id: item.id, label: item.label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const updateFeature = (index, patch) => {
    const next = features.map((f, i) => (i === index ? { ...f, ...patch } : f));
    onFeaturesChange(next);
  };

  const addFeature = () => {
    onFeaturesChange([...features, { text: '', included: true, module_id: '' }]);
  };

  const removeFeature = (index) => {
    onFeaturesChange(features.filter((_, i) => i !== index));
  };

  const toggleModule = (id) => {
    onModulesChange(
      includedModules.includes(id)
        ? includedModules.filter((m) => m !== id)
        : [...includedModules, id]
    );
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Features</Label>
          <Button variant="outline" size="sm" onClick={addFeature}>
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add feature
          </Button>
        </div>
        <div className="space-y-2">
          {features.map((feature, index) => (
            <div key={index} className="flex items-center gap-2">
              <Switch
                checked={feature.included !== false}
                onCheckedChange={(checked) => updateFeature(index, { included: checked })}
              />
              <Input
                value={feature.text || ''}
                onChange={(e) => updateFeature(index, { text: e.target.value })}
                placeholder="Feature shown on the pricing card"
                className="flex-1"
              />
              <Button variant="ghost" size="icon" onClick={() => removeFeature(index)}>
                <Trash2 className="w-4 h-4 text-red-500" />
              </Button>
            </div>
          ))}
          {features.length === 0 && (
            <p className="text-xs text-gray-400">No features yet — add the bullets this package includes.</p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Modules this package unlocks</Label>
        <p className="text-xs text-gray-500">
          Stored on the package as its access definition. Enforcement still lives in the
          gating maps for now, so ticking here records the intent without changing access yet.
        </p>
        <div className="grid grid-cols-2 gap-1 max-h-52 overflow-y-auto rounded-lg border p-2">
          {moduleOptions.map((module) => {
            const checked = includedModules.includes(module.id);
            return (
              <button
                key={module.id}
                type="button"
                onClick={() => toggleModule(module.id)}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition ${
                  checked ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span className={`flex h-4 w-4 items-center justify-center rounded border ${
                  checked ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-gray-300'
                }`}>
                  {checked && <Check className="w-3 h-3" />}
                </span>
                <span className="truncate">{module.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}