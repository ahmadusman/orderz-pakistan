import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { normalizePackage } from '@/lib/packageTier';
import { HandCoins, Lock } from 'lucide-react';

// Store Settings → Features → Customer Tips. Writes the vendor's TipSettings
// record — the ONE settings source the server charges with (createOrder /
// computeOrderTotals) and the checkout picker reads via getPublicMenu.
// Standard plan and above only: below Standard the gate stays OFF and editing
// is disabled (the server ignores the stored record for lower tiers anyway).
export default function TipSettingsSection({ user }) {
  const toast = useToast();
  const tier = normalizePackage(user?.subscription_package);
  const allowed = tier !== 'starter';
  const vendorId = user?.id;
  const unclaimed = !!user?._is_unclaimed_listing;

  const [loading, setLoading] = useState(true);
  const [recordId, setRecordId] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [presets, setPresets] = useState('10, 15, 18, 20');
  const [pickupPresets, setPickupPresets] = useState('0, 5, 10');
  const [defaultPct, setDefaultPct] = useState('');
  const [basis, setBasis] = useState('pre_tax');
  const [allowCustom, setAllowCustom] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!vendorId) { setLoading(false); return; }
      try {
        const rows = await base44.entities.TipSettings.filter({ vendor_id: vendorId });
        if (!alive) return;
        const rec = (Array.isArray(rows) ? rows[0] : rows) || null;
        if (rec) {
          setRecordId(rec.id);
          setEnabled(rec.tips_enabled_online !== false);
          setPresets((rec.tip_presets || [10, 15, 18, 20]).join(', '));
          setPickupPresets((rec.tip_presets_pickup || [0, 5, 10]).join(', '));
          setDefaultPct(rec.tip_default == null ? '' : String(rec.tip_default));
          setBasis(rec.tip_basis || 'pre_tax');
          setAllowCustom(rec.allow_custom_tip !== false);
        }
      } catch (e) { /* stay at defaults */ }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [vendorId]);

  const parseList = (s) => (s || '').split(',').map((x) => parseFloat(x.trim())).filter((n) => isFinite(n) && n >= 0 && n <= 100);

  const save = async () => {
    if (!allowed) return;
    const tipPresets = parseList(presets);
    const tipPresetsPickup = parseList(pickupPresets);
    if (enabled && tipPresets.length === 0 && !allowCustom) {
      toast.toast({ title: 'Add at least one preset or enable custom tips', variant: 'destructive' });
      return;
    }
    const def = defaultPct === '' ? null : parseFloat(defaultPct);
    if (def != null && (!isFinite(def) || def <= 0)) {
      toast.toast({ title: 'Default tip must be blank or a positive percentage', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const payload = {
      vendor_id: vendorId,
      tips_enabled_online: enabled,
      tip_presets: tipPresets.length ? tipPresets : [10, 15, 18, 20],
      tip_presets_pickup: tipPresetsPickup,
      tip_default: def,
      tip_basis: basis,
      allow_custom_tip: allowCustom,
    };
    try {
      if (recordId) await base44.entities.TipSettings.update(recordId, payload);
      else {
        const created = await base44.entities.TipSettings.create(payload);
        setRecordId(created?.id || null);
      }
      toast.toast({ title: enabled ? 'Tips enabled for online checkout' : 'Tips turned off for online checkout' });
    } catch (e) {
      toast.toast({ title: 'Could not save tip settings', description: 'Please try again.', variant: 'destructive' });
    }
    setSaving(false);
  };

  if (!allowed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><HandCoins className="w-5 h-5 text-blue-600" />Customer Tips</CardTitle>
          <CardDescription>Let customers add a voluntary tip at checkout (Standard plan and above)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-2 bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm text-gray-700">
            <Lock className="w-4 h-4 mt-0.5 shrink-0 text-gray-500" />
            <span>Customer tips are available on the Standard plan and above. Upgrade your plan to enable them — {unclaimed ? 'claim your listing first.' : 'see the Billing tab.'}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (loading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HandCoins className="w-5 h-5 text-blue-600" />Customer Tips</CardTitle>
        <CardDescription>Let customers add a voluntary tip for their server or courier at online checkout. Tips are never taxed and never count as restaurant revenue — they're reported separately as staff payouts.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Tips at online checkout</p>
            <p className="text-sm text-gray-600">Shows a tip picker in the web menu and app checkout</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        {enabled && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tip presets — delivery &amp; dine-in</Label>
                <Input value={presets} onChange={(e) => setPresets(e.target.value)} placeholder="10, 15, 18, 20" />
                <p className="text-xs text-gray-500">Percentages, comma separated</p>
              </div>
              <div className="space-y-2">
                <Label>Tip presets — pickup</Label>
                <Input value={pickupPresets} onChange={(e) => setPickupPresets(e.target.value)} placeholder="0, 5, 10" />
                <p className="text-xs text-gray-500">Often lower for pickup. 0 shows a "No tip" choice</p>
              </div>
              <div className="space-y-2">
                <Label>Default selection (optional)</Label>
                <Input value={defaultPct} onChange={(e) => setDefaultPct(e.target.value)} placeholder="None — nothing preselected" inputMode="decimal" />
                <p className="text-xs text-gray-500">A preset preselected when checkout opens</p>
              </div>
              <div className="space-y-2">
                <Label>Tip basis</Label>
                <div className="flex gap-2 pt-1">
                  <Button type="button" size="sm" variant={basis === 'pre_tax' ? 'default' : 'outline'} onClick={() => setBasis('pre_tax')}>Pre-tax</Button>
                  <Button type="button" size="sm" variant={basis === 'post_tax' ? 'default' : 'outline'} onClick={() => setBasis('post_tax')}>Post-tax</Button>
                </div>
                <p className="text-xs text-gray-500">Tip % of subtotal (pre-tax) or subtotal + tax (post-tax)</p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Allow custom tip amounts</p>
                <p className="text-sm text-gray-600">Customer can type any dollar tip</p>
              </div>
              <Switch checked={allowCustom} onCheckedChange={setAllowCustom} />
            </div>
          </>
        )}

        <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save tip settings'}</Button>
      </CardContent>
    </Card>
  );
}