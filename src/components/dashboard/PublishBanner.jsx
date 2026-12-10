import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, ChevronRight } from 'lucide-react';
import { createPageUrl } from '@/utils';
import DashboardBanner from './DashboardBanner';

// "Preview Only" banner shown while the store is not yet published. Same
// query and publish handler as before; the readiness checklist is
// progressive disclosure INSIDE the single banner shape:
//   - items still needed → summary ("N items still needed") + chevron that
//     expands the unmet requirements, each with its fix link
//   - everything ready → ready state, no chevron, no list
// The publish action stays at the right and is disabled until both
// requirements are met.
export default function PublishBanner({ user, categories, menuItems }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ['vendor-profile-publish', user?.id],
    queryFn: async () => {
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      return profiles[0] || null;
    },
    enabled: !!user?.id,
    staleTime: 30 * 1000,
  });

  if (!profile || profile.is_preview_mode === false) return null;

  const hasMenu = menuItems && menuItems.length > 0;
  const hasStoreName = !!user?.vendor_store_name;

  const requirements = [
    { id: 'name', done: hasStoreName, label: 'Set your store name', fix: 'Store settings', page: 'StoreSettings' },
    { id: 'menu', done: hasMenu, label: 'Add at least one menu item', fix: 'Add items', page: 'MenuManagement' },
  ];
  const missing = requirements.filter(r => !r.done);

  const handlePublish = async () => {
    setError('');
    setPublishing(true);
    try {
      await base44.entities.PublicVendorProfile.update(profile.id, { is_preview_mode: false });
      queryClient.invalidateQueries({ queryKey: ['vendor-profile-publish'] });
      queryClient.invalidateQueries({ queryKey: ['public-menu'] });
    } catch (err) {
      setError(err?.message || 'Could not publish. Please try again.');
    } finally {
      setPublishing(false);
    }
  };

  const summary = error
    ? error
    : missing.length > 0
      ? `Your menu isn't live yet — ${missing.length} ${missing.length === 1 ? 'item is' : 'items are'} still needed`
      : 'Everything is ready — your menu can go live now.';

  const details = missing.map(r => (
    <div key={r.id} className="flex items-center gap-2 text-xs">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span>{r.label}</span>
      <button
        type="button"
        onClick={() => navigate(createPageUrl(r.page))}
        className="ml-auto inline-flex items-center gap-0.5 font-semibold hover:underline"
      >
        {r.fix} <ChevronRight className="w-3 h-3" />
      </button>
    </div>
  ));

  return (
    <DashboardBanner
      variant="warn"
      icon={Eye}
      expandable={missing.length > 0}
      expanded={expanded}
      onToggle={() => setExpanded(e => !e)}
      details={details}
      action={{
        label: publishing ? 'Publishing…' : 'Publish & Go Live',
        onClick: handlePublish,
        disabled: publishing || missing.length > 0,
      }}
    >
      {summary}
    </DashboardBanner>
  );
}