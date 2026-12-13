import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Crown, Loader2, Plus, Save } from 'lucide-react';
import { seedPackages, toStoredPackage, normalizePlan } from '@/lib/plans';
import { NAV_ITEMS_BY_ID, TIER_RANK } from '@/lib/vendorNav';
import PackageEditorCard from '@/components/admin/PackageEditorCard';

// Admin editor for PlatformSettings.packages — the single source of truth for
// packages & pricing. Saving here changes every surface that reads getPlans().
const TIER_BY_PLAN_ID = {
  starter: 'starter',
  standard: 'standard',
  allinone: 'all_in_one',
  multibranch: 'all_in_one',
};

const newRowId = () => `row_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// Default module ticks for a seeded package: everything its tier already
// unlocks today, so the access definition starts non-empty.
function defaultModulesFor(plan) {
  const tier = TIER_BY_PLAN_ID[normalizePlan(plan).id];
  if (!tier) return [];
  return Object.values(NAV_ITEMS_BY_ID)
    .filter((item) => TIER_RANK[item.minPlan] <= TIER_RANK[tier])
    .map((item) => item.id);
}

function seedRows() {
  return seedPackages().map((pkg) => ({
    rowId: newRowId(),
    ...pkg,
    included_modules: pkg.included_modules?.length ? pkg.included_modules : defaultModulesFor(pkg),
  }));
}

const EMPTY_PACKAGE = {
  key: '',
  name: 'New package',
  description: '',
  price_monthly: null,
  price_yearly: null,
  currency: 'PKR',
  yearly_only: false,
  is_custom: false,
  features: [],
  included_modules: [],
  display_order: 0,
  badge: '',
  is_highlighted: false,
  is_active: true,
  is_hidden: false,
};

export default function AdminPackagesPricing() {
  const [plans, setPlans] = useState([]);
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (isLoading) return;
    const stored = settings?.packages;
    setPlans(
      Array.isArray(stored) && stored.length > 0
        ? stored.map((pkg) => ({ rowId: newRowId(), ...toStoredPackage(pkg) }))
        : seedRows()
    );
  }, [settings, isLoading]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const packages = plans.map((plan, index) =>
        toStoredPackage({ ...plan, displayOrder: index })
      );
      if (settings?.id) {
        return base44.entities.PlatformSettings.update(settings.id, { packages });
      }
      return base44.entities.PlatformSettings.create({ setting_key: 'main', packages });
    },
    onSuccess: () => {
      ['platform-settings', 'home-platform-settings', 'pricing-platform-settings', 'onboarding-platform-settings']
        .forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      toast.success('Packages & pricing saved');
    },
    onError: (error) => toast.error('Failed to save: ' + error.message),
  });

  const updatePlan = (rowId, patch) => {
    setPlans((prev) => prev.map((p) => (p.rowId === rowId ? { ...p, ...patch } : p)));
  };

  const addPlan = () => {
    setPlans((prev) => [
      ...prev,
      { rowId: newRowId(), ...EMPTY_PACKAGE, key: `plan_${prev.length + 1}`, display_order: prev.length },
    ]);
  };

  const removePlan = async (rowId) => {
    const plan = plans.find((p) => p.rowId === rowId);
    const ok = await confirmDialog({
      title: 'Remove package?',
      body: `"${plan?.name || 'This package'}" will be removed from every pricing page once you save.`,
      tone: 'danger',
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel',
    });
    if (ok) setPlans((prev) => prev.filter((p) => p.rowId !== rowId));
  };

  const handleDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    setPlans((prev) => {
      const next = [...prev];
      const [moved] = next.splice(result.source.index, 1);
      next.splice(result.destination.index, 0, moved);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Crown className="w-6 h-6 text-amber-500" />
            Packages &amp; Pricing
          </h1>
          <p className="text-gray-600">
            One source of truth for plan names, prices, features and order — shown on Home, /Pricing
            and every pricing surface.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={addPlan}>
            <Plus className="w-4 h-4 mr-2" />
            Add package
          </Button>
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending
              ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              : <Save className="w-4 h-4 mr-2" />}
            Save packages
          </Button>
        </div>
      </div>

      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-3 text-sm text-amber-800">
          Drag a package by its handle to reorder it. Hidden and inactive packages are kept in the
          data but never shown on a pricing page.
        </CardContent>
      </Card>

      <DragDropContext onDragEnd={handleDragEnd}>
        <Droppable droppableId="packages">
          {(provided) => (
            <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-4">
              {plans.map((plan, index) => (
                <Draggable key={plan.rowId} draggableId={plan.rowId} index={index}>
                  {(draggable, snapshot) => (
                    <div
                      ref={draggable.innerRef}
                      {...draggable.draggableProps}
                      className={snapshot.isDragging ? 'opacity-90' : ''}
                    >
                      <PackageEditorCard
                        plan={plan}
                        dragHandleProps={draggable.dragHandleProps}
                        onChange={(patch) => updatePlan(plan.rowId, patch)}
                        onRemove={() => removePlan(plan.rowId)}
                        canRemove={plans.length > 1}
                      />
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>

      {plans.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No packages yet</CardTitle>
            <CardDescription>Add the first package to start pricing.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={addPlan}>
              <Plus className="w-4 h-4 mr-2" />
              Add package
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end">
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
          {saveMutation.isPending
            ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            : <Save className="w-4 h-4 mr-2" />}
          Save packages
        </Button>
      </div>
    </div>
  );
}