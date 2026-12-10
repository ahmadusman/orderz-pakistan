import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Loader2, Users, Link2 } from 'lucide-react';
import ClonedStoreFamilyCard from './ClonedStoreFamilyCard';
import LinkToFamilyDialog from './LinkToFamilyDialog';
import { buildStoreFamilies, familyVendorIds } from '@/lib/storeFamilies';

// CLONED STORE FAMILIES — automatic grouping, no manual import.
//
// Families exist because cloneVendor records lineage on the clone
// (cloned_from_vendor_id + store_family_id). Reading the profiles that carry a
// store_family_id is therefore enough to show every family; nothing is merged
// and no Branch rows are involved — each member stays an independent store with
// its own menu. "Link to family" is the one-time backfill for older clones.
export default function ClonedStoreFamilies() {
  const queryClient = useQueryClient();
  const [linkOpen, setLinkOpen] = useState(false);
  const [sharingFamilyId, setSharingFamilyId] = useState(null);

  const { data: familyProfiles = [], isLoading } = useQuery({
    queryKey: ['admin-store-families'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ store_family_id: { $exists: true } }),
    staleTime: 60 * 1000,
  });

  // Loaded only when the backfill dialog is open — it needs every store.
  const { data: allProfiles = [] } = useQuery({
    queryKey: ['admin-all-vendor-profiles'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({}),
    enabled: linkOpen,
    staleTime: 60 * 1000,
  });

  const families = useMemo(() => buildStoreFamilies(familyProfiles || []), [familyProfiles]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-store-families'] });
    queryClient.invalidateQueries({ queryKey: ['admin-all-vendor-profiles'] });
  };

  // Pooling is delegated to the ONE control point for groups: manageRestaurantGroup.
  // The family's main store is passed first so it becomes the group's primary
  // (and so owns the shared loyalty program + reward catalog).
  const shareLoyalty = async (family) => {
    const vendorIds = familyVendorIds(family);
    if (vendorIds.length < 2) return;
    setSharingFamilyId(family.family_id);
    try {
      const res = await base44.functions.invoke('manageRestaurantGroup', {
        action: 'create',
        vendor_ids: vendorIds,
      });
      const data = res?.data ?? {};
      if (data.error) throw new Error(data.error);
      toast.success('Loyalty & gift cards are now shared across this family.');
      refresh();
    } catch (e) {
      toast.error(e.message || 'Could not share loyalty across this family.');
    } finally {
      setSharingFamilyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-gray-800">
            <Users className="w-4 h-4 text-teal-600" /> Cloned Store Families
          </h3>
          <p className="text-sm text-gray-500">
            These are separate stores (each with its own menu), grouped because one was cloned from another.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
          <Link2 className="w-4 h-4" /> Link to family
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : families.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-400">
          No cloned stores yet. Cloning a restaurant records its family automatically.
        </div>
      ) : (
        <div className="space-y-3">
          {families.map((family) => (
            <ClonedStoreFamilyCard
              key={family.family_id}
              family={family}
              onShare={shareLoyalty}
              sharing={sharingFamilyId === family.family_id}
            />
          ))}
        </div>
      )}

      <LinkToFamilyDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        profiles={allProfiles || []}
        onLinked={refresh}
      />
    </div>
  );
}