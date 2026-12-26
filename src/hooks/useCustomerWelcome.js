import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

/**
 * useCustomerWelcome — the signed-in customer's greeting + spendable points.
 *
 * The caller ALREADY resolved the user (useCheckoutPrefill on web, the auth
 * probe in CustomerMenu on mobile), so this hook never calls me() again: it
 * only asks for the loyalty balance. The query key is shared, so every layout
 * on the page (and every menu component) hits the ONE cache entry — the
 * function runs once per menu view, not once per layout.
 *
 * `points` is available_points (total_points minus points held by a checkout
 * that hasn't been placed yet) — never total_points.
 */
export function useCustomerWelcome(vendorId, user) {
  const { data } = useQuery({
    queryKey: ['menu-loyalty', vendorId, user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerLoyaltyView', { vendor_id: vendorId });
      return res.data || null;
    },
    // Guests and vendor-less surfaces make no request at all.
    enabled: !!user && !!vendorId,
    staleTime: 30 * 1000,
  });

  return {
    name: user?.customer_display_name || user?.full_name || '',
    points: data?.available_points ?? 0,
    // Null = the vendor runs no active loyalty program → name only.
    program: data?.program ?? null,
  };
}

export default useCustomerWelcome;