import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import PraConnectionTest from '@/components/settings/PraConnectionTest';

// PRA (PUNJAB e-IMS) — real-time sales reporting to the Punjab Revenue Authority.
//
// TAX REPORTING, not a payment method: it never changes how customers pay.
// Everything entered here is written to the restricted VendorPaymentCredentials
// entity by saveVendorCredentials; only the enable flag is mirrored to
// PublicVendorProfile.pra. The access token is a secret — it is never echoed back
// (the field shows "•••• saved") and an empty input on the next save leaves the
// stored token untouched.
//
// The credential fields are ALWAYS shown, not only once reporting is switched
// on: a vendor has to be able to see and enter what PRA issued them before
// deciding to enable e-IMS reporting.
export default function PraCard({ pra = {}, updatePra, credMask = {}, targetVendorId }) {
  const mode = pra.mode || credMask.pra_mode || 'sandbox';
  const tokenSaved = !!credMask.pra_access_token_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>PRA (Punjab e-IMS)</CardTitle>
        <CardDescription>
          Report every sale to the Punjab Revenue Authority's e-IMS. This is tax reporting only — it does not
          change how customers pay you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable PRA e-IMS</h3>
            <p className="text-sm text-gray-600">Send each sale to PRA and print its invoice number and QR</p>
          </div>
          <Switch
            checked={pra.enabled === true}
            onCheckedChange={(checked) => updatePra('enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          PRA issues your POS ID and access token when you register your outlet for e-IMS. PRA must also whitelist
          the IP your sales are reported from — give PRA OrderFlow's reporting IP, or production posts will be
          rejected.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>POS ID *</Label>
            <Input
              value={pra.pos_id || ''}
              onChange={(e) => updatePra('pos_id', e.target.value)}
              placeholder="PRA-registered POS id"
            />
          </div>

          <div className="space-y-2">
            <Label>PNTN *</Label>
            <Input
              value={pra.pntn || ''}
              onChange={(e) => updatePra('pntn', e.target.value)}
              placeholder="Punjab National Tax Number"
            />
          </div>

          <div className="space-y-2">
            <Label>Business Name *</Label>
            <Input
              value={pra.business_name || ''}
              onChange={(e) => updatePra('business_name', e.target.value)}
              placeholder="Name registered with PRA"
            />
          </div>

          <div className="space-y-2">
            <Label>Mode</Label>
            <Select value={mode} onValueChange={(value) => updatePra('mode', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sandbox">Sandbox (test invoices)</SelectItem>
                <SelectItem value="production">Production</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Address *</Label>
            <Input
              value={pra.address || ''}
              onChange={(e) => updatePra('address', e.target.value)}
              placeholder="Address registered with PRA"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>
              Access Token
              {tokenSaved && <span className="text-green-600 font-normal"> •••• saved</span>}
            </Label>
            <Input
              type="password"
              autoComplete="new-password"
              value={pra.access_token || ''}
              onChange={(e) => updatePra('access_token', e.target.value)}
              placeholder={tokenSaved ? '•••• saved — enter a new token to replace' : 'PRA e-IMS access token'}
            />
          </div>
        </div>

        <PraConnectionTest mode={mode} targetVendorId={targetVendorId} />
      </CardContent>
    </Card>
  );
}