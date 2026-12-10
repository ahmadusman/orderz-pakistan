import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { Wallet, ShieldCheck } from 'lucide-react';
import PendingPaymentRow from '@/components/pendingPayments/PendingPaymentRow';

// PENDING PAYMENTS — every order the customer says they paid by transfer
// (bank transfer / Raast / JazzCash / EasyPaisa) and nobody has checked yet.
//
// These orders are real orders, but not money: nothing on the platform can see
// the vendor's bank account, so the vendor confirms each one here. Until then
// the order is not workable and never reaches the kitchen.
export default function PendingPayments() {
  const qc = useQueryClient();
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['pending-manual-payments', user?.id],
    queryFn: () => base44.entities.Order.filter(
      { vendor_id: user.id, payment_status: 'awaiting_verification' },
      { sort: 'created_date', limit: 100 }
    ),
    enabled: !!user?.id,
    staleTime: 15 * 1000,
    ...visibilityPollOptions(60 * 1000),
  });

  const { data: profile } = useQuery({
    queryKey: ['pending-payments-profile', user?.id],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      return (rows?.items || rows || [])[0] || null;
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  const list = Array.isArray(orders) ? orders : orders?.items || [];
  const currency = profile?.vendor_currency || '';
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['pending-manual-payments', user?.id] });
    qc.invalidateQueries({ queryKey: ['vendor-nav-counts', user?.id] });
  };

  if (resolvingVendor || isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-10 h-10 rounded-full border-4 border-vd-accent border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-vd-ink flex items-center gap-2">
          <Wallet className="h-5 w-5" />
          Pending Payments
          {list.length > 0 && (
            <span className="rounded-full bg-vd-accentSoft text-vd-accentText px-2 py-0.5 text-xs font-bold">
              {list.length}
            </span>
          )}
        </h1>
        <p className="text-sm text-vd-meta mt-1">
          Customers who paid you by bank transfer, Raast, JazzCash or EasyPaisa. Check your account
          for the order number, then confirm it here — the order only reaches your kitchen once you do.
        </p>
      </div>

      {list.length === 0 ? (
        <div className="rounded-vd-card border border-vd-line bg-vd-card p-8 text-center space-y-2">
          <ShieldCheck className="h-6 w-6 mx-auto text-vd-meta" />
          <p className="text-sm font-medium text-vd-ink">Nothing to verify</p>
          <p className="text-xs text-vd-meta">
            New transfer orders appear here as soon as the customer marks the payment as sent.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((order) => (
            <PendingPaymentRow
              key={order.id}
              order={order}
              currency={currency}
              onDone={refresh}
            />
          ))}
        </div>
      )}
    </div>
  );
}