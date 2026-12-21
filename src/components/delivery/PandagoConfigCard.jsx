import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Bike, Plug, PlugZap } from 'lucide-react';

// Connect / configure Pandago (Pakistan courier). Credentials live in the
// vendor-scoped ThirdPartyIntegration entity: credentials.vendor_code and
// credentials.branch_code are the codes issued in the Pandago merchant portal.
export default function PandagoConfigCard({ vendorId }) {
  const queryClient = useQueryClient();
  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['pandago-config', vendorId],
    queryFn: () => base44.entities.ThirdPartyIntegration.filter({ vendor_id: vendorId, integration_type: 'pandago_delivery' }),
    enabled: !!vendorId,
  });
  const config = configs[0];

  const [form, setForm] = useState({ vendor_code: '', branch_code: '', is_enabled: false });

  useEffect(() => {
    if (!config) return;
    setForm({
      vendor_code: config.credentials?.vendor_code || '',
      branch_code: config.credentials?.branch_code || '',
      is_enabled: !!config.is_enabled,
    });
  }, [config?.id]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const payload = {
        is_enabled: data.is_enabled,
        status: data.is_enabled ? 'connected' : 'not_connected',
        credentials: { ...(config?.credentials || {}), vendor_code: data.vendor_code, branch_code: data.branch_code },
      };
      if (config) return base44.entities.ThirdPartyIntegration.update(config.id, payload);
      return base44.entities.ThirdPartyIntegration.create({ ...payload, vendor_id: vendorId, integration_type: 'pandago_delivery' });
    },
    onSuccess: () => {
      toast.success('Pandago settings saved');
      queryClient.invalidateQueries({ queryKey: ['pandago-config'] });
    },
    onError: (e) => toast.error(e?.response?.data?.error || e.message || 'Could not save settings'),
  });

  const connected = !!config?.is_enabled;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              {connected ? <PlugZap className="w-5 h-5 text-green-600" /> : <Plug className="w-5 h-5 text-gray-400" />}
              Pandago Connection
            </CardTitle>
            <CardDescription>Send your delivery orders to Pandago couriers</CardDescription>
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
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Vendor Code</Label>
                <Input
                  value={form.vendor_code}
                  onChange={(e) => setForm({ ...form, vendor_code: e.target.value })}
                  placeholder="From the Pandago merchant portal"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Branch Code</Label>
                <Input
                  value={form.branch_code}
                  onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
                  placeholder="Pandago branch code for this outlet"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.is_enabled}
                  onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
                  className="w-4 h-4"
                />
                Active — enable Pandago for this store
              </label>
              <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(form)}>
                {saveMutation.isPending ? 'Saving…' : 'Save Settings'}
              </Button>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-gray-500">
              <Bike className="w-3.5 h-3.5" />
              Pandago delivers in Karachi, Lahore, Islamabad and Rawalpindi.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}