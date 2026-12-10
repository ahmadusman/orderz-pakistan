import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Loader2, CreditCard, Building2, ExternalLink, Save, AlertTriangle } from 'lucide-react';

const METHOD_META = {
  card: {
    title: 'Credit / Debit Card',
    subtitle: 'Visa, Mastercard, Amex via Stripe',
    icon: CreditCard,
    color: 'bg-blue-600',
    note: 'Uses your Stripe account (STRIPE_SECRET_KEY). Recurring subscription with 30-day free trial.',
  },
  paypal: {
    title: 'PayPal',
    subtitle: 'Pay with a PayPal account',
    icon: ExternalLink,
    color: 'bg-indigo-600',
    note: 'Uses PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET. PayPal subscription with a 1-month free trial.',
  },
  bank: {
    title: 'Interac e-Transfer / Bank Debit',
    subtitle: 'Pre-authorized debit (ACSS) via Stripe',
    icon: Building2,
    color: 'bg-emerald-600',
    note: 'Stripe setup-mode mandate; we create a recurring bank-debit subscription after authorization.',
  },
};

const DEFAULT_METHODS = {
  card: { enabled: true },
  paypal: { enabled: true },
  bank: { enabled: true },
};

export default function AdminPaymentMethods() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(DEFAULT_METHODS);
  const [settingsId, setSettingsId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['platform-settings-main'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (!data) return;
    setSettingsId(data.id);
    const incoming = data.admin_payment_methods;
    setForm({
      card: { enabled: incoming?.card?.enabled ?? true, instructions: incoming?.card?.instructions || '' },
      paypal: { enabled: incoming?.paypal?.enabled ?? true, instructions: incoming?.paypal?.instructions || '' },
      bank: { enabled: incoming?.bank?.enabled ?? true, instructions: incoming?.bank?.instructions || '' },
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        card: { enabled: !!form.card.enabled, instructions: form.card.instructions || '' },
        paypal: { enabled: !!form.paypal.enabled, instructions: form.paypal.instructions || '' },
        bank: { enabled: !!form.bank.enabled, instructions: form.bank.instructions || '' },
      };
      if (settingsId) {
        await base44.entities.PlatformSettings.update(settingsId, { admin_payment_methods: payload });
      } else {
        const created = await base44.entities.PlatformSettings.create({ setting_key: 'main', admin_payment_methods: payload });
        setSettingsId(created.id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-settings-main'] });
      queryClient.invalidateQueries({ queryKey: ['onboarding-platform-settings'] });
      toast.success('Payment methods updated. New vendors will see these options at checkout.');
    },
  });

  const enabledCount = Object.values(form).filter(m => m.enabled).length;
  const noneEnabled = enabledCount === 0;

  const toggle = (key) => setForm(prev => ({ ...prev, [key]: { ...prev[key], enabled: !prev[key].enabled } }));

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-blue-600" /> Onboarding Payment Methods
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Control which payment options new vendors can choose during the final checkout step of onboarding.
          At least one method should stay enabled.
        </p>
      </div>

      {noneEnabled && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-xl p-4">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-semibold">All methods are disabled</p>
            <p>New vendors won't be able to complete checkout. Enable at least one method.</p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
      ) : (
        <div className="space-y-4">
          {Object.entries(METHOD_META).map(([key, meta]) => {
            const method = form[key];
            const Icon = meta.icon;
            return (
              <Card key={key} className={method.enabled ? 'border-gray-200' : 'opacity-70'}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-lg ${meta.color} flex items-center justify-center flex-shrink-0`}>
                        <Icon className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          {meta.title}
                          {method.enabled
                            ? <Badge className="bg-green-100 text-green-700 border border-green-200">Enabled</Badge>
                            : <Badge variant="outline" className="text-gray-500">Disabled</Badge>}
                        </CardTitle>
                        <CardDescription className="mt-1">{meta.subtitle}</CardDescription>
                      </div>
                    </div>
                    <Switch checked={method.enabled} onCheckedChange={() => toggle(key)} />
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <p className="text-xs text-gray-500">{meta.note}</p>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-gray-500">Customer-facing note (optional)</Label>
                    <Textarea
                      value={method.instructions || ''}
                      onChange={(e) => setForm(prev => ({ ...prev, [key]: { ...prev[key], instructions: e.target.value } }))}
                      rows={2}
                      placeholder="e.g. Recommended for fastest activation."
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between sticky bottom-0 bg-[#F1F5F9] py-3 -mx-6 px-6 border-t border-gray-200">
        <p className="text-sm text-gray-500">{enabledCount} of 3 methods enabled</p>
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || isLoading} className="bg-gradient-to-r from-blue-600 to-purple-600">
          {saveMutation.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : <><Save className="w-4 h-4 mr-2" />Save Changes</>}
        </Button>
      </div>
    </div>
  );
}