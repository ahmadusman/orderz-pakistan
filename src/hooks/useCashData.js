import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';

// All Cash Management data + mutations go through the cashManagement backend
// function (the single writer for the ledger). The hook keeps the overview
// fresh after every mutation so figures never go stale on screen.

export const cashKey = (vendorId) => ['cash-overview', vendorId];
export const cashLogKey = (vendorId, filters) => ['cash-log', vendorId, filters];

export function useCashOverview(vendorId, enabled = true) {
  return useQuery({
    queryKey: cashKey(vendorId),
    queryFn: async () => {
      const res = await base44.functions.invoke('cashManagement', { action: 'overview' });
      return res.data;
    },
    enabled: !!vendorId && enabled,
    staleTime: 20 * 1000,
    ...visibilityPollOptions(30 * 1000),
  });
}

export function useCashLog(vendorId, filters = {}, enabled = true) {
  return useQuery({
    queryKey: cashLogKey(vendorId, filters),
    queryFn: async () => {
      const res = await base44.functions.invoke('cashManagement', { action: 'log', ...filters });
      return res.data.movements || [];
    },
    enabled: !!vendorId && enabled,
    staleTime: 15 * 1000,
  });
}

// Each mutation is its own hook (rules-of-hooks: useMutation must be called at
// the top level of a hook, not inside a helper function). They share one
// invalidation so the overview + log + dashboard tile refresh together.
export function useCashMutations(vendorId) {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['cash-overview', vendorId] });
    qc.invalidateQueries({ queryKey: ['cash-log'] });
    qc.invalidateQueries({ queryKey: ['dashboard-cash', vendorId] });
  };
  const fn = (action) => (payload) => base44.functions.invoke('cashManagement', { action, ...payload }).then((r) => r.data);

  const saveTill = useMutation({ mutationFn: fn('saveTill'), onSuccess: invalidate });
  const openSession = useMutation({ mutationFn: fn('openSession'), onSuccess: invalidate });
  const recordMovement = useMutation({ mutationFn: fn('recordMovement'), onSuccess: invalidate });
  const closeSession = useMutation({ mutationFn: fn('closeSession'), onSuccess: invalidate });
  const settleRider = useMutation({ mutationFn: fn('settleRider'), onSuccess: invalidate });
  const reverseMovement = useMutation({ mutationFn: fn('reverseMovement'), onSuccess: invalidate });

  return { saveTill, openSession, recordMovement, closeSession, settleRider, reverseMovement };
}