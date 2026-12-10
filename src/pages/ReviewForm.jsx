import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { StarInput } from '@/components/reviews/StarRating';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle2, Star } from 'lucide-react';

// Public review form. Reached via /ReviewForm?order=<id> from the review-request
// message or the order-status page. The form is tied to a real order (no
// unattached reviews) and blocked from resubmission once reviewed.
export default function ReviewForm() {
  const [ctx, setCtx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [itemRatings, setItemRatings] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const orderId = new URLSearchParams(window.location.search).get('order');

  useEffect(() => {
    if (!orderId) { setError('No order specified.'); setLoading(false); return; }
    base44.functions.invoke('submitReview', { action: 'getContext', order_id: orderId })
      .then((res) => setCtx(res.data))
      .catch(() => setError('Could not load this order.'))
      .finally(() => setLoading(false));
  }, [orderId]);

  const submit = async () => {
    if (!rating) return;
    setSubmitting(true);
    try {
      const item_ratings = (ctx.items || []).map((i) => ({ name: i.name, rating: itemRatings[i.name] })).filter((r) => r.rating);
      await base44.functions.invoke('submitReview', { action: 'submit', order_id: orderId, rating, comment, item_ratings });
      setDone(true);
    } catch (e) { setError(e.response?.data?.error || 'Could not submit review.'); }
    setSubmitting(false);
  };

  if (loading) return <Shell><div className="w-8 h-8 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin" /></Shell>;
  if (error) return <Shell><p className="text-sm text-gray-500">{error}</p></Shell>;
  if (done) return <Shell><div className="text-center"><CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" /><p className="font-semibold text-gray-900">Thanks for your review!</p><p className="text-sm text-gray-500">We appreciate your feedback.</p></div></Shell>;
  if (ctx?.already_reviewed) return <Shell><p className="text-sm text-gray-500">You've already reviewed this order. Thanks!</p></Shell>;
  if (ctx?.opted_out) return <Shell><p className="text-sm text-gray-500">You've opted out of review requests.</p></Shell>;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 w-full max-w-md">
        <div className="flex items-center gap-2 mb-1"><Star className="w-5 h-5 text-amber-500" /><h1 className="text-lg font-bold text-gray-900">Rate your order</h1></div>
        <p className="text-sm text-gray-500">{ctx?.vendor_store_name} · #{ctx?.order_number}</p>
        <div className="mt-4"><p className="text-sm font-medium text-gray-700 mb-2">Your rating *</p><StarInput value={rating} onChange={setRating} /></div>
        {ctx?.items?.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium text-gray-700">Rate your items (optional)</p>
            {ctx.items.map((it, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-sm text-gray-600 truncate">{it.name}</span>
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setItemRatings((s) => ({ ...s, [it.name]: n === s[it.name] ? 0 : n }))} className="p-0.5" aria-label={`${n} stars`}>
                      <span className={`block w-4 h-4 rounded-full ${n <= (itemRatings[it.name] || 0) ? 'bg-amber-400' : 'bg-gray-200'}`} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4"><p className="text-sm font-medium text-gray-700 mb-2">Comment (optional)</p><Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} placeholder="Tell us about your experience…" /></div>
        <Button className="w-full mt-5" disabled={!rating || submitting} onClick={submit}>{submitting ? 'Submitting…' : 'Submit review'}</Button>
      </div>
    </div>
  );
}

function Shell({ children }) {
  return <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">{children}</div>;
}