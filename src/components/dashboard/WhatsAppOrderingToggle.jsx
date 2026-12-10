import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import ChannelSwitch from './ChannelSwitch';

// WhatsApp ordering row (inside the Ordering channels card). The setting
// lives on PublicVendorProfile.whatsapp_ordering_enabled — same query and
// mutation as before, restyled from its own card to a channel row.
export default function WhatsAppOrderingToggle({ vendorId }) {
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['vendor-wa-ordering-profile', vendorId],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return rows[0] || null;
    },
    enabled: !!vendorId,
    staleTime: 60 * 1000,
  });

  const enabled = profile?.whatsapp_ordering_enabled ?? true;

  const toggleMutation = useMutation({
    mutationFn: (next) => base44.entities.PublicVendorProfile.update(profile.id, { whatsapp_ordering_enabled: next }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vendor-wa-ordering-profile', vendorId] }),
  });

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-vd-control bg-vd-muted">
        <MessageCircle className="h-4 w-4 text-vd-meta" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-vd-text">WhatsApp ordering</p>
        <p className="truncate text-xs text-vd-meta">
          {isLoading
            ? 'Loading…'
            : enabled
              ? 'Orders redirect customers to your WhatsApp'
              : 'Orders saved to dashboard only'}
        </p>
      </div>
      <ChannelSwitch
        checked={enabled}
        onChange={(checked) => toggleMutation.mutate(checked)}
        disabled={isLoading || toggleMutation.isPending || !profile?.id}
      />
    </div>
  );
}