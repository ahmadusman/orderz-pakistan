import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Bike, Plug, PlugZap, ShieldCheck, ShieldAlert, Loader2 } from 'lucide-react';

// Pandago (foodpanda delivery-as-a-service) connection.
//
// Everything here goes through the managePandago function: the private key and
// the callback secret live server-side only, so the form never receives them —
// a saved key shows as "saved", and leaving the field blank keeps the stored
// one. Dispatching stays disabled until "Test connection" mints an OAuth token
// against pandago (the server records that result; the UI only reads it).
const invoke = (payload) =>
  base44.functions.invoke('managePandago', payload).then((r) => r.data);

const errText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

export default function PandagoConfigCard({ vendorId }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['pandago-config', vendorId],
    queryFn: () => invoke({ action: 'get_config' }),
    enabled: !!vendorId,
  });
  const config = data?.config;
  const webhookUrl = data?.webhook_url || '';

  const [form, setForm] = useState({
    environment: 'sandbox',
    region: 'pk',
    client_id: '',
    key_id: '',
    scope: '',
    private_key: '',
    callback_secret: '',
    auth_url: '',
    api_base_url: '',
    is_active: false,
  });

  useEffect(() => {
    if (!config) return;
    setForm({
      environment: config.environment || 'sandbox',
      region: config.region || 'pk',
      client_id: config.client_id || '',
      key_id: config.key_id || '',
      scope: config.scope || '',
      private_key: '',
      callback_secret: '',
      auth_url: config.auth_url || '',
      api_base_url: config.api_base_url || '',
      is_active: !!config.is_active,
    });
  }, [config?.client_id, config?.environment, config?.last_test_at, config?.exists]);

  const saveMutation = useMutation({
    mutationFn: () => invoke({ action: 'save_config', vendor_id: vendorId, ...form }),
    onSuccess: (res) => {
      if (res?.error) { toast.error(res.error); return; }
      toast.success(res?.retest_required ? 'Saved — run Test connection to enable dispatching' : 'Pandago settings saved');
      setForm((f) => ({ ...f, private_key: '', callback_secret: '' }));
      queryClient.invalidateQueries({ queryKey: ['pandago-config'] });
    },
    onError: (e) => toast.error(errText(e)),
  });

  const testMutation = useMutation({
    mutationFn: () => invoke({ action: 'test_connection', vendor_id: vendorId }),
    onSuccess: (res) => {
      if (res?.error) { toast.error(res.error); return; }
      toast.success(res?.message || 'Connected to pandago');
      queryClient.invalidateQueries({ queryKey: ['pandago-config'] });
    },
    onError: (e) => {
      toast.error(errText(e));
      queryClient.invalidateQueries({ queryKey: ['pandago-config'] });
    },
  });

  const ready = config?.ready === true;
  const badge = ready
    ? { label: 'Connected', className: 'bg-green-600' }
    : config?.exists
      ? { label: config?.last_test_ok ? 'Inactive' : 'Not verified', className: 'bg-amber-500' }
      : { label: 'Not set up', className: 'bg-gray-400' };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setChecked = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.checked }));

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              {ready ? <PlugZap className="w-5 h-5 text-green-600" /> : <Plug className="w-5 h-5 text-gray-400" />}
              Pandago Connection
            </CardTitle>
            <CardDescription>Book foodpanda couriers for your delivery orders</CardDescription>
          </div>
          <Badge className={badge.className}>{badge.label}</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-gray-500">Loading settings…</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Environment</Label>
                <select
                  value={form.environment}
                  onChange={set('environment')}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="sandbox">Sandbox</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Country code</Label>
                <Input value={form.region} onChange={set('region')} placeholder="pk" />
              </div>
              <div className="space-y-1.5">
                <Label>Client ID</Label>
                <Input value={form.client_id} onChange={set('client_id')} placeholder="pandago:pk:00000000-…" />
              </div>
              <div className="space-y-1.5">
                <Label>Key ID</Label>
                <Input value={form.key_id} onChange={set('key_id')} placeholder="From your pandago representative" />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Scope</Label>
                <Input value={form.scope} onChange={set('scope')} placeholder="pandago.api.pk.*" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Private key (PEM)</Label>
              <Textarea
                value={form.private_key}
                onChange={set('private_key')}
                rows={4}
                spellCheck={false}
                className="font-mono text-xs"
                placeholder={config?.has_private_key ? '•••••••• saved — paste a new key only to replace it' : '-----BEGIN PRIVATE KEY-----'}
              />
              <p className="text-xs text-gray-500">
                The key that matches the public key you gave pandago. It is stored server-side and never shown again.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Callback secret</Label>
                <Input
                  type="password"
                  value={form.callback_secret}
                  onChange={set('callback_secret')}
                  placeholder={config?.has_callback_secret ? '•••••••• saved' : 'Shared secret given to pandago ops'}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Webhook URL (register this with pandago)</Label>
                <Input readOnly value={webhookUrl} className="font-mono text-xs" />
              </div>
            </div>

            <details className="rounded-md border border-gray-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-gray-700">Advanced — API hosts</summary>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Auth URL</Label>
                  <Input value={form.auth_url} onChange={set('auth_url')} placeholder={data?.defaults?.sandbox_auth_url || ''} />
                </div>
                <div className="space-y-1.5">
                  <Label>API base URL</Label>
                  <Input value={form.api_base_url} onChange={set('api_base_url')} placeholder={data?.defaults?.production_api_base || ''} />
                </div>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.is_active} onChange={setChecked('is_active')} className="h-4 w-4" />
                Active — allow dispatching to pandago
              </label>
              <div className="flex gap-2">
                <Button variant="outline" disabled={testMutation.isPending || !config?.exists} onClick={() => testMutation.mutate()}>
                  {testMutation.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                  Test connection
                </Button>
                <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                  {saveMutation.isPending ? 'Saving…' : 'Save settings'}
                </Button>
              </div>
            </div>

            {config?.last_test_error && (
              <p className="flex items-start gap-1.5 text-xs text-red-600">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Last test failed: {config.last_test_error}
              </p>
            )}
            {ready && (
              <p className="flex items-center gap-1.5 text-xs text-green-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified{config?.last_test_at ? ` ${new Date(config.last_test_at).toLocaleString()}` : ''} — dispatching is enabled.
              </p>
            )}
            <p className="flex items-center gap-1.5 text-xs text-gray-500">
              <Bike className="h-3.5 w-3.5" />
              A passing Test connection is required before any order can be dispatched.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}