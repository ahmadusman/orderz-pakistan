import { confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
// DiscountManager — collapsed to a summary strip (operate band, left column).
// Create stays one tap away ("New code"); the full manager — list, activate
// toggles, delete, view-all — opens from the Manage button as a dialog.
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Switch } from '@/components/ui/switch';
import { Tag, Plus, Trash2, ArrowRight, Percent, DollarSign, Settings2 } from 'lucide-react';
import CouponDialog from '@/components/menu/CouponDialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export default function DiscountManager({ user }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currency = user.vendor_currency || 'PKR';
  const [manageOpen, setManageOpen] = useState(false);

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ['dashboard-coupons', user.id],
    queryFn: () => base44.entities.Coupon.filter({ vendor_id: user.id }, '-created_date'),
    enabled: !!user.id,
    staleTime: 60 * 1000,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }) => base44.entities.Coupon.update(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Coupon.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
    },
  });

  const activeCount = coupons.filter(c => {
    const expired = c.valid_until && new Date(c.valid_until) < new Date();
    const limitReached = c.usage_limit && (c.usage_count || 0) >= c.usage_limit;
    return c.is_active && !expired && !limitReached;
  }).length;

  // The full manager body — unchanged from the old inline widget.
  const listBody = isLoading ? (
    <div className="space-y-2">
      {[1, 2, 3].map(i => (
        <div key={i} className="h-14 bg-vd-muted rounded-vd-card animate-pulse" />
      ))}
    </div>
  ) : coupons.length === 0 ? (
    <div className="text-center py-8">
      <Tag className="w-10 h-10 mx-auto mb-2 text-vd-border" />
      <p className="text-sm font-medium text-vd-body mb-1">No promo codes yet</p>
      <p className="text-xs text-vd-meta mb-3">Create discount codes customers can use at checkout</p>
      <CouponDialog vendorId={user.id}>
        <button className="text-xs font-medium text-vd-accent hover:underline">
          Create your first promo code →
        </button>
      </CouponDialog>
    </div>
  ) : (
    <>
      <div className="space-y-2">
        {coupons.slice(0, 5).map(coupon => {
          const isExpired = coupon.valid_until && new Date(coupon.valid_until) < new Date();
          const isLimitReached = coupon.usage_limit && (coupon.usage_count || 0) >= coupon.usage_limit;
          const isActive = coupon.is_active && !isExpired && !isLimitReached;

          return (
            <div
              key={coupon.id}
              className={`flex items-center justify-between p-3 rounded-vd-control border border-l-4 transition ${
                isActive
                  ? 'bg-vd-card border-vd-border border-l-vd-accent'
                  : 'bg-vd-muted border-vd-border border-l-vd-divider'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-vd-control flex items-center justify-center shrink-0 ${isActive ? 'bg-vd-accentSoft' : 'bg-vd-muted'}`}>
                  {coupon.discount_type === 'percentage'
                    ? <Percent className={`w-4 h-4 ${isActive ? 'text-vd-accentText' : 'text-vd-meta'}`} />
                    : <DollarSign className={`w-4 h-4 ${isActive ? 'text-vd-accentText' : 'text-vd-meta'}`} />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-vd-text font-mono text-sm truncate">{coupon.code}</p>
                    <span className="text-xs font-medium text-vd-meta shrink-0">
                      {coupon.discount_type === 'percentage'
                        ? `${coupon.discount_value}% OFF`
                        : `${currency} ${coupon.discount_value} OFF`}
                    </span>
                  </div>
                  <p className="text-xs text-vd-meta truncate">
                    {coupon.usage_count || 0} used{coupon.usage_limit ? ` / ${coupon.usage_limit}` : ''}
                    {isExpired ? ' · Expired' : isLimitReached ? ' · Limit reached' : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Switch
                  checked={coupon.is_active}
                  onCheckedChange={(checked) => toggleMutation.mutate({ id: coupon.id, is_active: checked })}
                />
                <button
                  onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: `Delete ${coupon.code}?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteMutation.mutate(coupon.id); }}
                  className="w-7 h-7 rounded-vd-control flex items-center justify-center text-vd-meta hover:text-vd-dangerChipText hover:bg-vd-dangerChip transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {coupons.length > 5 && (
        <button
          onClick={() => navigate(createPageUrl('CouponManagement'))}
          className="w-full mt-3 flex items-center justify-center gap-1.5 text-xs font-medium text-vd-meta hover:text-vd-body py-2 transition"
        >
          View all {coupons.length} codes
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </>
  );

  return (
    <div className="vd-card flex items-center gap-4 px-5 py-[18px]">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-vd-control bg-vd-muted">
        <Tag className="h-[18px] w-[18px] text-vd-meta" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="vd-h2">
          Discount codes <span className="text-vd-meta">· {coupons.length} codes · {activeCount} active</span>
        </p>
        <p className="mt-0.5 truncate text-[13px] text-vd-meta">
          {coupons.length === 0
            ? 'No promo codes yet. Create discount codes customers can use at checkout.'
            : 'Promo codes customers can apply at checkout.'}
        </p>
      </div>
      <CouponDialog vendorId={user.id}>
        <button className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-vd-control bg-vd-accent px-3.5 text-[13px] font-semibold text-white transition hover:opacity-90">
          <Plus className="h-3.5 w-3.5" /> New code
        </button>
      </CouponDialog>
      <button
        onClick={() => setManageOpen(true)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-vd-control border border-vd-border px-3 text-[13px] font-semibold text-vd-body transition hover:border-vd-accent"
      >
        <Settings2 className="h-3.5 w-3.5" /> Manage
      </button>

      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="vd-h2">
            Discount codes <span className="text-vd-meta">· {coupons.length} codes · {activeCount} active</span>
          </DialogTitle>
          <div className="mb-3 flex justify-end">
            <CouponDialog vendorId={user.id}>
              <button className="inline-flex h-8 items-center gap-1.5 rounded-vd-control bg-vd-accent px-3 text-xs font-semibold text-white transition hover:opacity-90">
                <Plus className="h-3.5 w-3.5" /> New code
              </button>
            </CouponDialog>
          </div>
          {listBody}
        </DialogContent>
      </Dialog>
    </div>
  );
}