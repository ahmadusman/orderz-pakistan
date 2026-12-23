import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/lib/dialogs';
import { Bot, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import WhatsAppStatusNotifySection from '@/components/settings/WhatsAppStatusNotifySection';
import { NOTIFY_STATUSES } from '@/lib/whatsappStatusTemplates';

const ENDPOINT = 'https://orderzpk.base44.app/functions/whatsappAutoReply';

const DEFAULTS = {
  enabled: true,
  currency_symbol: 'Rs',
  business_name: '',
  menu_url: '',
  hours_text: '',
  location_text: '',
  handoff_message: 'Thanks! A team member will reply to you shortly.',
  greeting: "Hi! I can help with:\n• To order, reply ORDER\n• Order status — send your order number\n• menu\n• deals\nJust type one.",
  status_notify: NOTIFY_STATUSES,
  status_templates: {},
};

const FIELDS = [
  { key: 'business_name', label: 'Business name', placeholder: 'Muffins Restaurant' },
  { key: 'menu_url', label: 'Menu link', placeholder: 'https://orderz.pk/menu' },
  { key: 'hours_text', label: 'Opening hours', placeholder: 'Daily 12pm–1am' },
  { key: 'location_text', label: 'Location', placeholder: 'Address or Google Maps link' },
];

// Vendor settings for the public WhatsApp auto-reply bot (whatsappAutoReply).
// One record per vendor (WhatsAppReplyConfig): the shared secret the WhatsApp
// bridge sends in x-api-key, the on/off switch, and the wording of every reply.
export default function WhatsAppAutoReplySettings({ vendor }) {
  const queryClient = useQueryClient();
  const { data: record, isLoading } = useQuery({
    queryKey: ['whatsapp-reply-config', vendor?.id],
    queryFn: () => base44.entities.WhatsAppReplyConfig.filter({ vendor_id: vendor.id }).then((l) => l[0] || null),
    enabled: !!vendor?.id,
  });

  const [form, setForm] = useState(DEFAULTS);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (!record) return;
    setApiKey(record.api_key || '');
    setForm((prev) => ({
      ...prev,
      ...Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, record[k] ?? DEFAULTS[k]])),
    }));
  }, [record?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!apiKey.trim()) throw new Error('An API key is required');
      const payload = { vendor_id: vendor.id, api_key: apiKey.trim(), ...form };
      if (record) return base44.entities.WhatsAppReplyConfig.update(record.id, payload);
      return base44.entities.WhatsAppReplyConfig.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-reply-config'] });
      toast.success('Auto-reply bot saved');
    },
    onError: (e) => toast.error('Could not save auto-reply settings: ' + (e?.message || '')),
  });

  const copy = (text, label) => {
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied`);
  };

  if (!vendor?.id) return null;

  return (
    <div className="border rounded-lg p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <Bot className="w-5 h-5 text-green-600" />
            WhatsApp Auto-Reply Bot
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            Answers customers on WhatsApp automatically: order status by number, menu
            categories and items, today&rsquo;s deals, hours and location.
          </p>
        </div>
        <Switch checked={form.enabled} onCheckedChange={(v) => set('enabled', v)} />
      </div>

      {isLoading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <div className="border rounded-lg p-3 space-y-2">
            <Label className="text-sm font-semibold">API key</Label>
            <div className="flex gap-2">
              <Input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Secret your WhatsApp bridge sends"
                className="font-mono text-sm"
              />
              <Button type="button" variant="outline" size="icon" onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Generate a new key"
                onClick={() => { setApiKey(crypto.randomUUID().replace(/-/g, '')); setShowKey(true); }}
              >
                <RefreshCw className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-gray-500">
              Sent by your WhatsApp bridge as the <code>x-api-key</code> header. Requests with any
              other key are refused, so changing it means updating the bridge too.
            </p>
          </div>

          <div className="bg-gray-50 border rounded-lg p-3 space-y-2 text-xs text-gray-700">
            <p className="font-semibold text-gray-500">Bridge setup</p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono break-all">{ENDPOINT}</span>
              <Button type="button" variant="ghost" size="icon" onClick={() => copy(ENDPOINT, 'Endpoint')}>
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono break-all">vendor: {vendor.id}</span>
              <Button type="button" variant="ghost" size="icon" onClick={() => copy(vendor.id, 'Vendor ID')}>
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <p>POST body: {'{ "vendor", "sender", "message" }'}</p>
            <p>Queued order updates: {'{ "vendor", "action": "outbox_fetch" }'} then ack each id with {'{ "vendor", "action": "outbox_ack", "id", "status": "sent" }'}</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <div key={f.key} className="space-y-1">
                <Label className="text-sm">{f.label}</Label>
                <Input
                  value={form[f.key] || ''}
                  onChange={(e) => set(f.key, e.target.value)}
                  placeholder={f.placeholder}
                />
              </div>
            ))}
            <div className="space-y-1">
              <Label className="text-sm">Currency symbol</Label>
              <Input value={form.currency_symbol} onChange={(e) => set('currency_symbol', e.target.value)} placeholder="Rs" />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-sm">Greeting / fallback reply</Label>
            <Textarea rows={4} value={form.greeting} onChange={(e) => set('greeting', e.target.value)} className="text-sm" />
            <p className="text-xs text-gray-500">Sent when nothing in the customer&rsquo;s message matched.</p>
          </div>

          <div className="space-y-1">
            <Label className="text-sm">Human handoff message</Label>
            <Textarea rows={2} value={form.handoff_message} onChange={(e) => set('handoff_message', e.target.value)} className="text-sm" />
          </div>

          <WhatsAppStatusNotifySection
            notify={form.status_notify}
            templates={form.status_templates}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          />

          <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? 'Saving…' : 'Save auto-reply settings'}
          </Button>
        </>
      )}
    </div>
  );
}