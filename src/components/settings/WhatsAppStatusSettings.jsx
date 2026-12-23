import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/lib/dialogs';
import { MessageCircle } from 'lucide-react';
import {
  WHATSAPP_STATUSES, defaultWhatsAppTemplate, isDefaultTemplate,
  resolveStatusMessage, defaultMasterEnabled,
} from '@/lib/statusMessages';

const STATUS_LABELS = {
  confirmed: 'Confirmed', preparing: 'Preparing', ready: 'Ready',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};

// Live-preview sample order — the preview runs the REAL resolver, so the
// vendor sees exactly what the customer receives (and what the push sends),
// with their own store name and currency woven in.
const SAMPLE_ORDER = {
  customer_name: 'Ayesha',
  order_number: '1042',
  total_amount: 1250,
};
const SAMPLE_TRACKING_URL = 'https://track.example/abcd';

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

  // The preview is the resolved message, not a raw template dump.
  const previewFor = (status) => resolveStatusMessage({
    order: SAMPLE_ORDER,
    vendor,
    config: { templates: { [status]: templates[status] } },
    status,
    trackingUrl: status === 'out_for_delivery' ? SAMPLE_TRACKING_URL : null,
  })?.text || '';

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        vendor_id: vendor.id,
        // ALWAYS written: a vendor who only saves templates must never leave
        // the record defaulting to OFF and silently switch updates off.
        master_enabled: (record?.master_enabled ?? defaultMasterEnabled(vendor?.created_date)),
        statuses,
        // Only genuine overrides are persisted — a template still identical to
        // the shared default is stored empty, so future default copy reaches
        // this vendor instead of being frozen as their own wording.
        templates: Object.fromEntries(
          WHATSAPP_STATUSES.map((s) => [s, isDefaultTemplate(s, templates[s]) ? '' : templates[s]])
        ),
      };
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
          When an order&rsquo;s status changes, the update is sent to the customer silently
          through your connected WhatsApp phone app — no WhatsApp window opens on the till or
          dashboard. Below, turn individual statuses on or off and rewrite the message text —
          Urdu and Roman Urdu welcome. The same copy is used for push notifications.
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
                  {previewFor(status)}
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