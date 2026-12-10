import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// PAYFAST — automated online checkout (card / wallet / Raast, gopayfast Pakistan).
//
// The Merchant ID, Secured Key and Merchant Name are CREDENTIALS: they are written
// to the restricted VendorPaymentCredentials entity by saveVendorCredentials and are
// never stored on — or read back from — the publicly-readable PublicVendorProfile.
// Only `enabled` reaches vendor_payment_methods.payfast. The saved Secured Key is
// never echoed back to the screen: it shows "•••• saved" instead, and an empty input
// on the next save leaves the stored key untouched.
export default function PayFastCard({ formData, updatePaymentMethod, credMask = {} }) {
  const payfast = formData.vendor_payment_methods?.payfast || {};
  const mode = payfast.mode || credMask.payfast_mode || 'sandbox';
  const keySaved = !!credMask.payfast_secured_key_configured;
  const idSaved = !!credMask.payfast_merchant_id_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>PayFast online payments</CardTitle>
        <CardDescription>
          Customers pay online by card, wallet or Raast through PayFast, straight into your PayFast account.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable PayFast</h3>
            <p className="text-sm text-gray-600">Offer PayFast as a payment option at checkout</p>
          </div>
          <Switch
            checked={payfast.enabled === true}
            onCheckedChange={(checked) => updatePaymentMethod('payfast', 'enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          Get your Merchant ID and Secured Key from your PayFast merchant dashboard at gopayfast.com.
          Start in Sandbox, run a test payment, then switch to Live.
        </p>

        {payfast.enabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>
                Merchant ID *
                {idSaved && (
                  <span className="text-green-600 font-normal"> (saved: {credMask.payfast_merchant_id_masked})</span>
                )}
              </Label>
              <Input
                value={payfast.merchant_id || ''}
                onChange={(e) => updatePaymentMethod('payfast', 'merchant_id', e.target.value)}
                placeholder={idSaved ? 'Enter a new Merchant ID to replace' : 'Your PayFast Merchant ID'}
              />
            </div>

            <div className="space-y-2">
              <Label>
                Secured Key *
                {keySaved && <span className="text-green-600 font-normal"> •••• saved</span>}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={payfast.secured_key || ''}
                onChange={(e) => updatePaymentMethod('payfast', 'secured_key', e.target.value)}
                placeholder={keySaved ? '•••• saved — enter a new key to replace' : 'Your PayFast Secured Key'}
              />
            </div>

            <div className="space-y-2">
              <Label>Merchant Name</Label>
              <Input
                value={payfast.merchant_name || ''}
                onChange={(e) => updatePaymentMethod('payfast', 'merchant_name', e.target.value)}
                placeholder={credMask.payfast_merchant_name ? `Saved: ${credMask.payfast_merchant_name}` : 'e.g., Your Store'}
              />
            </div>

            <div className="space-y-2">
              <Label>Mode</Label>
              <Select value={mode} onValueChange={(value) => updatePaymentMethod('payfast', 'mode', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">Sandbox (test payments)</SelectItem>
                  <SelectItem value="live">Live</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}