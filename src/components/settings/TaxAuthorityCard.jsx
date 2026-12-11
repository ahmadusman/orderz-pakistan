import React from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AUTHORITY_OPTIONS,
  AUTHORITY_DRIVER_READY,
  PROVINCES,
  PROVINCE_LABELS,
  defaultAuthorityForProvince,
  rateSummary,
} from '@/lib/taxAuthority';

// TAX AUTHORITY — which sales-tax authority this store invoices under.
//
// Saved to the restricted VendorPaymentCredentials entity by saveVendorCredentials
// (province + tax_authority). The province decides the default authority
// (Punjab → PRA, Islamabad → FBR, …); the vendor can override it. The authority
// decides the rate checkout charges — see base44/shared/taxAuthority.ts.
export default function TaxAuthorityCard({ tax = {}, updateTax, credMask = {} }) {
  const province = tax.province || credMask.province || '';
  const authority = tax.authority || credMask.tax_authority || defaultAuthorityForProvince(province);
  const rates = rateSummary(authority);
  const driverReady = AUTHORITY_DRIVER_READY.includes(authority);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tax Authority</CardTitle>
        <CardDescription>
          The authority you invoice sales under. This decides the sales-tax rate charged at checkout and where
          each sale is reported.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Province</Label>
            <Select
              value={province}
              onValueChange={(value) => {
                updateTax('province', value);
                updateTax('authority', defaultAuthorityForProvince(value));
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select province" />
              </SelectTrigger>
              <SelectContent>
                {PROVINCES.map((p) => (
                  <SelectItem key={p} value={p}>{PROVINCE_LABELS[p] || p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Tax authority</Label>
            <Select value={authority} onValueChange={(value) => updateTax('authority', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUTHORITY_OPTIONS.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {rates && (
          <p className="text-sm text-gray-700">
            Sales tax charged at checkout: <span className="font-medium">{rates}</span>.
          </p>
        )}

        {authority !== 'none' && !driverReady && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3">
            Invoicing to this authority is not available yet — sales are recorded but not reported until its
            driver is switched on.
          </p>
        )}

        <p className="text-xs text-gray-500">
          Your province picks the default authority. Override it only if you are registered somewhere else.
          FBR's own registration details live on the FBR card below.
        </p>
      </CardContent>
    </Card>
  );
}