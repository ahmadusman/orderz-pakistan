import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import KpraConnectionTest from '@/components/settings/KpraConnectionTest';

// KPRA (KHYBER PAKHTUNKHWA REVENUE AUTHORITY) — real-time sales reporting to
// KP's RIMS service over its LIVE cloud API.
//
// TAX REPORTING, not a payment method: it never changes how customers pay.
// Everything entered here is written to the restricted VendorPaymentCredentials
// entity by saveVendorCredentials; only the enable flag is mirrored to
// PublicVendorProfile.kpra. The key is a secret — it is never echoed back (the
// field shows "•••• saved") and an empty input on the next save leaves the
// stored value untouched.
//
// The credential fields are ALWAYS shown, not only once reporting is switched
// on: a vendor has to be able to see and enter what KPRA issued them before
// deciding to enable RIMS reporting.
export default function KpraCard({ kpra = {}, updateKpra, credMask = {}, targetVendorId }) {
  const keySaved = !!credMask.kpra_key_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>KPRA (Khyber Pakhtunkhwa Revenue Authority)</CardTitle>
        <CardDescription>
          Report every sale to KPRA's RIMS service. This is tax reporting only — it does not change how customers
          pay you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable KPRA RIMS reporting</h3>
            <p className="text-sm text-gray-600">Send each sale to KPRA's live RIMS API and store its invoice reference</p>
          </div>
          <Switch
            checked={kpra.enabled === true}
            onCheckedChange={(checked) => updateKpra('enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          KPRA issues your NTN, POS ID and key. Restaurants reporting through RIMS get the reduced 5% rate. KPRA
          does not publish a separate sandbox endpoint — confirm test vs live access with KPRA.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>NTN</Label>
            <Input
              value={kpra.ntn || ''}
              onChange={(e) => updateKpra('ntn', e.target.value)}
              placeholder="NTN provided by KPRA"
            />
          </div>
          <div className="space-y-2">
            <Label>POS ID *</Label>
            <Input
              value={kpra.pos_id || ''}
              onChange={(e) => updateKpra('pos_id', e.target.value)}
              placeholder="POS ID from My Business"
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Key *</Label>
            <Input
              type="password"
              autoComplete="new-password"
              value={kpra.key || ''}
              onChange={(e) => updateKpra('key', e.target.value)}
              placeholder={keySaved ? '•••• saved — type to replace' : 'Key issued by KPRA'}
            />
            <p className="text-xs text-gray-500">
              {keySaved
                ? 'A key is saved. Leave this empty to keep it.'
                : 'The key is confidential and is never shown again after saving.'}
            </p>
          </div>
        </div>

        <KpraConnectionTest targetVendorId={targetVendorId} />
      </CardContent>
    </Card>
  );
}