import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

// The store's GROUP templates (one set shared by every store in the group).
// Reads and writes go through manageVendorTemplate, which resolves the group
// server-side from the caller's own profile — the client never picks the scope.
export default function useVendorTemplates(vendorId) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['vendor-templates', vendorId],
    queryFn: async () => (await base44.functions.invoke('manageVendorTemplate', { action: 'list' })).data,
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  const call = async (payload) => {
    const res = await base44.functions.invoke('manageVendorTemplate', payload);
    if (res.data?.error) throw new Error(res.data.error);
    queryClient.invalidateQueries({ queryKey: ['vendor-templates'] });
    return res.data;
  };

  return {
    templates: data?.templates || [],
    schedules: data?.schedules || [],
    isGrouped: !!data?.is_grouped,
    isLoading,
    call,
  };
}