import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Download, Gift, Loader2, Star, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { downloadCsvText } from '@/lib/downloadCsv';

const PAGE_SIZE = 50;

const typeIcon = (type) => {
  if (type === 'earned') return <TrendingUp className="w-5 h-5 text-green-600" />;
  if (type === 'redeemed') return <Gift className="w-5 h-5 text-red-600" />;
  if (type === 'bonus') return <Star className="w-5 h-5 text-blue-600" />;
  return <AlertCircle className="w-5 h-5 text-gray-600" />;
};

const typeBg = (type) => {
  if (type === 'earned') return 'bg-green-100';
  if (type === 'redeemed') return 'bg-red-100';
  if (type === 'bonus') return 'bg-blue-100';
  if (type === 'adjusted') return 'bg-amber-100';
  return 'bg-gray-100';
};

/**
 * The loyalty ledger, paged from the server (never the whole collection), plus
 * the full-ledger CSV export the vendor downloads.
 */
export default function LoyaltyActivityTab({ vendorId }) {
  const [exporting, setExporting] = useState(false);

  const {
    data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['loyalty-ledger', vendorId],
    enabled: !!vendorId,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'ledger',
        vendor_id: vendorId,
        cursor: pageParam || null,
        limit: PAGE_SIZE,
      });
      const payload = res?.data || {};
      if (payload.error) throw new Error(payload.error);
      return payload;
    },
    getNextPageParam: (last) => last?.next_cursor || undefined,
    staleTime: 30 * 1000,
  });

  const transactions = (data?.pages || []).flatMap((p) => p?.items || []);

  const exportLedger = async () => {
    setExporting(true);
    const res = await base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'export',
      kind: 'ledger',
      vendor_id: vendorId,
    });
    setExporting(false);
    if (res.data?.error) { toast.error(res.data.error); return; }
    downloadCsvText(res.data?.csv, res.data?.filename || 'loyalty-ledger.csv');
    toast.success(`Exported ${res.data?.rows ?? 0} transactions`);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Every points movement, newest first</CardDescription>
          </div>
          <Button variant="outline" onClick={exportLedger} disabled={exporting}>
            {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Export ledger CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          </div>
        ) : isError ? (
          <p className="py-8 text-center text-sm text-red-600">
            {(error && error.message) || 'Activity could not be loaded.'}
          </p>
        ) : transactions.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <TrendingUp className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p className="text-lg font-semibold mb-2">No activity yet</p>
            <p className="text-sm">Transaction history will appear here</p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((txn) => (
              <div key={txn.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${typeBg(txn.transaction_type)}`}>
                    {typeIcon(txn.transaction_type)}
                  </div>
                  <div>
                    <p className="font-medium">{txn.customer_phone}</p>
                    <p className="text-sm text-gray-600">{txn.description}</p>
                    <p className="text-xs text-gray-500">
                      {txn.created_date ? new Date(txn.created_date).toLocaleString() : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${txn.points_change > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {txn.points_change > 0 ? '+' : ''}{txn.points_change}
                  </p>
                  <p className="text-xs text-gray-500">Balance: {txn.balance_after}</p>
                </div>
              </div>
            ))}

            <div className="flex justify-center pt-2">
              {hasNextPage ? (
                <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  {isFetchingNextPage ? 'Loading…' : 'Load older activity'}
                </Button>
              ) : (
                <p className="text-xs text-gray-500">End of the ledger</p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}