import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import Skeleton from '@/components/dashboard/Skeleton';
import EmptyState from '@/components/dashboard/EmptyState';
import { Wallet, Bike, ListOrdered, AlertCircle } from 'lucide-react';
import RiderCash from '@/components/cash/RiderCash';
import CashTodayCard from '@/components/cash/CashTodayCard';
import MovementsLog from '@/components/cash/MovementsLog';
import { useCashOverview, useCashMutations } from '@/hooks/useCashData';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Undo2 } from 'lucide-react';
import SettleRefundDialog from '@/components/cash/SettleRefundDialog';

// Cash Management — the minimum screen an owner-operated restaurant needs:
// how much PHYSICAL cash came in today (card/online shown separately, never
// counted as cash) and who is holding cash. The movement log stays as the
// append-only audit trail behind settlements. Tills/sessions are not shown;
// their records stay untouched and Day End's cash math never reads them.
export default function CashManagement() {
  const [refundOpen, setRefundOpen] = useState(false);
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const vendorId = user?.id;
  const { data: overview, isLoading, isError, refetch } = useCashOverview(vendorId);
  const mutations = useCashMutations(vendorId);
  const currency = user?.vendor_currency || 'USD';

  if (resolvingVendor) return <div className="p-6 space-y-3"><Skeleton className="w-48 h-6 rounded" /><Skeleton className="w-full h-32 rounded-2xl" /></div>;
  if (isLoading) return <div className="p-6 space-y-3"><Skeleton className="w-48 h-6 rounded" /><Skeleton className="w-full h-32 rounded-2xl" /></div>;
  if (isError) return (
    <div className="p-6">
      <EmptyState icon={AlertCircle} title="Couldn't load cash data" description="Your cash records didn't load." action={{ label: 'Retry', onClick: refetch }} />
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-gray-700" />
          <h1 className="text-xl font-bold text-gray-900">Cash Management</h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => setRefundOpen(true)}>
          <Undo2 className="w-4 h-4 mr-1" /> Settle refund
        </Button>
      </div>

      <SettleRefundDialog
        open={refundOpen}
        vendorId={vendorId}
        user={user}
        currency={currency}
        onDone={refetch}
        onClose={() => setRefundOpen(false)}
      />

      <CashTodayCard cashToday={overview?.cashToday} currency={currency} />

      <Tabs defaultValue="riders">
        <TabsList>
          <TabsTrigger value="riders"><Bike className="w-4 h-4 mr-1" /> Who's holding it</TabsTrigger>
          <TabsTrigger value="log"><ListOrdered className="w-4 h-4 mr-1" /> Movements</TabsTrigger>
        </TabsList>
        <TabsContent value="riders" className="mt-4">
          <RiderCash overview={overview} currency={currency} mutations={mutations} />
        </TabsContent>
        <TabsContent value="log" className="mt-4">
          <MovementsLog overview={overview} currency={currency} mutations={mutations} vendorId={vendorId} />
        </TabsContent>
      </Tabs>

      <p className="text-xs text-gray-400">Cash counts only money physically handed over — card, online and bank settles are shown separately and never enter cash or a rider's float. Every figure is computed from order and movement records, so they match Day End exactly. Movements are never deleted; corrections are reversing entries.</p>
    </div>
  );
}