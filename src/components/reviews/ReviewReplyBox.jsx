import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Wand2, Send } from 'lucide-react';

const EDIT_WINDOW_MS = 15 * 60 * 1000;

// Inline reply box. Replies are editable for 15 minutes after sending, then
// locked (with an "edited" marker). AI draft-assist lands a suggested reply in
// the box — labelled a draft, never auto-sent — for the vendor to edit and send.
export default function ReviewReplyBox({ review, user, templates, onReplied }) {
  const existing = review.reply?.text;
  const [text, setText] = useState(existing || '');
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const sentAt = review.reply?.sent_at ? new Date(review.reply.sent_at).getTime() : 0;
  const canEdit = !existing || (sentAt && Date.now() - sentAt < EDIT_WINDOW_MS);
  const locked = !!existing && !canEdit;

  const applyTemplate = (id) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    const firstName = (review.customer_name || 'there').split(' ')[0];
    const item = review.item_ratings?.[0]?.name || (review.order_number ? `order #${review.order_number}` : 'your order');
    setText((t.body || '').replaceAll('{{customer_name}}', firstName).replaceAll('{{item}}', item));
  };

  const aiDraft = async () => {
    setDrafting(true);
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt: `A customer left a ${review.rating}-star review for a restaurant. Write a short, warm, professional reply from the owner.${review.comment ? ` Review: "${review.comment}".` : ''} Customer name: ${review.customer_name || 'the customer'}. Address them by first name. Under 60 words. Sound human, not templated.${review.rating <= 2 ? ' Acknowledge the problem without over-promising.' : ''}`,
        response_json_schema: { type: 'object', properties: { reply: { type: 'string' } } },
      });
      setText(res.reply || '');
      toast.success('Draft ready — review and edit before sending.');
    } catch { toast.error('Could not generate a draft.'); }
    setDrafting(false);
  };

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      const now = new Date().toISOString();
      const patch = existing
        ? { reply: { ...review.reply, text: text.trim(), edited_at: now, is_edited: true } }
        : { reply: { text: text.trim(), sent_at: now, sent_by_id: user.id, sent_by_name: user.full_name || user.vendor_store_name, is_edited: false }, status: 'read' };
      await base44.entities.Review.update(review.id, patch);
      toast.success(existing ? 'Reply updated.' : 'Reply posted.');
      onReplied();
    } catch { toast.error('Could not send reply.'); }
    setSending(false);
  };

  return (
    <div className="space-y-2">
      {templates.length > 0 && !locked && (
        <Select onValueChange={applyTemplate}>
          <SelectTrigger className="h-8 text-xs w-full"><SelectValue placeholder="Insert a saved template…" /></SelectTrigger>
          <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
        </Select>
      )}
      <Textarea value={text} onChange={(e) => setText(e.target.value)} disabled={locked} rows={3} placeholder="Write a reply…" />
      {locked ? (
        <p className="text-xs text-gray-400">Replies lock 15 minutes after sending. {review.reply?.is_edited && <span className="italic">(edited)</span>}</p>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="sm" onClick={aiDraft} disabled={drafting} className="text-xs">
            <Wand2 className="w-3.5 h-3.5 mr-1" /> {drafting ? 'Drafting…' : 'AI draft'}
          </Button>
          <div className="flex items-center gap-2">
            {existing && sentAt && <span className="text-xs text-gray-400">Editable for {Math.max(0, Math.ceil((EDIT_WINDOW_MS - (Date.now() - sentAt)) / 60000))} min</span>}
            <Button size="sm" onClick={send} disabled={sending || !text.trim()} className="text-xs"><Send className="w-3.5 h-3.5 mr-1" /> {existing ? 'Update' : 'Reply'}</Button>
          </div>
        </div>
      )}
    </div>
  );
}