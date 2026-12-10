import React from 'react';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LayoutDashboard, ExternalLink, Hand, Loader2, GitBranch } from 'lucide-react';
import { familySharesLoyalty } from '@/lib/storeFamilies';

// ONE cloned store family: the main store with its clones nested underneath.
// Every row is an INDEPENDENT store — separate menu, orders and money — listed
// together only because one was cloned from another.
export default function ClonedStoreFamilyCard({ family, onShare, sharing }) {
  const { main, clones } = family;
  const pooled = familySharesLoyalty(family);

  const accessDashboard = (profile) => {
    localStorage.setItem('admin_viewing_as', profile.vendor_id);
    localStorage.setItem('admin_viewing_as_name', profile.vendor_store_name || 'Store');
    if (profile.claim_status === 'unclaimed') {
      localStorage.setItem('admin_viewing_unclaimed_profile', profile.id);
    } else {
      localStorage.removeItem('admin_viewing_unclaimed_profile');
    }
    window.location.href = createPageUrl('VendorDashboard');
  };

  const openClaimLink = async (profile) => {
    try {
      const creds = await base44.entities.VendorPaymentCredentials.filter({ vendor_id: profile.vendor_id });
      const token = creds[0]?.claim_token;
      if (!token) {
        toast.error('No claim token found for this listing.');
        return;
      }
      window.open(`${window.location.origin}/ClaimRestaurant?token=${token}`, '_blank', 'noopener');
    } catch (e) {
      toast.error(`Could not load claim link: ${e.message || e}`);
    }
  };

  const row = (profile, isMain) => (
    <div
      key={profile.id || profile.vendor_id}
      className={`flex flex-col gap-2 rounded-lg border border-gray-100 bg-white p-3 sm:flex-row sm:items-center sm:justify-between ${
        isMain ? '' : 'sm:ml-6'
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {!isMain && <GitBranch className="w-3.5 h-3.5 shrink-0 text-gray-300" />}
          <p className="truncate text-sm font-medium text-gray-800">
            {profile.vendor_store_name || profile.vendor_id}
          </p>
          {isMain && <Badge variant="outline" className="text-[10px]">Main store</Badge>}
          <Badge
            className={
              profile.claim_status === 'claimed'
                ? 'bg-green-500 text-white text-[10px]'
                : profile.claim_status === 'pending'
                  ? 'bg-amber-500 text-white text-[10px]'
                  : 'bg-gray-400 text-white text-[10px]'
            }
          >
            {profile.claim_status || 'claimed'}
          </Badge>
          {profile.group_id && (
            <Badge variant="outline" className="text-[10px] text-teal-700 border-teal-200">
              loyalty shared
            </Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-gray-400">
          {profile.vendor_location?.address || 'No address set'}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => accessDashboard(profile)}>
          <LayoutDashboard className="w-3.5 h-3.5" /> Access Dashboard
        </Button>
        <a
          href={`${window.location.origin}/WebMenu?slug=${profile.vendor_slug}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Button size="sm" variant="outline">
            <ExternalLink className="w-3.5 h-3.5" /> Preview
          </Button>
        </a>
        {profile.claim_status !== 'claimed' && (
          <Button size="sm" variant="outline" onClick={() => openClaimLink(profile)}>
            <Hand className="w-3.5 h-3.5" /> Claim Link
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-gray-800">
            {main?.vendor_store_name || family.family_id}
          </p>
          <p className="text-xs text-gray-500">
            {clones.length === 0
              ? 'No clones recorded yet.'
              : `${clones.length} cloned ${clones.length === 1 ? 'store' : 'stores'} in this family`}
          </p>
        </div>
        <Button
          size="sm"
          variant={pooled ? 'outline' : 'default'}
          className={pooled ? '' : 'bg-teal-600 hover:bg-teal-700'}
          disabled={pooled || sharing || clones.length === 0}
          onClick={() => onShare(family)}
        >
          {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          {pooled ? 'Loyalty & gift cards shared' : 'Share loyalty & gift cards across this family'}
        </Button>
      </div>

      <div className="space-y-2">
        {main && row(main, true)}
        {clones.map((clone) => row(clone, false))}
      </div>
    </div>
  );
}