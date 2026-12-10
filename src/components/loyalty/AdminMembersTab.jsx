import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Search, Users, Download, Loader2, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { downloadCsvText } from '@/lib/downloadCsv';
import AdjustPointsDialog from '@/components/loyalty/AdjustPointsDialog';

const PAGE_SIZE = 50;

const tierBadgeClass = (tier) =>
  tier === 'Gold' ? 'bg-yellow-500' : tier === 'Silver' ? 'bg-gray-400' : 'bg-orange-500';

/**
 * Loyalty members, ONE SERVER PAGE AT A TIME.
 *
 * The store's whole CustomerLoyalty collection is never loaded here: search,
 * sort and paging all happen inside manageLoyaltyAdmin, so a store with 50,000
 * members costs the same on the client as one with 50.
 */
export default function AdminMembersTab({ vendorId, currency, tierEnabled, onChanged }) {
  const [search, setSearch] = useState('');
  const [adjusting, setAdjusting] = useState(null);
  const [exporting, setExporting] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 350);
  const queryClient = useQueryClient();

  const {
    data, isLoading, isFetching, isError, error,
    fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['loyalty-members', vendorId, debouncedSearch],
    enabled: !!vendorId,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'members',
        vendor_id: vendorId,
        search: debouncedSearch,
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

  const members = (data?.pages || []).flatMap((p) => p?.items || []);

  const exportMembers = async () => {
    setExporting(true);
    const res = await base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'export',
      kind: 'members',
      vendor_id: vendorId,
    });
    setExporting(false);
    if (res.data?.error) { toast.error(res.data.error); return; }
    downloadCsvText(res.data?.csv, res.data?.filename || 'loyalty-members.csv');
    toast.success(`Exported ${res.data?.rows ?? 0} members`);
  };

  const afterAdjust = (payload) => {
    toast.success(`Points adjusted — new balance ${payload?.balance_after ?? ''}`.trim());
    queryClient.invalidateQueries({ queryKey: ['loyalty-members'] });
    queryClient.invalidateQueries({ queryKey: ['loyalty-stats'] });
    queryClient.invalidateQueries({ queryKey: ['loyalty-ledger'] });
    onChanged?.();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Loyalty Members</CardTitle>
            <CardDescription>
              {isLoading ? 'Loading members…' : `${members.length} member${members.length === 1 ? '' : 's'} loaded`}
              {debouncedSearch ? ` matching “${debouncedSearch}”` : ''}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search name or phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="outline" onClick={exportMembers} disabled={exporting}>
              {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
              Export CSV
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          </div>
        ) : isError ? (
          <p className="py-8 text-center text-sm text-red-600">
            {(error && error.message) || 'Members could not be loaded.'}
          </p>
        ) : members.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p className="text-lg font-semibold mb-2">
              {debouncedSearch ? 'No members match that search' : 'No members yet'}
            </p>
            <p className="text-sm">
              {debouncedSearch
                ? 'Try a different name or phone number'
                : 'Members appear here once customers start earning points'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {members.map((member) => (
              <Card key={member.id} className="border-2">
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex-1 min-w-[240px]">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-11 h-11 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center text-white font-bold">
                          {member.customer_name?.charAt(0).toUpperCase() || 'C'}
                        </div>
                        <div>
                          <p className="font-semibold">{member.customer_name || 'Unknown'}</p>
                          <p className="text-sm text-gray-600">{member.customer_phone}</p>
                        </div>
                        {tierEnabled && member.current_tier && (
                          <Badge className={tierBadgeClass(member.current_tier)}>{member.current_tier}</Badge>
                        )}
                        {member.reserved_points > 0 && (
                          <Badge variant="outline" className="text-amber-700 border-amber-300">
                            {member.reserved_points} on hold
                          </Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                        <div>
                          <p className="text-gray-600">Balance</p>
                          <p className="font-bold text-purple-600">{member.total_points}</p>
                        </div>
                        <div>
                          <p className="text-gray-600">Lifetime</p>
                          <p className="font-bold">{member.lifetime_points}</p>
                        </div>
                        <div>
                          <p className="text-gray-600">Redeemed</p>
                          <p className="font-bold">{member.points_redeemed}</p>
                        </div>
                        <div>
                          <p className="text-gray-600">Orders</p>
                          <p className="font-bold">{member.total_orders}</p>
                        </div>
                        <div>
                          <p className="text-gray-600">Spent</p>
                          <p className="font-bold">{currency} {Math.round(member.total_spent || 0)}</p>
                        </div>
                      </div>
                    </div>

                    <Button variant="outline" size="sm" onClick={() => setAdjusting(member)}>
                      <SlidersHorizontal className="w-3 h-3 mr-2" />
                      Adjust points
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}

            <div className="flex justify-center pt-2">
              {hasNextPage ? (
                <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  {isFetchingNextPage ? 'Loading…' : 'Load more members'}
                </Button>
              ) : (
                <p className="text-xs text-gray-500">
                  {isFetching ? 'Refreshing…' : 'All matching members are shown'}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <AdjustPointsDialog
        open={!!adjusting}
        member={adjusting}
        onOpenChange={(open) => { if (!open) setAdjusting(null); }}
        vendorId={vendorId}
        onDone={afterAdjust}
      />
    </Card>
  );
}