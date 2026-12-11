import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import FbrConnectionTest from '@/components/settings/FbrConnectionTest';
import FbrSandboxChecklist from '@/components/settings/FbrSandboxChecklist';

// FBR DIGITAL INVOICING — real-time POS sales reporting to Pakistan's FBR.
//
// This is TAX REPORTING, not a payment method: it never changes how customers
// pay. Everything entered here is written to the restricted
// VendorPaymentCredentials entity by saveVendorCredentials; only the enable
// flag is mirrored to PublicVendorProfile.fbr. The bearer tokens are secrets —
// they are never echoed back (the fields show "•••• saved" instead) and an empty
// input on the next save leaves the stored token untouched.
//
// The province list comes from FBR's own reference API (getFbrProvinces); the
// local list is only a fallback for when that API cannot be reached.

const FALLBACK_PROVINCES = [
  { code: '1', name: 'Punjab' },
  { code: '2', name: 'Sindh' },
  { code: '3', name: 'Khyber Pakhtunkhwa' },
  { code: '4', name: 'Balochistan' },
  { code: '5', name: 'Islamabad Capital Territory' },
  { code: '6', name: 'Gilgit-Baltistan' },
  { code: '7', name: 'Azad Jammu & Kashmir' },
];

export default function FbrCard({ fbr = {}, updateFbr, credMask = {}, targetVendorId }) {
  const [provinces, setProvinces] = useState([]);
  const [loadingProvinces, setLoadingProvinces] = useState(true);

  useEffect(() => {
    let live = true;
    base44.functions.invoke('getFbrProvinces', {})
      .then((res) => {
        const list = res.data?.provinces;
        if (live) setProvinces(Array.isArray(list) && list.length ? list : FALLBACK_PROVINCES);
      })
      .catch(() => { if (live) setProvinces(FALLBACK_PROVINCES); })
      .finally(() => { if (live) setLoadingProvinces(false); });
    return () => { live = false; };
  }, []);

  // Keep an already-saved province selectable even if FBR's reference list is
  // unavailable or answers with a different coding, so the value is never lost.
  const provinceOptions = fbr.seller_province && !provinces.some((p) => String(p.code) === String(fbr.seller_province))
    ? [...provinces, { code: String(fbr.seller_province), name: String(fbr.seller_province) }]
    : provinces;

  const mode = fbr.mode || credMask.fbr_mode || 'sandbox';
  const sandboxTokenSaved = !!credMask.fbr_token_sandbox_configured;
  const productionTokenSaved = !!credMask.fbr_token_production_configured;

  return (
    <Card>
      <CardHeader>
        <CardTitle>FBR Digital Invoicing</CardTitle>
        <CardDescription>
          Report your POS sales to FBR in real time. This is tax reporting only — it does not change how customers pay you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-lg">Enable FBR Digital Invoicing</h3>
            <p className="text-sm text-gray-600">Send each sale to FBR and print its invoice QR</p>
          </div>
          <Switch
            checked={fbr.enabled === true}
            onCheckedChange={(checked) => updateFbr('enabled', checked)}
          />
        </div>

        <p className="text-sm text-gray-600">
          Get your 5-year bearer tokens from the FBR IRIS portal (iris.fbr.gov.pk) → Digital Invoicing.
          Use the Sandbox token first; FBR issues the Production token after you pass sandbox validation.
        </p>

        {fbr.enabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>NTN / CNIC *</Label>
              <Input
                value={fbr.seller_ntncnic || ''}
                onChange={(e) => updateFbr('seller_ntncnic', e.target.value)}
                placeholder="Exactly as registered with FBR"
              />
            </div>

            <div className="space-y-2">
              <Label>STRN</Label>
              <Input
                value={fbr.seller_strn || ''}
                onChange={(e) => updateFbr('seller_strn', e.target.value)}
                placeholder="Sales tax registration number"
              />
            </div>

            <div className="space-y-2">
              <Label>Business Name *</Label>
              <Input
                value={fbr.seller_business_name || ''}
                onChange={(e) => updateFbr('seller_business_name', e.target.value)}
                placeholder="Registered business name"
              />
            </div>

            <div className="space-y-2">
              <Label>Province *</Label>
              <Select
                value={fbr.seller_province || ''}
                onValueChange={(value) => updateFbr('seller_province', value)}
                disabled={loadingProvinces && !fbr.seller_province}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loadingProvinces ? 'Loading provinces…' : 'Select province'} />
                </SelectTrigger>
                <SelectContent>
                  {provinceOptions.map((p) => (
                    <SelectItem key={p.code} value={String(p.code)}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Address *</Label>
              <Input
                value={fbr.seller_address || ''}
                onChange={(e) => updateFbr('seller_address', e.target.value)}
                placeholder="Registered business address"
              />
            </div>

            <div className="space-y-2">
              <Label>POS Terminal ID *</Label>
              <Input
                value={fbr.pos_id || ''}
                onChange={(e) => updateFbr('pos_id', e.target.value)}
                placeholder="Your FBR POS registration id"
              />
            </div>

            <div className="space-y-2">
              <Label>Mode</Label>
              <Select value={mode} onValueChange={(value) => updateFbr('mode', value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">Sandbox (test invoices)</SelectItem>
                  <SelectItem value="production">Production</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {mode === 'sandbox' && (
              <div className="space-y-2">
                <Label>Default sandbox scenario ID</Label>
                <Input
                  value={fbr.default_scenario_id || ''}
                  onChange={(e) => updateFbr('default_scenario_id', e.target.value)}
                  placeholder="Optional — e.g. SN001"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label>
                Sandbox Bearer Token
                {sandboxTokenSaved && <span className="text-green-600 font-normal"> •••• saved</span>}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={fbr.token_sandbox || ''}
                onChange={(e) => updateFbr('token_sandbox', e.target.value)}
                placeholder={sandboxTokenSaved ? '•••• saved — enter a new token to replace' : 'IRIS sandbox bearer token'}
              />
            </div>

            <div className="space-y-2">
              <Label>
                Production Bearer Token
                {productionTokenSaved && <span className="text-green-600 font-normal"> •••• saved</span>}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={fbr.token_production || ''}
                onChange={(e) => updateFbr('token_production', e.target.value)}
                placeholder={productionTokenSaved ? '•••• saved — enter a new token to replace' : 'IRIS production bearer token'}
              />
            </div>
          </div>
        )}

        {fbr.enabled && (
          <div className="space-y-4">
            <FbrConnectionTest mode={mode} targetVendorId={targetVendorId} />
            <FbrSandboxChecklist
              scenarios={fbr.passed_scenarios || []}
              onChange={(list) => updateFbr('passed_scenarios', list)}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}