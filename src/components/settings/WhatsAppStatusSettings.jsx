import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/lib/dialogs';
import { MessageCircle } from 'lucide-react';
import { WHATSAPP_STATUSES, defaultWhatsAppTemplate, fillTemplate } from '@/lib/statusMessages';

const STATUS_LABELS = {
  confirmed: 'Confirmed', preparing: 'Preparing', ready: 'Ready',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};

// Live-preview sample values — the vendor sees exactly what the customer
// would receive, with their own store name and currency woven in.
const SAMPLE_VARS = {
  customer_name: 'Ayesha',
  order_number: '1042',
  total: '1,250.00',
  tracking_url: 'https://track.example/abcd',
};

// Vendor settings for the WhatsApp status-update prompt shown on the Orders
// screen. One record per vendor (WhatsAppStatusConfig): per-status on/off
// toggles plus editable raw template text (Urdu / Roman Urdu welcome).
// Defaults come from the shared push-notification copy — one source of
// customer message text, never two.
export default function WhatsAppStatusSettings({ vendor }) {
  const queryClient = useQueryClient();
  const { data: record, isLoading } = useQuery({
    queryKey: ['whatsapp-status-config', vendor?.id],
    queryFn: () => base44.entities.WhatsAppStatusConfig.filter({ vendor_id: vendor.id }).then((l) => l[0] || null),
    enabled: !!vendor?.id,
  });

  const [statuses, setStatuses] = useState(() =>
    Object.fromEntries(WHATSAPP_STATUSES.map((s) => [s, true])));
  const [templates, setTemplates] = useState(() =>
    Object.fromEntries(WHATSAPP_STATUSES.map((s) => [s, defaultWhatsAppTemplate(s) || ''])));

  useEffect(() => {
    if (!record) return;
    setStatuses((prev) => ({ ...prev, ...(record.statuses || {}) }));
    setTemplates((prev) => {
      const next = { ...prev };
      for (const s of WHATSAPP_STATUSES) {
        if (record.templates?.[s]) next[s] = record.templates[s];
      }
      return next;
    });
  }, [record?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sampleVars = {
    ...SAMPLE_VARS,
    restaurant_name: vendor?.vendor_store_name || 'Your restaurant',
    total: `${vendor?.vendor_currency || 'PKR'} 1,250.00`,
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = { vendor_id: vendor.id, statuses, templates };
      if (record) return base44.entities.WhatsAppStatusConfig.update(record.id, payload);
      return base44.entities.WhatsAppStatusConfig.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-status-config'] });
      toast.success('WhatsApp update settings saved');
    },
    onError: (e) => toast.error('Could not save WhatsApp settings: ' + (e?.message || '')),
  });

  if (!vendor?.id) return null;

  return (
    <div className="border rounded-lg p-4 space-y-4">
      <div>
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-green-600" />
          WhatsApp Status Updates
        </h3>
        <p className="text-sm text-gray-600 mt-1">
          The WhatsApp updates toggle on the Orders screen opens WhatsApp automatically with
          the status message whenever an order&rsquo;s status changes. Below, turn individual
          statuses on or off and rewrite the message text — Urdu and Roman Urdu welcome.
          The same copy is used for push notifications.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          {WHATSAPP_STATUSES.map((status) => (
            <div key={status} className="border rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label className="text-sm font-semibold capitalize">
                  {STATUS_LABELS[status]}
                  {statuses[status] === false ? ' — prompt off' : ''}
                </Label>
                <Switch
                  checked={statuses[status] !== false}
                  onCheckedChange={(checked) => setStatuses((prev) => ({ ...prev, [status]: checked }))}
                />
              </div>
              <Textarea
                rows={4}
                value={templates[status] || ''}
                onChange={(e) => setTemplates((prev) => ({ ...prev, [status]: e.target.value }))}
                placeholder={defaultWhatsAppTemplate(status) || ''}
                className="text-sm"
              />
              <p className="text-xs text-gray-500">
                Placeholders: {'{{customer_name}} {{order_number}} {{restaurant_name}} {{total}}'}
                {status === 'out_for_delivery' ? ' {{tracking_url}}' : ''}
              </p>
              <div className="bg-gray-50 border rounded-lg p-2">
                <p className="text-xs font-semibold text-gray-500 mb-1">Preview</p>
                <p className="text-sm text-gray-800 whitespace-pre-wrap">
                  {fillTemplate(templates[status] || defaultWhatsAppTemplate(status) || '', sampleVars)}
                </p>
              </div>
            </div>
          ))}
          <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? 'Saving…' : 'Save WhatsApp settings'}
          </Button>
        </>
      )}
    </div>
  );
}