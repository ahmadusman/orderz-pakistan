import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Globe, ChevronRight } from 'lucide-react';
import { createPageUrl } from '@/utils';

const OnlineOrderingIntegration = React.lazy(() => import('../components/dashboard/OnlineOrderingIntegration'));
const POSIntegrationsPanel = React.lazy(() => import('../components/dashboard/POSIntegrationsPanel'));
const GoogleMapsMenuPush = React.lazy(() => import('../components/dashboard/GoogleMapsMenuPush'));

export default function WebsiteChannels() {
  const { effectiveUser: user } = useEffectiveVendor();

  const { data: categories = [] } = useQuery({
    queryKey: ['channels-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 10 * 60 * 1000
  });
  const { data: menuItems = [] } = useQuery({
    queryKey: ['channels-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 10 * 60 * 1000
  });

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F1F5F9]">
        <div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-gray-100 shadow-sm sticky top-0 z-30">
        <Button variant="ghost" size="sm" onClick={() => window.history.back()}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </Button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Website & Channels</h1>
          <p className="text-sm text-gray-500">Embed codes, POS integrations & Google Maps sync</p>
        </div>
      </div>
      <div className="px-4 md:px-6 py-6 space-y-6 max-w-5xl mx-auto">
        <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 cursor-pointer hover:shadow-md transition-shadow" onClick={() => window.location.href = createPageUrl('VendorDomainSettings')}>
          <CardContent className="pt-4 pb-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
              <Globe className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-gray-900">Custom Domain</h3>
              <p className="text-sm text-gray-600">Point your own domain (e.g. myrestaurant.com) to your menu</p>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" />
          </CardContent>
        </Card>
        <React.Suspense fallback={<div className="h-48 bg-white rounded-2xl animate-pulse" />}>
          <OnlineOrderingIntegration vendorId={user.id} storeName={user.vendor_store_name} />
        </React.Suspense>
        <React.Suspense fallback={<div className="h-48 bg-white rounded-2xl animate-pulse" />}>
          <POSIntegrationsPanel vendorId={user.id} />
        </React.Suspense>
        <React.Suspense fallback={<div className="h-48 bg-white rounded-2xl animate-pulse" />}>
          <GoogleMapsMenuPush
            vendorId={user.id}
            categories={categories}
            menuItems={menuItems}
            currency={user.vendor_currency}
          />
        </React.Suspense>
      </div>
    </div>
  );
}