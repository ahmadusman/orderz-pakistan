import React from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Ban } from 'lucide-react';
import { NAV_ITEMS_BY_ID } from '@/lib/vendorNav';

// Distinct from FeatureGateScreen: shown when a module is disabled by an
// admin (system-wide flag off, or per-vendor override = false). The vendor's
// plan already includes the module, so we deliberately do NOT show an upgrade
// prompt — only that the module is currently unavailable and to contact support.
export default function ModuleUnavailableScreen({ moduleId, user, backPath = 'VendorDashboard' }) {
  const navigate = useNavigate();
  const item = NAV_ITEMS_BY_ID[moduleId];
  return (
    <div className="p-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl(backPath))} className="flex items-center gap-2 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Button>
      <Card className="max-w-2xl mx-auto mt-20">
        <CardHeader>
          <CardTitle className="text-2xl flex items-center gap-2">
            <Ban className="w-6 h-6 text-vd-warnChipText" /> {item?.label || 'Feature'}
          </CardTitle>
          <CardDescription>Currently unavailable</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-vd-body">
            {item?.label || 'This module'} is part of your plan, but an administrator has turned it
            off for your account right now.
          </p>
          <p className="text-sm text-vd-body">
            Please contact support to re-enable {item?.label || 'this module'}.
          </p>
          <Button variant="outline" onClick={() => navigate(createPageUrl(backPath))}>Back to Dashboard</Button>
        </CardContent>
      </Card>
    </div>
  );
}