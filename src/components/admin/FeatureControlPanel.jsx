import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Receipt, ChefHat, Users, Search, RefreshCw, Globe, User } from 'lucide-react';
import { packageDisplayName } from '@/lib/planOptions';
import { normalizePackage } from '@/lib/packageTier';
import { resolvePlatformSettings } from '@/lib/platformSettings';

const FEATURES = [
  { key: 'pos_system_enabled', label: 'POS System', icon: Receipt, color: '#3B82F6', description: 'Counter sales & order taking' },
  { key: 'kitchen_display_enabled', label: 'Kitchen Display', icon: ChefHat, color: '#F59E0B', description: 'KDS screen for kitchen staff' },
  { key: 'table_management_enabled', label: 'Table Management', icon: Users, color: '#06B6D4', description: 'Dine-in table control' },
];

export default function FeatureControlPanel() {
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  // Load platform settings (keyed by 'main')
  const { data: settings, isLoading: loadingSettings } = useQuery({
    queryKey: ['platform-settings-features'],
    queryFn: async () => {
      const all = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      // Same effective settings the POS gate enforces — the switch here and the
      // till can never disagree when duplicate 'main' records exist.
      return resolvePlatformSettings(all);
    },
  });

  // Load all vendors
  const { data: allVendors = [], isLoading: loadingVendors } = useQuery({
    queryKey: ['feature-control-vendors'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({}, '', 500);
      return users.filter(u => u.vendor_store_name || u.subscription_package);
    },
    staleTime: 2 * 60 * 1000,
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings) => {
      if (settings?.id) {
        return base44.entities.PlatformSettings.update(settings.id, newSettings);
      } else {
        return base44.entities.PlatformSettings.create({ setting_key: 'main', ...newSettings });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform-settings-features'] }),
  });

  const getSystemFlag = (key) => {
    // Default to true if not set
    return settings?.feature_flags?.[key] !== false;
  };

  const getVendorOverride = (vendorId, key) => {
    return settings?.vendor_feature_overrides?.[vendorId]?.[key];
  };

  const toggleSystemFlag = (key) => {
    const current = getSystemFlag(key);
    const newFlags = { ...(settings?.feature_flags || {}), [key]: !current };
    saveSettingsMutation.mutate({
      feature_flags: newFlags,
      vendor_feature_overrides: settings?.vendor_feature_overrides || {},
    });
  };

  // A per-vendor click writes the value the admin just chose. When that value
  // matches the system setting the override is dropped instead, so the vendor
  // follows the global switch again. (The old code only ever ADDED an override
  // — clicking an ON switch silently blocked the vendor, and clearing a stale
  // override could be undone by an older duplicate settings record.)
  const toggleVendorOverride = (vendorId, key, currentSystemValue) => {
    const currentOverride = getVendorOverride(vendorId, key);
    const currentEffective = currentOverride !== undefined ? currentOverride : currentSystemValue;
    const nextValue = !currentEffective;
    const overrides = { ...(settings?.vendor_feature_overrides || {}) };
    const vendorObj = { ...(overrides[vendorId] || {}) };

    if (nextValue === currentSystemValue) delete vendorObj[key];
    else vendorObj[key] = nextValue;

    if (Object.keys(vendorObj).length === 0) delete overrides[vendorId];
    else overrides[vendorId] = vendorObj;

    saveSettingsMutation.mutate({
      feature_flags: settings?.feature_flags || {},
      vendor_feature_overrides: overrides,
    });
  };

  // Vendors the admin has explicitly blocked for a feature while the global
  // switch is ON — the case where the panel reads "on" but the till is refused.
  const blockedVendorsFor = (key) => {
    if (getSystemFlag(key) !== true) return [];
    const overrides = settings?.vendor_feature_overrides || {};
    return allVendors.filter(v => overrides[v.id]?.[key] === false);
  };

  const filteredVendors = allVendors.filter(v =>
    (v.vendor_store_name || v.full_name || '').toLowerCase().includes(search.toLowerCase()) ||
    v.email?.toLowerCase().includes(search.toLowerCase())
  );

  const isLoading = loadingSettings || loadingVendors;

  return (
    <div className="space-y-6">
      {/* System-wide toggles */}
      <Card className="bg-gradient-to-br from-gray-800 to-gray-900 border border-purple-500/30">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-purple-400" />
            System-Wide Feature Flags
          </CardTitle>
          <CardDescription className="text-gray-400">
            Globally enable or disable features for ALL vendors. Per-vendor overrides below still apply.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-3 gap-4">
            {FEATURES.map(({ key, label, icon: Icon, color, description }) => {
              const enabled = getSystemFlag(key);
              return (
                <div key={key} className="bg-gray-700/50 border border-gray-600 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: enabled ? color : '#374151' }}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="font-semibold text-white text-sm">{label}</p>
                      <p className="text-xs text-gray-400">{description}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <Switch
                      checked={enabled}
                      onCheckedChange={() => toggleSystemFlag(key)}
                      disabled={saveSettingsMutation.isPending}
                    />
                    <Badge className={enabled ? 'bg-green-600 text-xs' : 'bg-red-600 text-xs'}>
                      {enabled ? 'ON' : 'OFF'}
                    </Badge>
                    {(() => {
                      const blocked = blockedVendorsFor(key);
                      if (blocked.length === 0) return null;
                      return (
                        <span className="text-[10px] text-yellow-400 text-center leading-tight">
                          off for {blocked.map(v => v.vendor_store_name || v.full_name || v.email).join(', ')}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
          {saveSettingsMutation.isPending && (
            <p className="text-xs text-gray-400 mt-3 flex items-center gap-2"><RefreshCw className="w-3 h-3 animate-spin" /> Saving...</p>
          )}
        </CardContent>
      </Card>

      {/* Per-vendor overrides */}
      <Card className="bg-gradient-to-br from-gray-800 to-gray-900 border border-purple-500/30">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <User className="w-5 h-5 text-blue-400" />
            Per-Vendor Overrides
          </CardTitle>
          <CardDescription className="text-gray-400">
            Override system settings for individual vendors. A toggle here overrides the global setting for that vendor only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search vendors..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-gray-700 border-gray-600 text-white placeholder:text-gray-400"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-10"><RefreshCw className="w-6 h-6 animate-spin text-gray-400" /></div>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {/* Header row */}
              <div className="grid grid-cols-[1fr_repeat(3,_80px)] gap-2 px-4 pb-1 text-xs text-gray-500 font-semibold uppercase tracking-wide">
                <span>Vendor</span>
                {FEATURES.map(f => <span key={f.key} className="text-center">{f.label.split(' ')[0]}</span>)}
              </div>

              {filteredVendors.map((vendor) => (
                <div key={vendor.id} className="grid grid-cols-[1fr_repeat(3,_80px)] gap-2 bg-gray-700/40 border border-gray-600/50 rounded-xl px-4 py-3 items-center hover:border-purple-500/40 transition">
                  <div>
                    <p className="font-medium text-white text-sm truncate">{vendor.vendor_store_name || vendor.full_name}</p>
                    <p className="text-xs text-gray-400 truncate">{vendor.email}</p>
                    <Badge className={`text-xs mt-1 ${
                      normalizePackage(vendor.subscription_package) === 'all_in_one' ? 'bg-purple-600' :
                      normalizePackage(vendor.subscription_package) === 'standard' ? 'bg-blue-600' : 'bg-gray-600'
                    }`}>
                      {packageDisplayName(vendor.subscription_package)}
                    </Badge>
                  </div>

                  {FEATURES.map(({ key, color }) => {
                    const systemVal = getSystemFlag(key);
                    const override = getVendorOverride(vendor.id, key);
                    const effectiveVal = override !== undefined ? override : systemVal;
                    const hasOverride = override !== undefined;

                    return (
                      <div key={key} className="flex flex-col items-center gap-1">
                        <Switch
                          checked={effectiveVal}
                          onCheckedChange={() => toggleVendorOverride(vendor.id, key, systemVal)}
                          disabled={saveSettingsMutation.isPending}
                        />
                        <span className={`text-xs ${hasOverride ? 'text-yellow-400 font-semibold' : 'text-gray-500'}`}>
                          {hasOverride ? 'custom' : 'system'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}

              {filteredVendors.length === 0 && (
                <div className="text-center py-10 text-gray-500">No vendors found</div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}