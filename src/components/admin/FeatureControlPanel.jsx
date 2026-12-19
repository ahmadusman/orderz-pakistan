import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronDown, ChevronRight, Globe, RefreshCw, Search, User } from 'lucide-react';
import { FEATURE_REGISTRY } from '@/lib/featureRegistry';
import { NAV_GROUPS } from '@/lib/vendorNav';
import { packageDisplayName } from '@/lib/planOptions';
import { normalizePackage } from '@/lib/packageTier';
import { resolvePlatformSettings } from '@/lib/platformSettings';
import { toast } from '@/lib/dialogs';

// Everything an admin may switch off. Core modules (dashboard, orders,
// menu_items, settings) carry toggleable: false in the registry and are never
// rendered — nobody can lock a vendor out of their own store.
const TOGGLEABLE = FEATURE_REGISTRY.filter((f) => f.toggleable);

// Group order and labels come from the sidebar itself, so this panel can never
// describe a rail that doesn't exist.
const GROUPS = NAV_GROUPS
  .map((g) => ({ id: g.id, label: g.label, modules: TOGGLEABLE.filter((f) => f.group === g.id) }))
  .filter((g) => g.modules.length > 0);

export default function FeatureControlPanel() {
  const [moduleSearch, setModuleSearch] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [openVendorId, setOpenVendorId] = useState(null);
  const queryClient = useQueryClient();

  // Load platform settings (keyed by 'main')
  const { data: settings, isLoading: loadingSettings } = useQuery({
    queryKey: ['platform-settings-features'],
    queryFn: async () => {
      const all = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      // Same effective settings every gate enforces — the switch here and the
      // till can never disagree when duplicate 'main' records exist.
      return resolvePlatformSettings(all);
    },
  });

  // Load all vendors. Admin-created listings have NO User record — their
  // overrides are keyed by the listing's own vendor_id (a UUID), which is the id
  // every gate reads. Listing only Users left those stores missing from this
  // panel, so a switch for them could never be stored and they fell back to the
  // system flag.
  const { data: allVendors = [], isLoading: loadingVendors } = useQuery({
    queryKey: ['feature-control-vendors'],
    queryFn: async () => {
      const [users, profiles] = await Promise.all([
        base44.entities.User.filter({}, '', 500),
        base44.entities.PublicVendorProfile.list('-created_date', 500),
      ]);
      const byId = new Map();
      (Array.isArray(users) ? users : users?.items || [])
        .filter((u) => u.vendor_store_name || u.subscription_package)
        .forEach((u) => byId.set(u.id, {
          id: u.id,
          vendor_store_name: u.vendor_store_name,
          full_name: u.full_name,
          email: u.email,
          subscription_package: u.subscription_package,
        }));
      (Array.isArray(profiles) ? profiles : profiles?.items || [])
        .filter((p) => p.vendor_id && !byId.has(p.vendor_id))
        .forEach((p) => byId.set(p.vendor_id, {
          id: p.vendor_id,
          vendor_store_name: p.vendor_store_name,
          full_name: p.vendor_store_name,
          email: p.vendor_email || '',
          subscription_package: p.subscription_package,
        }));
      return [...byId.values()];
    },
    staleTime: 2 * 60 * 1000,
  });

  // The ONLY write path, and it carries exactly two fields: feature_flags and
  // vendor_feature_overrides. Nothing else on PlatformSettings is touched.
  //
  // Every save RE-READS the stored settings before writing. Building the map
  // from the snapshot the page loaded with meant a second click (or a click
  // made before the post-save refetch landed) wrote an older map over the
  // newer one, so switches flipped back after a refresh. A failed write is
  // surfaced too — it used to be silent.
  const saveSettingsMutation = useMutation({
    mutationFn: async (transform) => {
      const all = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      const fresh = resolvePlatformSettings(all) || {};
      const next = transform(fresh);
      if (fresh.id) return base44.entities.PlatformSettings.update(fresh.id, next);
      return base44.entities.PlatformSettings.create({ setting_key: 'main', ...next });
    },
    // The switch flips the instant it is clicked and keeps that position while
    // the write is in flight — waiting for the refetch made every toggle look
    // like it had snapped back. A rejected write restores the previous state and
    // says why, so "grey again" can only ever mean the server said no.
    onMutate: async (transform) => {
      await queryClient.cancelQueries({ queryKey: ['platform-settings-features'] });
      const previous = queryClient.getQueryData(['platform-settings-features']);
      if (previous) {
        queryClient.setQueryData(['platform-settings-features'], {
          ...previous,
          ...transform(previous),
        });
      }
      return { previous };
    },
    onError: (error, _transform, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['platform-settings-features'], context.previous);
      }
      toast.error('Could not save the feature switch: ' + (error?.message || 'unknown error'));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['platform-settings-features'] }),
  });

  // An ABSENT key reads as ON. Only an explicit false disables a module.
  const getSystemFlag = (flagKey) => settings?.feature_flags?.[flagKey] !== false;
  const getVendorOverride = (vendorId, flagKey) => settings?.vendor_feature_overrides?.[vendorId]?.[flagKey];

  // Precedence, identical to moduleGate.js and base44/shared/planGating.ts:
  // override false wins, then override true, then the system flag. Plan tier is
  // NOT checked here — the route/server gates own that.
  const effectiveValue = (vendorId, flagKey) => {
    const override = getVendorOverride(vendorId, flagKey);
    if (override === false) return false;
    if (override === true) return true;
    return getSystemFlag(flagKey);
  };

  const toggleSystemFlag = (flagKey) =>
    saveSettingsMutation.mutate((fresh) => {
      const current = fresh?.feature_flags?.[flagKey] !== false;
      return {
        feature_flags: { ...(fresh?.feature_flags || {}), [flagKey]: !current },
        vendor_feature_overrides: fresh?.vendor_feature_overrides || {},
      };
    });

  // A per-vendor click writes the value the admin just chose. When that value
  // matches the system setting the override is DELETED instead, so the vendor
  // follows the global switch again.
  const toggleVendorOverride = (vendorId, flagKey) =>
    saveSettingsMutation.mutate((fresh) => {
      const systemValue = fresh?.feature_flags?.[flagKey] !== false;
      const override = fresh?.vendor_feature_overrides?.[vendorId]?.[flagKey];
      const current = override === false ? false : override === true ? true : systemValue;
      const nextValue = !current;
      const overrides = { ...(fresh?.vendor_feature_overrides || {}) };
      const vendorObj = { ...(overrides[vendorId] || {}) };

      if (nextValue === systemValue) delete vendorObj[flagKey];
      else vendorObj[flagKey] = nextValue;

      if (Object.keys(vendorObj).length === 0) delete overrides[vendorId];
      else overrides[vendorId] = vendorObj;

      return {
        feature_flags: fresh?.feature_flags || {},
        vendor_feature_overrides: overrides,
      };
    });

  // Vendors the admin explicitly blocked while the global switch is ON — the
  // case where the panel reads "on" but that vendor's screen is refused.
  const blockedVendorsFor = (flagKey) => {
    if (!getSystemFlag(flagKey)) return [];
    const overrides = settings?.vendor_feature_overrides || {};
    return allVendors.filter((v) => overrides[v.id]?.[flagKey] === false);
  };

  const query = moduleSearch.trim().toLowerCase();
  const matchesModule = (f) =>
    !query || f.label.toLowerCase().includes(query) || (f.description || '').toLowerCase().includes(query);

  const toggleGroup = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const filteredVendors = allVendors.filter(
    (v) =>
      (v.vendor_store_name || v.full_name || '').toLowerCase().includes(vendorSearch.toLowerCase()) ||
      v.email?.toLowerCase().includes(vendorSearch.toLowerCase())
  );

  const isLoading = loadingSettings || loadingVendors;
  const saving = saveSettingsMutation.isPending;

  const renderSystemRow = (f) => {
    const Icon = f.icon;
    const enabled = getSystemFlag(f.flagKey);
    const blocked = blockedVendorsFor(f.flagKey);
    return (
      <div key={f.id} className="bg-gray-700/50 border border-gray-600 rounded-xl p-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${enabled ? 'bg-purple-600' : 'bg-gray-600'}`}>
            <Icon className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-white text-sm">{f.label}</p>
              <Badge variant="outline" className="border-gray-500 text-[10px] text-gray-300">
                {packageDisplayName(f.minPlan)}
              </Badge>
            </div>
            <p className="text-xs text-gray-400 leading-snug">{f.description}</p>
            {blocked.length > 0 && (
              <span className="text-[10px] text-yellow-400 block mt-1 leading-tight">
                off for {blocked.map((v) => v.vendor_store_name || v.full_name || v.email).join(', ')}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1 shrink-0">
          {/* ON is emerald, OFF is slate: on this dark card the default theme
              colours (near-black vs pale grey) both read as "grey", which is
              exactly how a saved, switched-on module was being reported. */}
          <Switch
            checked={enabled}
            onCheckedChange={() => toggleSystemFlag(f.flagKey)}
            disabled={saving}
            className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-slate-600"
          />
          <Badge className={enabled ? 'bg-green-600 text-[10px]' : 'bg-red-600 text-[10px]'}>
            {enabled ? 'ON' : 'OFF'}
          </Badge>
        </div>
      </div>
    );
  };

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
            Globally enable or disable any module for ALL vendors. An absent flag reads as ON. Per-vendor overrides below still apply.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search modules by name or description..."
              value={moduleSearch}
              onChange={(e) => setModuleSearch(e.target.value)}
              className="pl-9 bg-gray-700 border-gray-600 text-white placeholder:text-gray-400"
            />
          </div>

          <div className="space-y-3">
            {GROUPS.map((group) => {
              const modules = group.modules.filter(matchesModule);
              if (modules.length === 0) return null;
              const isCollapsed = !query && collapsed.has(group.id);
              return (
                <div key={group.id} className="rounded-xl border border-gray-700/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 bg-gray-700/40 hover:bg-gray-700/60 transition text-left"
                  >
                    <span className="flex items-center gap-2 text-white font-semibold text-sm">
                      {isCollapsed ? <ChevronRight className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                      {group.label}
                    </span>
                    <span className="text-xs text-gray-400">
                      {modules.length} {modules.length === 1 ? 'module' : 'modules'}
                    </span>
                  </button>
                  {!isCollapsed && <div className="grid md:grid-cols-3 gap-3 p-3">{modules.map(renderSystemRow)}</div>}
                </div>
              );
            })}
            {GROUPS.every((g) => g.modules.filter(matchesModule).length === 0) && (
              <div className="text-center py-8 text-gray-500">No modules match "{moduleSearch}"</div>
            )}
          </div>

          {saving && (
            <p className="text-xs text-gray-400 mt-3 flex items-center gap-2">
              <RefreshCw className="w-3 h-3 animate-spin" /> Saving...
            </p>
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
            Override system settings for individual vendors. A toggle here overrides the global setting for that vendor only; matching the global value clears it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search vendors..."
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                className="pl-9 bg-gray-700 border-gray-600 text-white placeholder:text-gray-400"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <RefreshCw className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredVendors.map((vendor) => {
                const vendorOverrides = settings?.vendor_feature_overrides?.[vendor.id] || {};
                const overrideCount = Object.keys(vendorOverrides).length;
                const isOpen = openVendorId === vendor.id;
                return (
                  <div
                    key={vendor.id}
                    className={`bg-gray-700/40 border rounded-xl transition ${isOpen ? 'border-purple-500/50' : 'border-gray-600/50'}`}
                  >
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-medium text-white text-sm truncate">{vendor.vendor_store_name || vendor.full_name}</p>
                        <p className="text-xs text-gray-400 truncate">{vendor.email}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge
                            className={`text-xs ${
                              normalizePackage(vendor.subscription_package) === 'all_in_one'
                                ? 'bg-purple-600'
                                : normalizePackage(vendor.subscription_package) === 'standard'
                                ? 'bg-blue-600'
                                : 'bg-gray-600'
                            }`}
                          >
                            {packageDisplayName(vendor.subscription_package)}
                          </Badge>
                          {overrideCount > 0 && (
                            <span className="text-[10px] text-yellow-400">{overrideCount} custom</span>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setOpenVendorId(isOpen ? null : vendor.id)}
                        className="text-gray-300 hover:text-white hover:bg-gray-600/60 shrink-0"
                      >
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        {isOpen ? 'Close' : 'Manage'}
                      </Button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-gray-600/60 px-4 py-3 space-y-3">
                        {GROUPS.map((group) => {
                          const modules = group.modules.filter(matchesModule);
                          if (modules.length === 0) return null;
                          return (
                            <div key={group.id}>
                              <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold mb-1.5">
                                {group.label}
                              </p>
                              <div className="grid md:grid-cols-2 gap-2">
                                {modules.map((f) => {
                                  const Icon = f.icon;
                                  const override = getVendorOverride(vendor.id, f.flagKey);
                                  const hasOverride = override !== undefined;
                                  return (
                                    <div
                                      key={f.id}
                                      className="flex items-center justify-between gap-3 bg-gray-800/60 border border-gray-600/50 rounded-lg px-3 py-2"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <Icon className="w-4 h-4 text-gray-400 shrink-0" />
                                        <span className="text-sm text-white truncate">{f.label}</span>
                                        <span
                                          className={`text-[10px] shrink-0 ${
                                            hasOverride ? 'text-yellow-400 font-semibold' : 'text-gray-500'
                                          }`}
                                        >
                                          {hasOverride ? 'custom' : 'system'}
                                        </span>
                                      </div>
                                      <Switch
                                        checked={effectiveValue(vendor.id, f.flagKey)}
                                        onCheckedChange={() => toggleVendorOverride(vendor.id, f.flagKey)}
                                        disabled={saving}
                                        className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-slate-600"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredVendors.length === 0 && <div className="text-center py-10 text-gray-500">No vendors found</div>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}