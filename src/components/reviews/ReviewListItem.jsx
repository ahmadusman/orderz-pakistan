import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Stars } from './StarRating';
import ReviewReplyBox from './ReviewReplyBox';
import ReportReviewDialog from './ReportReviewDialog';
import { Flag, ChevronDown, ChevronUp } from 'lucide-react';

export default function ReviewListItem({ review, user, templates, onChanged }) {
  const [open, setOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const replied = !!review.reply?.text;
  const date = new Date(review.created_date).toLocaleDateString();

  const report = async (reason, note) => {
    try {
      await base44.entities.Review.update(review.id, {
        is_reported: true, report_reason: reason, report_note: note,
        reported_at: new Date().toISOString(), reported_by_id: user.id,
      });
      toast.success('Reported for admin review.');
      setReportOpen(false);
      onChanged();
    } catch { toast.error('Could not report.'); }
  };

  return (
    <div className={`bg-white rounded-xl border p-4 ${review.is_reported ? 'border-amber-200 bg-amber-50/30' : 'border-gray-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Stars value={review.rating} size={15} />
            <span className="text-sm font-semibold text-gray-900 truncate">{review.customer_name || 'Customer'}</span>
            {review.order_number && <span className="text-xs text-gray-400">#{review.order_number}</span>}
            <span className="text-xs text-gray-400">{date}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded ${replied ? 'bg-gray-100 text-gray-500' : 'bg-blue-50 text-blue-600'}`}>{replied ? 'Replied' : 'Unreplied'}</span>
            {review.is_reported && <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Reported</span>}
          </div>
          {review.comment && <p className="text-sm text-gray-600 mt-1.5 line-clamp-2">{review.comment}</p>}
          {review.item_ratings?.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
              {review.item_ratings.map((ir, i) => (
                <span key={i} className="text-xs text-gray-500 inline-flex items-center gap-1">{ir.name} <Stars value={ir.rating} size={11} /></span>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!review.is_reported && (
            <button onClick={() => setReportOpen(true)} className="text-xs text-gray-400 hover:text-gray-600 inline-flex items-center gap-1"><Flag className="w-3.5 h-3.5" /> Report</button>
          )}
          <button onClick={() => setOpen((o) => !o)} className="text-xs text-blue-600 inline-flex items-center gap-1">
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />} {replied ? 'View' : 'Reply'}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          {review.comment && <p className="text-sm text-gray-700 mb-2">{review.comment}</p>}
          {replied && (
            <div className="mb-2 rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-400 mb-1">Your reply {review.reply?.is_edited && <span className="italic">(edited)</span>}</p>
              <p className="text-sm text-gray-700">{review.reply.text}</p>
            </div>
          )}
          <ReviewReplyBox review={review} user={user} templates={templates} onReplied={onChanged} />
        </div>
      )}
      <ReportReviewDialog open={reportOpen} onClose={() => setReportOpen(false)} onConfirm={report} />
    </div>
  );
}