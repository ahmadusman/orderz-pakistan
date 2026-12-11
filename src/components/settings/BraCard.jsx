import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import BraConnectionTest from '@/components/settings/BraConnectionTest';

// BRA (BALOCHISTAN REVENUE AUTHORITY) — real-time sales reporting to BRA.
//
// TAX REPORTING, not a payment method: it never changes how customers pay.
// Everything entered here is written to the restricted VendorPaymentCredentials
// entity by saveVendorCredentials; only the enable flag is mirrored to
// PublicVendorProfile.bra. The access token is a secret — it is never echoed back
// (the field shows "•••• saved") and an empty input on the next save leaves the
// stored token untouched.
//
// The credential fields are ALWAYS shown, not only once reporting is switched
// on: a vendor has to be able to see and enter what BRA issued them before
// deciding to enable BRA invoicing.
export default function BraCard({ bra = {}, updateBra, credMask = {}, targetVendorId }) {
  const mode = bra.mode || credMask.bra_mode || 'sandbox';
  const tokenSaved = !!credMask.bra_access_token_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>BRA (Balochistan)</CardTitle>
        <CardDescription>
          Report every sale to the Balochistan Revenue Authority. This is tax reporting only — it does not
          change how customers pay you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable BRA invoicing</h3>
            <p className="text-sm text-gray-600">Send each sale to BRA and print its invoice number and QR</p>
          </div>
          <Switch
            checked={bra.enabled === true}
            onCheckedChange={(checked) => updateBra('enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          BRA issues your POS ID and token. Restaurants that issue every bill through a BRA-linked POS pay 4%
          instead of 8%.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>POS ID *</Label>
            <Input
              value={bra.pos_id || ''}
              onChange={(e) => updateBra('pos_id', e.target.value)}
              placeholder="BRA-registered POS id"
            />
          </div>

          <div className="space-y-2">
            <Label>NTN *</Label>
            <Input
              value={bra.ntn || ''}
              onChange={(e) => updateBra('ntn', e.target.value)}
              placeholder="BRA registration number"
            />
          </div>

          <div className="space-y-2">
            <Label>Business Name *</Label>
            <Input
              value={bra.business_name || ''}
              onChange={(e) => updateBra('business_name', e.target.value)}
              placeholder="Name registered with BRA"
            />
          </div>

          <div className="space-y-2">
            <Label>Mode</Label>
            <Select value={mode} onValueChange={(value) => updateBra('mode', value)}>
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
              value={bra.address || ''}
              onChange={(e) => updateBra('address', e.target.value)}
              placeholder="Address registered with BRA"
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
              value={bra.access_token || ''}
              onChange={(e) => updateBra('access_token', e.target.value)}
              placeholder={tokenSaved ? '•••• saved — enter a new token to replace' : 'BRA access token'}
            />
          </div>
        </div>

        <BraConnectionTest mode={mode} targetVendorId={targetVendorId} />
      </CardContent>
    </Card>
  );
}