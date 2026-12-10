import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Link2, Copy, Plug, PlugZap } from 'lucide-react';

const WEBHOOK_URL = 'https://ofpk.base44.app/functions/uberDirectWebhook';

// Connect / configure Uber Direct. Credentials live in the vendor-scoped
// DeliveryPartnerConfig entity: api_key = Client ID, api_secret = Client
// Secret, developer_id = Customer ID (all from the Uber Direct portal).
export default function UberConfigCard({ vendorId }) {
  const queryClient = useQueryClient();
  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['uber-config', vendorId],
    queryFn: () => base44.entities.DeliveryPartnerConfig.filter({ vendor_id: vendorId, partner: 'uber_direct' }),
    enabled: !!vendorId,
  });
  const config = configs[0];

  const [form, setForm] = useState({
    api_key: '', api_secret: '', developer_id: '', environment: 'sandbox', auto_dispatch: false, is_active: false, webhook_signing_secret: '',
  });
  const [revealSecret, setRevealSecret] = useState(false);

  useEffect(() => {
    if (!config) return;
    setForm({
      api_key: config.api_key || '',
      api_secret: config.api_secret || '',
      developer_id: config.developer_id || '',
      environment: config.environment || 'sandbox',
      auto_dispatch: !!config.auto_dispatch,
      is_active: !!config.is_active,
      webhook_signing_secret: config.webhook_signing_secret || '',
    });
  }, [config?.id]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (config) return base44.entities.DeliveryPartnerConfig.update(config.id, data);
      return base44.entities.DeliveryPartnerConfig.create({ ...data, vendor_id: vendorId, partner: 'uber_direct' });
    },
    onSuccess: () => {
      toast.success('Uber Direct settings saved');
      queryClient.invalidateQueries({ queryKey: ['uber-config'] });
    },
    onError: (e) => toast.error(e?.response?.data?.error || e.message || 'Could not save settings'),
  });

  const connected = !!config?.is_active;

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(WEBHOOK_URL);
      toast.success('Webhook URL copied');
    } catch { toast.error('Could not copy — select and copy it manually'); }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              {connected ? <PlugZap className="w-5 h-5 text-green-600" /> : <Plug className="w-5 h-5 text-gray-400" />}
              Uber Direct Connection
            </CardTitle>
            <CardDescription>Dispatch your delivery orders to Uber couriers</CardDescription>
          </div>
          <Badge className={connected ? 'bg-green-600' : 'bg-gray-400'}>
            {connected ? 'Connected' : (config ? 'Inactive' : 'Not set up')}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-gray-500">Loading settings…</p>
        ) : (
          <>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Client ID</Label>
                <Input value={form.api_key} onChange={(e) => setForm({ ...form, api_key: e.target.value })} placeholder="Uber Direct client ID" />
              </div>
              <div className="space-y-1.5">
                <Label>Client Secret</Label>
                <Input
                  type={revealSecret ? 'text' : 'password'}
                  value={form.api_secret}
                  onChange={(e) => setForm({ ...form, api_secret: e.target.value })}
                  placeholder="Uber Direct client secret"
                />
                <button className="text-xs text-blue-600 hover:underline" onClick={() => setRevealSecret(!revealSecret)}>
                  {revealSecret ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="space-y-1.5">
                <Label>Customer ID</Label>
                <Input value={form.developer_id} onChange={(e) => setForm({ ...form, developer_id: e.target.value })} placeholder="From the Uber Direct portal" />
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-4 items-end">
              <div className="space-y-1.5">
                <Label>Environment</Label>
                <Select value={form.environment} onValueChange={(v) => setForm({ ...form, environment: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sandbox">Sandbox (test)</SelectItem>
                    <SelectItem value="production">Production</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="w-4 h-4" />
                Active — enable Uber Direct for this store
              </label>
              <Button
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate(form)}
              >
                {saveMutation.isPending ? 'Saving…' : 'Save Settings'}
              </Button>
            </div>
            <div className="flex items-start justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-medium">Auto-request a courier</p>
                <p className="text-xs text-gray-500">
                  When an order is marked Ready, OrderFlow requests an Uber courier
                  automatically. Leave off to dispatch each order by hand.
                </p>
              </div>
              <Switch
                checked={!!form.auto_dispatch}
                onCheckedChange={(v) => setForm((f) => ({ ...f, auto_dispatch: v }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Webhook Signing Secret <span className="text-gray-400 font-normal">(optional)</span></Label>
              <Input
                value={form.webhook_signing_secret}
                onChange={(e) => setForm({ ...form, webhook_signing_secret: e.target.value })}
                placeholder="Dedicated signing secret from the Uber portal — leave empty to use the client secret"
              />
            </div>
            <div className="border rounded-lg p-3 bg-gray-50 text-sm space-y-2">
              <div className="flex items-center gap-2 font-medium"><Link2 className="w-4 h-4 text-gray-500" />Webhook URL</div>
              <p className="text-xs text-gray-600">
                Paste this into your Uber Direct portal (Developers → Webhooks) so live delivery status, courier and billing events flow back to OrderFlow.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs bg-white border rounded px-2 py-1.5 truncate">{WEBHOOK_URL}</code>
                <Button size="sm" variant="outline" onClick={copyWebhook}><Copy className="w-3.5 h-3.5 mr-1.5" />Copy</Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}