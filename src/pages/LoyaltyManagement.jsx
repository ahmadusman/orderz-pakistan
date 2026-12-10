import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { packageDisplayName } from '@/lib/planOptions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowLeft, Star, Gift, TrendingUp, Users, Trophy, CheckCircle, ShieldCheck,
} from 'lucide-react';
import ProgramSettingsTab from '@/components/loyalty/ProgramSettingsTab';
import RewardsTab from '@/components/loyalty/RewardsTab';
import AdminMembersTab from '@/components/loyalty/AdminMembersTab';
import LoyaltyActivityTab from '@/components/loyalty/LoyaltyActivityTab';
import LoyaltyReconciliationTab from '@/components/loyalty/LoyaltyReconciliationTab';

// The loyalty back office. Everything that reads or moves points goes through
// manageLoyaltyAdmin, so the browser never loads a whole CustomerLoyalty
// collection: totals are computed server-side, members and the ledger arrive one
// page at a time, and the manual adjustment / CSV export / audit are all
// server-authoritative.
//
// Plan access is enforced twice: the route's ModuleGate (moduleId 'loyalty',
// Standard and above) for the screen, and base44/shared/loyaltyPlan.ts inside
// the earning and redemption paths for the money — so a downgraded vendor stops
// accruing and redeeming even if they reach a stale tab.

export default function LoyaltyManagement() {
  const [user, setUser] = useState(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  // The program is read — and on first open created — SERVER-SIDE: a grouped
  // member's program lives under the GROUP scope, which the browser is not
  // allowed to create. The same response carries this vendor's role in the
  // group, which is what decides whether the screen is editable.
  const { data: programData, isLoading: loadingProgram } = useQuery({
    queryKey: ['loyalty-program', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'program',
        vendor_id: user?.id,
      });
      return res?.data || null;
    },
    enabled: !!user?.id,
    staleTime: 10 * 60 * 1000,
  });

  const loyaltyProgram = programData?.program || null;
  const role = programData?.role || null;
  // Grouped stores share ONE program: everyone except the primary reads only.
  const readOnly = !!role?.is_grouped && !role?.is_primary;

  // Program totals — counted and summed on the server over paged reads.
  const { data: stats } = useQuery({
    queryKey: ['loyalty-stats', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'stats',
        vendor_id: user.id,
      });
      return res?.data?.stats || null;
    },
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  });

  // One save per settled edit (ProgramSettingsTab debounces the draft); the
  // result tells the form whether to report success or surface an error.
  const saveProgram = async (patch) => {
    try {
      // Written server-side so the group primary check cannot be skipped, and so
      // the save lands on the group scope. A saved ladder re-tiers the pooled
      // membership in the same step.
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'save_program',
        vendor_id: user.id,
        patch,
      });
      const data = res?.data || {};
      if (data?.error) return { error: data.error };
      queryClient.invalidateQueries({ queryKey: ['loyalty-program'] });
      queryClient.invalidateQueries({ queryKey: ['loyalty-members'] });
      queryClient.invalidateQueries({ queryKey: ['loyalty-stats'] });
      return { retiered: data?.retiered };
    } catch (error) {
      return { error: 'Failed to update: ' + error.message };
    }
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('VendorDashboard'))}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Star className="w-8 h-8 text-purple-600" />
              Customer Loyalty Program
              <Badge className="bg-purple-500">{packageDisplayName(user.subscription_package)}</Badge>
            </h1>
            <p className="text-gray-600">Reward your loyal customers and boost repeat business</p>
          </div>
        </div>
      </div>

      {/* A grouped member inherits the group's program: say whose it is. */}
      {readOnly && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Users className="w-4 h-4 mt-0.5 shrink-0" />
          <p>
            <span className="font-semibold">
              Managed by your restaurant group ({role?.primary_name || 'the group owner'}).
            </span>{' '}
            The program, rewards and members below are shared by every store in the
            group and can only be changed by the group's primary store.
          </p>
        </div>
      )}

      {/* Totals */}
      <div className="grid md:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              Total Customers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats ? stats.total_members : '—'}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              Active Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">{stats ? stats.active_members : '—'}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Trophy className="w-4 h-4 text-yellow-600" />
              Points Issued
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-yellow-600">
              {stats ? stats.points_issued.toLocaleString() : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Gift className="w-4 h-4 text-purple-600" />
              Points Redeemed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-purple-600">
              {stats ? stats.points_redeemed.toLocaleString() : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              Avg Points
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-indigo-600">{stats ? stats.average_points : '—'}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="settings">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-5">
          <TabsTrigger value="settings">Program Settings</TabsTrigger>
          <TabsTrigger value="rewards">Rewards</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="audit">
            <ShieldCheck className="w-4 h-4 mr-1" />
            Audit
          </TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="space-y-6">
          {loadingProgram ? (
            <Card>
              <CardContent className="py-16 flex justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
              </CardContent>
            </Card>
          ) : !loyaltyProgram ? (
            <Card>
              <CardContent className="py-16 text-center text-gray-500">
                <Star className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-semibold">No loyalty program yet</p>
                <p className="text-sm">
                  {readOnly
                    ? 'Your group has not configured one yet.'
                    : 'Configure it here and it goes live for every customer.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <ProgramSettingsTab
              program={loyaltyProgram}
              currency={currency}
              readOnly={readOnly}
              onSave={saveProgram}
            />
          )}
        </TabsContent>

        <TabsContent value="rewards" className="space-y-4">
          <RewardsTab
            vendorId={user.id}
            currency={currency}
            canEdit={!readOnly}
            primaryName={role?.primary_name || ''}
          />
        </TabsContent>

        <TabsContent value="customers" className="space-y-4">
          <AdminMembersTab
            vendorId={user.id}
            currency={currency}
            tierEnabled={!!loyaltyProgram?.tier_system_enabled}
          />
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <LoyaltyActivityTab vendorId={user.id} />
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <LoyaltyReconciliationTab vendorId={user.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}