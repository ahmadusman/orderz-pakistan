import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { Star } from 'lucide-react';

// Performance band, card 6 — Reviews: the review inbox collapsed to a summary
// row. 40px star chip, "Reviews" with the average appended at 20px/700 and
// "average" muted, counts beneath, one Reply button into the inbox. Renders
// nothing when there are no reviews yet (the grid reflows).
export default function ReviewAnalyticsCard({ user, navigate, className }) {
  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews-dashboard', user?.id],
    queryFn: () => base44.entities.Review.filter({ vendor_id: user.id }, '-created_date', 200),
    enabled: !!user?.id, staleTime: 60 * 1000, ...visibilityPollOptions(120 * 1000),
  });
  if (!reviews.length) return null;
  const avg = reviews.reduce((s, r) => s + (r.rating || 0), 0) / reviews.length;
  const unreplied = reviews.filter((r) => !r.reply?.text).length;
  return (
    <div className={`vd-card flex items-center gap-3.5 px-5 py-[18px] ${className || ''}`}>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-vd-control bg-vd-warnChip">
        <Star className="h-5 w-5 text-vd-warnChipText" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="vd-h3">
          Reviews <span className="text-[20px] font-bold leading-none text-vd-text">{avg.toFixed(1)}</span>{' '}
          <span className="text-[13px] font-normal text-vd-meta">average</span>
        </h3>
        <p className="mt-0.5 text-xs text-vd-meta">
          {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'} · {unreplied} unreplied
        </p>
      </div>
      <button
        onClick={() => navigate(createPageUrl('Reviews'))}
        className="h-9 shrink-0 rounded-vd-control bg-vd-accent px-3.5 text-[13px] font-semibold text-white transition hover:opacity-90"
      >
        Reply
      </button>
    </div>
  );
}