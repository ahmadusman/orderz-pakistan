import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import GatewayOffBanner from '@/components/settings/GatewayOffBanner';

// MANUAL / PAY-BY-TRANSFER — the four ways a customer can pay the vendor
// DIRECTLY (Raast, bank transfer / Interac, JazzCash, EasyPaisa). Nothing here
// charges a card: these details are shown to the customer at checkout and the
// vendor confirms the payment when it arrives.
//
// Every field is public-safe display data on
// PublicVendorProfile.vendor_payment_methods.<method> — no secrets. Required
// fields are enforced on save (src/lib/paymentMethodRequirements.js), so an
// enabled method always has somewhere for the customer to send money.
const METHODS = [
  {
    id: 'raast',
    name: 'Raast',
    blurb: 'Instant bank-to-bank transfer (Pakistan)',
    fields: [
      { key: 'account_title', label: 'Account title', placeholder: 'e.g., Ali Khan' },
      {
        key: 'raast_id',
        label: 'Raast ID (alias / mobile number / IBAN) *',
        placeholder: 'e.g., 03001234567 or PK00XXXX0000000000000000',
      },
    ],
  },
  {
    id: 'bank_transfer',
    name: 'Bank Transfer',
    blurb: 'Bank transfer — or Interac e-Transfer in Canada',
    fields: [
      { key: 'bank_name', label: 'Bank name', placeholder: 'e.g., Meezan Bank' },
      { key: 'account_title', label: 'Account title', placeholder: 'e.g., Ali Khan' },
      { key: 'account_number', label: 'Account number', placeholder: 'e.g., 0123456789012' },
      { key: 'iban', label: 'IBAN', placeholder: 'e.g., PK00XXXX0000000000000000' },
      {
        key: 'email_or_phone',
        label: 'Interac e-Transfer email or phone (Canada)',
        placeholder: 'e.g., payments@store.com or +1 555 123 4567',
      },
    ],
  },
  {
    id: 'jazzcash',
    name: 'JazzCash',
    blurb: 'Mobile wallet transfer (Pakistan)',
    fields: [
      { key: 'account_title', label: 'Account title *', placeholder: 'e.g., Ali Khan' },
      { key: 'mobile_number', label: 'Mobile number *', placeholder: 'e.g., 03001234567' },
    ],
  },
  {
    id: 'easypaisa',
    name: 'EasyPaisa',
    blurb: 'Mobile wallet transfer (Pakistan)',
    fields: [
      { key: 'account_title', label: 'Account title *', placeholder: 'e.g., Ali Khan' },
      { key: 'mobile_number', label: 'Mobile number *', placeholder: 'e.g., 03001234567' },
    ],
  },
];

export default function ManualTransferMethods({ formData, updatePaymentMethod, gatewayAvailable }) {
  const methods = formData.vendor_payment_methods || {};

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual / Pay-by-Transfer</CardTitle>
        <CardDescription>
          Customers pay you directly with these details — you confirm the payment when it arrives.
          Each one you switch on appears at checkout with the details below.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {METHODS.map((method) => {
          const saved = methods[method.id] || {};
          const available = gatewayAvailable(method.id);
          return (
            <div key={method.id} className="border rounded-lg p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-lg">{method.name}</h3>
                  <p className="text-sm text-gray-600">{method.blurb}</p>
                </div>
                <Switch
                  checked={saved.enabled === true}
                  onCheckedChange={(checked) => updatePaymentMethod(method.id, 'enabled', checked)}
                  disabled={!available}
                />
              </div>
              {!available && <GatewayOffBanner />}
              {saved.enabled && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {method.fields.map((field) => (
                      <div key={field.key} className="space-y-2">
                        <Label>{field.label}</Label>
                        <Input
                          value={saved[field.key] || ''}
                          onChange={(e) => updatePaymentMethod(method.id, field.key, e.target.value)}
                          placeholder={field.placeholder}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <Label>Instructions (Optional)</Label>
                    <Textarea
                      value={saved.instructions || ''}
                      onChange={(e) => updatePaymentMethod(method.id, 'instructions', e.target.value)}
                      placeholder="e.g., Send the transfer, then share the receipt on WhatsApp with your order number."
                      rows={2}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}