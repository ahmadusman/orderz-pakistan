import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import ReviewsHeader from '@/components/reviews/ReviewsHeader';
import ReviewListItem from '@/components/reviews/ReviewListItem';
import ReviewInsights from '@/components/reviews/ReviewInsights';
import ReviewsSettings from '@/components/reviews/ReviewsSettings';
import { Search, Star } from 'lucide-react';

// Reviews & Ratings inbox. Newest first, unreplied <3★ pinned to the top.
// Filters, search, inline reply, insights, and request settings. Reviews are
// immutable and order-tied; vendors cannot delete them (only report for admin
// review). Plan-gated to All-in-One by the sidebar; lower tiers see the feature
// preview screen instead of this route.
export default function Reviews() {
  const qc = useQueryClient();
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const [period, setPeriod] = useState(() => localStorage.getItem('reviews_period') || 'weekly');
  const [tab, setTab] = useState('inbox');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [replyFilter, setReplyFilter] = useState('all');
  const [query, setQuery] = useState('');

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ['reviews', user?.id],
    queryFn: () => base44.entities.Review.filter({ vendor_id: user.id }, '-created_date', 500),
    enabled: !!user?.id, staleTime: 30 * 1000, ...visibilityPollOptions(60 * 1000),
  });
  const { data: templates = [] } = useQuery({
    queryKey: ['reply-templates', user?.id],
    queryFn: () => base44.entities.ReplyTemplate.filter({ vendor_id: user.id }),
    enabled: !!user?.id,
  });

  const onPeriodChange = (p) => { setPeriod(p); localStorage.setItem('reviews_period', p); };
  const onChanged = () => qc.invalidateQueries({ queryKey: ['reviews', user?.id] });

  const filtered = useMemo(() => {
    let list = reviews.slice();
    if (ratingFilter !== 'all') list = list.filter((r) => r.rating === Number(ratingFilter));
    if (replyFilter === 'unreplied') list = list.filter((r) => !r.reply?.text);
    else if (replyFilter === 'replied') list = list.filter((r) => r.reply?.text);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((r) => (r.comment || '').toLowerCase().includes(q) || (r.customer_name || '').toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      const aPin = !a.reply?.text && a.rating < 3 ? 1 : 0;
      const bPin = !b.reply?.text && b.rating < 3 ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return new Date(b.created_date) - new Date(a.created_date);
    });
    return list;
  }, [reviews, ratingFilter, replyFilter, query]);

  if (resolvingVendor || !user) return <div className="p-6"><div className="h-10 w-10 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin" /></div>;

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-2">
        <Star className="w-5 h-5 text-amber-500" />
        <h1 className="text-xl font-bold text-gray-900">Reviews & Ratings</h1>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="inbox">Inbox</TabsTrigger>
          <TabsTrigger value="insights">Insights</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'inbox' && (
        <>
          <ReviewsHeader reviews={reviews} period={period} onPeriodChange={onPeriodChange} user={user} />
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search comments or customers…" className="pl-8 h-9" />
            </div>
            <Select value={ratingFilter} onValueChange={setRatingFilter}>
              <SelectTrigger className="w-32 h-9"><SelectValue placeholder="Rating" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All ratings</SelectItem>
                {[5, 4, 3, 2, 1].map((n) => <SelectItem key={n} value={String(n)}>{n}★</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={replyFilter} onValueChange={setReplyFilter}>
              <SelectTrigger className="w-36 h-9"><SelectValue placeholder="Reply status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="unreplied">Unreplied</SelectItem>
                <SelectItem value="replied">Replied</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {isLoading ? <div className="h-40 bg-white rounded-xl animate-pulse" /> : filtered.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-400">No reviews match these filters yet.</div>
          ) : (
            <div className="space-y-3">
              {filtered.map((r) => <ReviewListItem key={r.id} review={r} user={user} templates={templates} onChanged={onChanged} />)}
            </div>
          )}
        </>
      )}
      {tab === 'insights' && <ReviewInsights reviews={reviews} />}
      {tab === 'settings' && <ReviewsSettings user={user} />}
    </div>
  );
}