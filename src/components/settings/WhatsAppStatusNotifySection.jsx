import React from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { NOTIFY_STATUSES, STATUS_LABELS, DEFAULT_STATUS_TEMPLATES, notifyList } from '@/lib/whatsappStatusTemplates';

// Which order statuses are announced automatically into the customer's WhatsApp
// chat, and the wording of each. The text is queued by the server (whatsappOutbox)
// and delivered by the restaurant's own WhatsApp bridge.
export default function WhatsAppStatusNotifySection({ notify, templates, onChange }) {
  const enabled = notifyList(notify);
  const text = templates || {};

  const toggle = (status, on) => onChange({
    status_notify: on
      ? [...new Set([...enabled, status])]
      : enabled.filter((value) => value !== status),
  });

  const setText = (status, value) => onChange({
    status_templates: { ...text, [status]: value },
  });

  return (
    <div className="border rounded-lg p-3 space-y-3">
      <div>
        <Label className="text-sm font-semibold">Automatic order updates</Label>
        <p className="text-xs text-gray-500 mt-1">
          Sent into the customer&rsquo;s WhatsApp chat when the order reaches the status. Use{' '}
          <code>{'{order_number}'}</code> and <code>{'{customer_name}'}</code> in the text.
        </p>
      </div>

      {NOTIFY_STATUSES.map((status) => (
        <div key={status} className="space-y-1 border-t pt-2 first:border-t-0 first:pt-0">
          <div className="flex items-center justify-between gap-3">
            <Label className="text-sm">{STATUS_LABELS[status]}</Label>
            <Switch
              checked={enabled.includes(status)}
              onCheckedChange={(value) => toggle(status, value)}
            />
          </div>
          <Textarea
            rows={2}
            className="text-sm"
            disabled={!enabled.includes(status)}
            value={text[status] ?? DEFAULT_STATUS_TEMPLATES[status]}
            onChange={(event) => setText(status, event.target.value)}
          />
        </div>
      ))}
    </div>
  );
}