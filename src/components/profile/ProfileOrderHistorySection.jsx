import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Receipt, ChevronDown } from 'lucide-react';
import ProfileOrderRow from '@/components/profile/ProfileOrderRow';

const RECENT_LIMIT = 5;

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

// The customer's recent orders — collapsed by default and only fetched once the
// customer opens the section (getCustomerOrders is their only path to order
// data, scoped to their account server-side).
export default function ProfileOrderHistorySection({ user }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['profile-order-history', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerOrders', { limit: RECENT_LIMIT });
      return res.data?.orders || [];
    },
    enabled: open && !!user?.id,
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
        map[r.vendor_id] = { name: r.vendor_store_name, currency: r.vendor_currency, whatsapp: r.vendor_whatsapp };
      });
      return map;
    },
    enabled: open && vendorIds.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2"
        aria-expanded={open}
      >
        <span className="text-base font-bold flex items-center gap-1.5" style={{ color: 'var(--of-color-text)' }}>
          <Receipt className="w-4 h-4" />
          Order History
        </span>
        <ChevronDown className={`w-5 h-5 transition-transform ${open ? 'rotate-180' : ''}`} style={{ color: 'var(--of-color-text-muted)' }} />
      </button>

      {open && (
        <div className="mt-3">
          {isLoading ? (
            <div className="py-6 flex justify-center">
              <div className="w-6 h-6 border-2 border-slate-200 border-t-slate-500 rounded-full animate-spin" />
            </div>
          ) : orders.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--of-color-text-muted)' }}>
              No orders yet — your recent orders will show up here.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {orders.slice(0, RECENT_LIMIT).map((order) => (
                  <ProfileOrderRow
                    key={order.id}
                    order={order}
                    vendorName={vendors[order.vendor_id]?.name}
                    currency={vendors[order.vendor_id]?.currency}
                    vendorWhatsapp={vendors[order.vendor_id]?.whatsapp}
                  />
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={() => navigate('/CustomerOrderHistory')} className="mt-2 h-7 text-xs">
                View all orders
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}