import React from 'react';
import FeatureGateScreen from '@/components/dashboard/FeatureGateScreen';
import ModuleUnavailableScreen from '@/components/dashboard/ModuleUnavailableScreen';
import { useModuleGate } from '@/hooks/useModuleGate';

/**
 * One shared route guard for every plan-gated / admin-flagged page.
 *
 *   loading        -> spinner (never a flash of page content before the gate resolves)
 *   locked         -> FeatureGateScreen (plan upgrade prompt, correct plan + price)
 *   admin_disabled -> ModuleUnavailableScreen (no upgrade prompt — vendor already owns it)
 *   entitled       -> children
 *
 * Use <ModuleGate moduleId="pos"><MyPage /></ModuleGate> at the route level.
 * Pass allowUrlVendor for public tablet surfaces opened via ?vendor=.
 */
export default function ModuleGate({ moduleId, children, backPath = 'VendorDashboard', allowUrlVendor = false }) {
  const { status, user } = useModuleGate(moduleId, { allowUrlVendor });

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F8FAFC]">
        <div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
      </div>
    );
  }
  if (status === 'locked') {
    return <FeatureGateScreen moduleId={moduleId} user={user} backPath={backPath} />;
  }
  if (status === 'admin_disabled') {
    return <ModuleUnavailableScreen moduleId={moduleId} user={user} backPath={backPath} />;
  }
  return <>{children}</>;
}