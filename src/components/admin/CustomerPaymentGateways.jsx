import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Loader2, Save, CreditCard, Globe } from 'lucide-react';
import { toast } from '@/lib/dialogs';
import { PAYMENT_GATEWAYS, MARKETS, isGatewayAvailable, marketForCurrency } from '@/lib/paymentGateways';

// Admin control over which CUSTOMER payment gateways EXIST for vendors to
// configure, per market (AVAILABILITY). Vendor enablement is a separate axis
// and stays in the vendor's own payment settings (ENABLEMENT). A vendor can
// only enable what has been made available here.
//
// Unimplemented gateways are listed for visibility ("Not yet available") but
// their toggles are disabled — they can never be activated until real
// integration code ships (registry flag in base44/shared/paymentGateways.ts).
export default function CustomerPaymentGateways() {
  const queryClient = useQueryClient();
  const [availability, setAvailability] = useState(null);
  const [settingsId, setSettingsId] = useState(null);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['platform-settings-main'],
    queryFn: async () => (await base44.entities.PlatformSettings.filter({ setting_key: 'main' }))[0] || null,
    staleTime: 60 * 1000,
  });

  // Live vendor profiles → per-gateway, per-market usage counts, so an admin
  // sees the impact of switching a gateway off before doing it.
  const { data: profiles = [] } = useQuery({
    queryKey: ['gateway-usage-profiles'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({}, 'vendor_currency', 500),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!settings) return;
    setSettingsId(settings.id);
    setAvailability(settings.payment_gateway_availability || {});
  }, [settings]);

  const usage = useMemo(() => {
    const counts = {};
    for (const p of profiles) {
      const market = marketForCurrency(p.vendor_currency);
      for (const [key, m] of Object.entries(p.vendor_payment_methods || {})) {
        if (!m?.enabled) continue;
        counts[key] = counts[key] || { CA: 0, PK: 0 };
        counts[key][market] = (counts[key][market] || 0) + 1;
      }
    }
    return counts;
  }, [profiles]);

  const currentState = (id, market) => isGatewayAvailable(availability, id, market);

  const toggle = (gatewayId, market) => {
    const def = PAYMENT_GATEWAYS.find((g) => g.id === gatewayId);
    if (!def?.implemented || !def.markets.includes(market)) return; // unimplemented / out-of-market: never activatable
    setAvailability((prev) => ({
      ...prev,
      [gatewayId]: { ...(prev?.[gatewayId] || {}), [market]: !currentState(gatewayId, market) },
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Persist only overrides for implemented gateways in markets they apply
      // to — an unimplemented gateway can never be stored as available.
      const clean = {};
      for (const g of PAYMENT_GATEWAYS) {
        if (!g.implemented) continue;
        const entry = {};
        for (const m of g.markets) {
          const v = availability?.[g.id]?.[m];
          if (typeof v === 'boolean') entry[m] = v;
        }
        if (Object.keys(entry).length) clean[g.id] = entry;
      }
      const payload = { payment_gateway_availability: clean };
      if (settingsId) {
        await base44.entities.PlatformSettings.update(settingsId, payload);
      } else {
        const created = await base44.entities.PlatformSettings.create({ setting_key: 'main', ...payload });
        setSettingsId(created.id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-settings-main'] });
      toast.success('Gateway availability saved. It applies to new orders immediately; in-flight payments still settle.');
    },
  });

  if (isLoading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-blue-600" /> Customer Payment Gateways
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Control which customer payment gateways exist for vendors to configure, per market.
          Vendors still choose which available gateways they turn on in their own payment settings.
          Turning a gateway off hides it from customer checkout immediately — vendors keep their
          configuration, payments already in progress still settle, and it restores instantly when
          turned back on.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-3 bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
          <span>Gateway</span>
          <span className="w-36 text-center">Canada (CAD)</span>
          <span className="w-36 text-center">Pakistan (PKR)</span>
        </div>
        {PAYMENT_GATEWAYS.map((g) => (
          <div
            key={g.id}
            className="grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-4 border-b border-gray-100 last:border-b-0 items-center"
          >
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-gray-900">{g.name}</span>
                {g.implemented ? (
                  <Badge className="bg-green-100 text-green-700 border border-green-200">Live</Badge>
                ) : (
                  <Badge variant="outline" className="text-gray-500 border-gray-300">Not yet available</Badge>
                )}
              </div>
              {g.note && <p className="text-xs text-gray-500 mt-0.5">{g.note}</p>}
            </div>
            {MARKETS.map((market) => {
              const applies = g.markets.includes(market);
              const count = usage?.[g.id]?.[market] || 0;
              return (
                <div key={market} className="w-36 flex flex-col items-center gap-1">
                  {applies ? (
                    <>
                      <Switch
                        checked={g.implemented ? currentState(g.id, market) : false}
                        onCheckedChange={() => toggle(g.id, market)}
                        disabled={!g.implemented}
                      />
                      <span className="text-[11px] text-gray-500">
                        {count} vendor{count === 1 ? '' : 's'} enabled
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-gray-400" title="This gateway doesn't apply to this market">—</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-400 flex items-center gap-1.5">
        <Globe className="w-3.5 h-3.5" />
        A vendor's market comes from their currency (PKR = Pakistan, otherwise Canada). Gateways are
        enforced server-side on order creation and payment capture, not just hidden in the UI.
      </p>

      <div className="flex items-center justify-end sticky bottom-0 bg-[#F1F5F9] py-3 -mx-6 px-6 border-t border-gray-200">
        <Button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || !availability}
          className="bg-gradient-to-r from-blue-600 to-purple-600"
        >
          {saveMutation.isPending ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
          ) : (
            <><Save className="w-4 h-4 mr-2" />Save Availability</>
          )}
        </Button>
      </div>
    </div>
  );
}