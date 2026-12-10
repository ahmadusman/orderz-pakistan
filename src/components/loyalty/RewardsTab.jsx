import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Edit2, Gift, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import RewardDialog from '@/components/loyalty/RewardDialog';

/**
 * Reward usage, as the vendor needs it: how many times each reward has actually
 * been redeemed, against its own cap. `usage_limit` null = unlimited; a numeric
 * cap is enforced by the server on every commit (loyaltyReservation.ts).
 */
function usageOf(reward) {
  const used = Number(reward?.usage_count) || 0;
  const cap = reward?.usage_limit === null || reward?.usage_limit === undefined
    ? null
    : Number(reward.usage_limit);
  return { used, cap, remaining: cap === null ? null : Math.max(0, cap - used) };
}

export default function RewardsTab({ vendorId, currency, canEdit = true, primaryName = '' }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const queryClient = useQueryClient();

  // Read through the function, which resolves the POOLING SCOPE: a grouped
  // member sees the group's ONE catalog, a standalone store its own (identical
  // to before). `canEdit` is decided by the server role, never by this screen.
  const { data: rewards = [] } = useQuery({
    queryKey: ['loyalty-rewards', vendorId],
    queryFn: async () => {
      const res = await base44.functions.invoke('manageLoyaltyAdmin', {
        action: 'rewards',
        vendor_id: vendorId,
      });
      return res?.data?.rewards || [];
    },
    enabled: !!vendorId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['menu-items-loyalty', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId, is_available: true }),
    enabled: !!vendorId,
    staleTime: 10 * 60 * 1000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['loyalty-rewards'] });

  // Writes go through the function too: it stamps the group scope and refuses a
  // non-primary member with a 403, so the catalog cannot be changed from here.
  const createReward = useMutation({
    mutationFn: (data) => base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'save_reward',
      vendor_id: vendorId,
      reward: data,
    }),
    onSuccess: () => {
      refresh();
      setDialogOpen(false);
      setEditing(null);
      toast.success('Reward created!');
    },
    onError: (error) => toast.error(error.message),
  });

  const updateReward = useMutation({
    mutationFn: ({ id, data }) => base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'save_reward',
      vendor_id: vendorId,
      reward_id: id,
      reward: data,
    }),
    onSuccess: () => {
      refresh();
      setDialogOpen(false);
      setEditing(null);
      toast.success('Reward updated!');
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteReward = useMutation({
    mutationFn: (id) => base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'delete_reward',
      vendor_id: vendorId,
      reward_id: id,
    }),
    onSuccess: () => { refresh(); toast.success('Reward deleted!'); },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Rewards Catalog</CardTitle>
            <CardDescription>
              {canEdit
                ? 'Create rewards customers can redeem with points'
                : `Managed by your restaurant group (${primaryName || 'the group owner'}) — shared with every store in the group.`}
            </CardDescription>
          </div>
          {canEdit && (
            <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Add Reward
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {rewards.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <Gift className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p className="text-lg font-semibold mb-2">No rewards yet</p>
            <p className="text-sm">Create your first reward to get started</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {rewards.map((reward) => {
              const usage = usageOf(reward);
              const soldOut = usage.cap !== null && usage.remaining === 0;
              return (
                <Card key={reward.id} className="border-2 border-purple-200">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{reward.reward_name}</CardTitle>
                        <CardDescription>{reward.reward_description}</CardDescription>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge className={reward.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                          {reward.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        {soldOut && <Badge variant="destructive">Limit reached</Badge>}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                      <span className="text-sm font-semibold">Points Required:</span>
                      <span className="text-lg font-bold text-purple-600">{reward.points_required}</span>
                    </div>

                    <div className="space-y-2 text-sm">
                      <p><strong>Type:</strong> {reward.reward_type.replace('_', ' ').toUpperCase()}</p>
                      {reward.reward_type.includes('discount') && (
                        <p>
                          <strong>Value:</strong>{' '}
                          {reward.reward_type === 'discount_percentage'
                            ? `${reward.reward_value}%`
                            : `${currency} ${reward.reward_value}`}
                        </p>
                      )}
                      {reward.minimum_order_amount > 0 && (
                        <p><strong>Min Order:</strong> {currency} {reward.minimum_order_amount}</p>
                      )}
                      <p>
                        <strong>Redeemed:</strong> {usage.used}
                        {usage.cap === null ? (
                          <span className="text-gray-500"> · no limit</span>
                        ) : (
                          <span className="text-gray-500"> of {usage.cap}</span>
                        )}
                      </p>
                      {usage.remaining !== null && (
                        <p className="text-xs text-gray-500">
                          {usage.remaining} redemption{usage.remaining === 1 ? '' : 's'} left
                        </p>
                      )}
                    </div>

                    {canEdit ? (
                      <div className="flex gap-2 pt-3 border-t">
                        <Button size="sm" variant="outline" onClick={() => { setEditing(reward); setDialogOpen(true); }}>
                          <Edit2 className="w-3 h-3 mr-2" />
                          Edit
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => deleteReward.mutate(reward.id)}>
                          <Trash2 className="w-3 h-3 mr-2" />
                          Delete
                        </Button>
                      </div>
                    ) : (
                      <p className="pt-3 border-t text-xs text-gray-500">
                        Read-only — the group's primary store manages this catalog.
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </CardContent>

      <RewardDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        reward={editing}
        currency={currency}
        menuItems={menuItems}
        onSave={(data) => {
          if (editing) updateReward.mutate({ id: editing.id, data });
          else createReward.mutate({ ...data, vendor_id: vendorId });
        }}
      />
    </Card>
  );
}