import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Receipt } from 'lucide-react';
import ProfileOrderRow from '@/components/profile/ProfileOrderRow';

const RECENT_LIMIT = 5;

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

// The customer's own recent orders, read through getCustomerOrders (the only
// customer path to order data — scoped to their account server-side).
export default function ProfileOrderHistorySection({ user }) {
  const navigate = useNavigate();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['profile-order-history', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerOrders', { limit: RECENT_LIMIT });
      return res.data?.orders || [];
    },
    enabled: !!user?.id,
    staleTime: 60 * 1000,
    retry: false,
  });

  const vendorIds = [...new Set(orders.map((o) => o.vendor_id).filter(Boolean))];

  const { data: vendors = {} } = useQuery({
    queryKey: ['profile-order-vendors', vendorIds.join(',')],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: { $in: vendorIds } });
      const map = {};
      (rows || []).forEach((r) => {
        map[r.vendor_id] = { name: r.vendor_store_name, currency: r.vendor_currency };
      });
      return map;
    },
    enabled: vendorIds.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-1.5" style={{ color: 'var(--of-color-text)' }}>
          <Receipt className="w-4 h-4" />
          Order History
        </h2>
        {orders.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => navigate('/CustomerOrderHistory')} className="h-7 text-xs">
            View all orders
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="py-6 flex justify-center">
          <div className="w-6 h-6 border-2 border-slate-200 border-t-slate-500 rounded-full animate-spin" />
        </div>
      ) : orders.length === 0 ? (
        <p className="text-xs mt-2" style={{ color: 'var(--of-color-text-muted)' }}>
          No orders yet — your recent orders will show up here.
        </p>
      ) : (
        <div className="space-y-2 mt-3">
          {orders.slice(0, RECENT_LIMIT).map((order) => (
            <ProfileOrderRow
              key={order.id}
              order={order}
              vendorName={vendors[order.vendor_id]?.name}
              currency={vendors[order.vendor_id]?.currency}
            />
          ))}
        </div>
      )}
    </section>
  );
}