import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import {
  CreditCard, CheckCircle, Loader2, Save, ShieldCheck, Terminal, AlertCircle, ArrowLeft,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const PROVIDERS = [
  { key: 'square', name: 'Square Terminal', region: 'Canada / US', active: true },
  { key: 'clover', name: 'Clover', region: 'Canada / US', active: false },
  { key: 'td_bank', name: 'TD Bank', region: 'Canada', active: false },
  { key: 'toast', name: 'Toast', region: 'US', active: false },
  { key: 'authorizenet', name: 'Authorize.net', region: 'US', active: false },
  { key: 'heartland', name: 'Heartland', region: 'US', active: false },
  { key: 'fiserv', name: 'Fiserv (Carat)', region: 'US', active: false },
  { key: 'tsys', name: 'TSYS', region: 'US', active: false },
];

export default function CardTerminalSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const { effectiveUser: user } = useEffectiveVendor();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['card-terminal', user?.id],
    queryFn: () => base44.entities.ThirdPartyIntegration.filter({ vendor_id: user?.id, integration_type: 'card_terminal' }),
    enabled: !!user?.id,
  });

  const config = configs[0] || null;

  const [form, setForm] = useState({
    provider: 'square',
    access_token: '',
    location_id: '',
    device_id: '',
    merchant_id: '',
    sandbox_mode: true,
  });

  useEffect(() => {
    if (config) {
      const c = config.credentials || {};
      setForm({
        provider: c.provider || 'square',
        access_token: c.access_token || '',
        location_id: c.location_id || '',
        device_id: c.device_id || '',
        merchant_id: c.merchant_id || '',
        sandbox_mode: c.sandbox_mode ?? true,
      });
    }
  }, [config?.id]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (config) {
        return base44.entities.ThirdPartyIntegration.update(config.id, { credentials: form, status: 'connected' });
      }
      return base44.entities.ThirdPartyIntegration.create({
        vendor_id: user.id,
        integration_type: 'card_terminal',
        credentials: form,
        is_enabled: true,
        status: 'connected',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['card-terminal', user?.id]);
      toast({ title: 'Saved', description: 'Card terminal configuration saved.' });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: () => base44.entities.ThirdPartyIntegration.update(config.id, { is_enabled: !config.is_enabled }),
    onSuccess: () => queryClient.invalidateQueries(['card-terminal', user?.id]),
  });

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await base44.functions.invoke('pushToTerminal', {
        action: 'create',
        amount: 1.00,
        currency: 'CAD',
        vendor_id: user.id,
      });
      const data = res.data || {};
      if (data.success) {
        setTestResult({ ok: true, msg: 'Test prompt sent to the terminal successfully.' });
      } else {
        setTestResult({ ok: false, msg: data.message || 'Terminal did not respond.' });
      }
    } catch (e) {
      setTestResult({ ok: false, msg: e.response?.data?.error || e.message || 'Test failed.' });
    } finally {
      setTesting(false);
    }
  };

  const selectedProvider = PROVIDERS.find((p) => p.key === form.provider);

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-6">
      <div className="max-w-3xl mx-auto">
        <Link to="/VendorDashboard" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-800 text-sm mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 flex items-center justify-center">
            <Terminal className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Card Terminal</h1>
            <p className="text-gray-500 text-sm">Choose the terminal your cashiers use for debit/credit payments.</p>
          </div>
        </div>

        {/* Status banner */}
        {config && (
          <div className={`mb-6 p-4 rounded-xl border flex items-center justify-between ${config.is_enabled ? 'bg-green-50 border-green-200' : 'bg-gray-100 border-gray-200'}`}>
            <div className="flex items-center gap-3">
              <ShieldCheck className={`w-5 h-5 ${config.is_enabled ? 'text-green-600' : 'text-gray-400'}`} />
              <div>
                <p className="font-semibold text-sm text-gray-800">
                  {config.is_enabled ? 'Card terminal active' : 'Card terminal disabled'}
                </p>
                <p className="text-xs text-gray-500">
                  Provider: {PROVIDERS.find((p) => p.key === config.credentials?.provider)?.name || config.credentials?.provider}
                </p>
              </div>
            </div>
            <Switch checked={config.is_enabled} onCheckedChange={() => toggleMutation.mutate()} />
          </div>
        )}

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Select your provider</CardTitle>
            <CardDescription>Pick the payment terminal hardware/service you use.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PROVIDERS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setForm((f) => ({ ...f, provider: p.key }))}
                  className={`text-left p-3 rounded-xl border-2 transition ${form.provider === p.key ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white hover:border-gray-300'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-gray-800">{p.name}</span>
                    {form.provider === p.key && <CheckCircle className="w-4 h-4 text-blue-600" />}
                  </div>
                  <span className="text-[10px] text-gray-400">{p.region}</span>
                  <div className="mt-1">
                    {p.active
                      ? <Badge className="bg-green-100 text-green-700 text-[9px]">Ready</Badge>
                      : <Badge variant="outline" className="text-[9px] text-gray-400">Setup soon</Badge>}
                  </div>
                </button>
              ))}
            </div>

            {!selectedProvider?.active && (
              <div className="mt-4 flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800">
                  {selectedProvider?.name} terminal push is being configured. Your cashiers can still charge on the device and confirm manually in the POS.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Credentials</CardTitle>
            <CardDescription>Enter the details from your provider's developer dashboard.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-semibold text-gray-800">Sandbox / Test mode</p>
                <p className="text-xs text-gray-500">Use the provider's sandbox environment.</p>
              </div>
              <Switch checked={form.sandbox_mode} onCheckedChange={(v) => setForm((f) => ({ ...f, sandbox_mode: v }))} />
            </div>

            <div>
              <Label>Access Token / API Key</Label>
              <Input value={form.access_token} onChange={(e) => setForm((f) => ({ ...f, access_token: e.target.value }))} placeholder="EAA... / sk_..." className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Location ID</Label>
                <Input value={form.location_id} onChange={(e) => setForm((f) => ({ ...f, location_id: e.target.value }))} placeholder="L..." className="mt-1" />
              </div>
              <div>
                <Label>Device ID (terminal)</Label>
                <Input value={form.device_id} onChange={(e) => setForm((f) => ({ ...f, device_id: e.target.value }))} placeholder="Terminal serial" className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Merchant ID (optional)</Label>
              <Input value={form.merchant_id} onChange={(e) => setForm((f) => ({ ...f, merchant_id: e.target.value }))} placeholder="ML..." className="mt-1" />
            </div>

            <div className="flex gap-2 pt-2">
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="bg-blue-600 hover:bg-blue-500 text-white">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Configuration
              </Button>
              <Button onClick={handleTest} disabled={testing || !config} variant="outline">
                {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                Send Test Prompt
              </Button>
            </div>

            {testResult && (
              <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${testResult.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                {testResult.ok ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {testResult.msg}
              </div>
            )}
          </CardContent>
        </Card>

        <p className="text-xs text-gray-400 leading-relaxed">
          When a cashier selects debit/credit in the POS, the amount is sent directly to your chosen terminal — no manual entry needed. Square Terminal is fully wired; other providers are being activated and fall back to manual confirm in the meantime.
        </p>
      </div>
    </div>
  );
}