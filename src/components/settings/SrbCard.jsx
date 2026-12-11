import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import SrbConnectionTest from '@/components/settings/SrbConnectionTest';

// SRB (SINDH REVENUE BOARD cloud POS) — real-time sales reporting to Sindh's
// e-invoicing service.
//
// TAX REPORTING, not a payment method: it never changes how customers pay.
// Everything entered here is written to the restricted VendorPaymentCredentials
// entity by saveVendorCredentials; only the enable flag is mirrored to
// PublicVendorProfile.srb. The POS username and password are secrets — they are
// never echoed back (each field shows "•••• saved") and an empty input on the
// next save leaves the stored value untouched.
export default function SrbCard({ srb = {}, updateSrb, credMask = {}, targetVendorId }) {
  const mode = srb.mode || credMask.srb_mode || 'sandbox';
  const userSaved = !!credMask.srb_pos_user_configured;
  const passSaved = !!credMask.srb_pos_pass_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>SRB (Sindh Revenue Board)</CardTitle>
        <CardDescription>
          Report every sale to SRB's cloud POS. This is tax reporting only — it does not change how customers pay
          you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable SRB cloud POS</h3>
            <p className="text-sm text-gray-600">Send each sale to SRB and print its invoice number and QR</p>
          </div>
          <Switch
            checked={srb.enabled === true}
            onCheckedChange={(checked) => updateSrb('enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          SRB issues your POS ID, username and password from the SRB POS portal. The reduced 8% rate applies only
          to SRB-integrated outlets on digital payments.
        </p>

        {srb.enabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>POS ID *</Label>
              <Input
                type="number"
                inputMode="numeric"
                value={srb.pos_id ?? ''}
                onChange={(e) => updateSrb('pos_id', e.target.value)}
                placeholder="posId from the SRB POS portal"
              />
            </div>

            <div className="space-y-2">
              <Label>NTN / SNTN *</Label>
              <Input
                value={srb.ntn || ''}
                onChange={(e) => updateSrb('ntn', e.target.value)}
                placeholder="SRB registration number (no leading S)"
              />
            </div>

            <div className="space-y-2">
              <Label>
                POS Username
                {userSaved && <span className="text-green-600 font-normal"> •••• saved</span>}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={srb.pos_user || ''}
                onChange={(e) => updateSrb('pos_user', e.target.value)}
                placeholder={userSaved ? '•••• saved — enter a new username to replace' : 'pos_user from SRB'}
              />
            </div>

            <div className="space-y-2">
              <Label>
                POS Password
                {passSaved && <span className="text-green-600 font-normal"> •••• saved</span>}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={srb.pos_pass || ''}
                onChange={(e) => updateSrb('pos_pass', e.target.value)}
                placeholder={passSaved ? '•••• saved — enter a new password to replace' : 'pos_pass from SRB'}
              />
            </div>

            <div className="space-y-2">
              <Label>Business Name *</Label>
              <Input
                value={srb.business_name || ''}
                onChange={(e) => updateSrb('business_name', e.target.value)}
                placeholder="Name registered with SRB"
              />
            </div>

            <div className="space-y-2">
              <Label>Mode</Label>
              <Select value={mode} onValueChange={(value) => updateSrb('mode', value)}>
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
              <Label>Rate on digital payments</Label>
              <Select
                value={srb.rate_override || credMask.srb_rate_override || 'digital_8'}
                onValueChange={(value) => updateSrb('rate_override', value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="digital_8">Reduced 8% (SRB-integrated outlet)</SelectItem>
                  <SelectItem value="standard_15">Standard 15% (only with SRB's written permission)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">
                Cash sales are always charged 15%. Choose 15% on digital only if SRB gave this outlet written
                permission.
              </p>
            </div>
          </div>
        )}

        {srb.enabled && (
          <SrbConnectionTest mode={mode} targetVendorId={targetVendorId} />
        )}
      </CardContent>
    </Card>
  );
}