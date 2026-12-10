import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { renderReceiptHTML, buildKitchenTicket, buildCustomerReceipt, buildRiderSlip } from '@/lib/thermalPrint';

const SAMPLE_ORDER = {
  order_number: '1042', created_date: new Date().toISOString(), order_type: 'delivery',
  customer_name: 'Ayesha Khan', customer_phone: '+92 300 1234567', customer_address: 'House 12, Gulberg III, Lahore',
  items: [
    { name: 'Chicken Biryani', quantity: 2, variation: 'Large', addons: ['Extra raita', 'No onions'], subtotal: 700 },
    { name: 'نان', quantity: 2, subtotal: 100 },
  ],
  subtotal: 800, discount_amount: 0, delivery_fee: 100, tax_amount: 0, packaging_fee: 30,
  total_amount: 930, payment_method: 'cash', payment_status: 'pending', notes: 'Ring the bell twice',
};

export default function TemplatesTab({ user }) {
  const qc = useQueryClient();
  const { data: settingsList = [] } = useQuery({
    queryKey: ['print-settings', user?.id],
    queryFn: () => base44.entities.PrintSettings.filter({ vendor_id: user.id }),
    enabled: !!user?.id,
  });
  const { data: profile } = useQuery({
    queryKey: ['print-profile', user?.id],
    queryFn: async () => { const l = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id }); return Array.isArray(l) ? l[0] : l; },
    enabled: !!user?.id,
  });

  const existing = settingsList[0];
  const [s, setS] = useState(null);
  const [previewType, setPreviewType] = useState('kitchen');
  const [saving, setSaving] = useState(false);

  // Single initialization effect — keeps hook count constant across renders.
  // Hydrates from `existing` when present, otherwise seeds defaults once.
  useEffect(() => {
    if (existing) {
      setS({
        kitchen_trigger: existing.kitchen_trigger || 'received',
        receipt_trigger: existing.receipt_trigger || 'manual',
        rider_trigger: existing.rider_trigger || 'assignment',
        receipt_language: existing.receipt_language || 'en',
        drawer_on_cash: existing.drawer_on_cash !== false,
        drawer_on_card: existing.drawer_on_card === true,
        drawer_on_cash_refund: existing.drawer_on_cash_refund !== false,
        drawer_on_day_end: existing.drawer_on_day_end === true,
        drawer_require_pin_nosale: existing.drawer_require_pin_nosale === true,
        nosale_allowed_roles: existing.nosale_allowed_roles || ['admin'],
        nosale_alert_threshold: existing.nosale_alert_threshold || 0,
        templates: existing.templates || {},
      });
    } else if (settingsList && settingsList.length === 0 && !s) {
      setS({ kitchen_trigger: 'received', receipt_trigger: 'manual', rider_trigger: 'assignment', receipt_language: 'en',
        drawer_on_cash: true, drawer_on_card: false, drawer_on_cash_refund: true, drawer_on_day_end: false,
        drawer_require_pin_nosale: false, nosale_allowed_roles: ['admin'], nosale_alert_threshold: 0, templates: {} });
    }
  }, [existing, settingsList, s]);

  const profileLite = profile || { vendor_store_name: user?.vendor_store_name, vendor_currency: user?.vendor_currency || 'PKR', vendor_timezone: user?.vendor_timezone, vendor_phone: user?.vendor_phone, vendor_location: { address: '' }, vendor_tax: {} };
  const width = (profile && profile.design_config && profile.design_config.paper_width) || '80mm';
  const doc = useMemo(() => {
    if (!s) return null;
    const t = s.templates || {};
    if (previewType === 'kitchen') return buildKitchenTicket(SAMPLE_ORDER, profileLite, width, { templates: t });
    if (previewType === 'receipt') return buildCustomerReceipt(SAMPLE_ORDER, profileLite, width, { templates: t, taxId: user?.tax_id, taxIdLabel: user?.tax_id_label });
    return buildRiderSlip(SAMPLE_ORDER, profileLite, width, { templates: t });
  }, [previewType, s, profile, width]);

  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;

  const setT = (type, k, v) => setS((p) => ({ ...p, templates: { ...p.templates, [type]: { ...p.templates?.[type], [k]: v } } }));

  const save = async () => {
    setSaving(true);
    try {
      if (existing?.id) await base44.entities.PrintSettings.update(existing.id, s);
      else await base44.entities.PrintSettings.create({ ...s, vendor_id: user.id });
      toast.success('Settings saved');
      qc.invalidateQueries({ queryKey: ['print-settings'] });
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };

  const triggerOpts = (key) => ({
    kitchen: [['received', 'On order received'], ['accepted', 'On order accepted'], ['manual', 'Manual only']],
    receipt: [['accepted', 'On order accepted'], ['completed', 'On completion'], ['manual', 'Manual only']],
    rider: [['assignment', 'On rider assignment'], ['manual', 'Manual only']],
  }[key]);

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-5">
        <div className="space-y-3">
          <h4 className="font-medium text-sm">When things print</h4>
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
            Auto-print applies to network printers via the local bridge only. Browser printers always require a click.
          </p>
          {[
            ['Kitchen ticket', 'kitchen_trigger', 'kitchen'],
            ['Customer receipt', 'receipt_trigger', 'receipt'],
            ['Rider slip', 'rider_trigger', 'rider'],
          ].map(([label, key, grp]) => (
            <div key={key} className="flex items-center justify-between">
              <Label>{label}</Label>
              <Select value={s[key]} onValueChange={(v) => setS((p) => ({ ...p, [key]: v }))}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {triggerOpts(grp).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium text-sm">Kitchen ticket template</h4>
          <Toggle label="Large order number" checked={!!s.templates?.kitchen?.large_order_number} onChange={(v) => setT('kitchen', 'large_order_number', v)} />
          <Toggle label="Show order type" checked={s.templates?.kitchen?.show_order_type !== false} onChange={(v) => setT('kitchen', 'show_order_type', v)} />
          <Toggle label="Show time placed" checked={s.templates?.kitchen?.show_time !== false} onChange={(v) => setT('kitchen', 'show_time', v)} />
        </div>

        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium text-sm">Customer receipt template</h4>
          <Toggle label="Show logo" checked={!!s.templates?.receipt?.show_logo} onChange={(v) => setT('receipt', 'show_logo', v)} />
          <Toggle label="Show tax ID" checked={s.templates?.receipt?.show_tax_id !== false} onChange={(v) => setT('receipt', 'show_tax_id', v)} />
          {!(profile?.tax_id || user?.tax_id) && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
              No tax ID set yet — add one in Store Settings (Fees &amp; Taxes) to print it on receipts.
            </p>
          )}
          <Toggle label="Show review QR / link" checked={!!s.templates?.receipt?.show_review_qr} onChange={(v) => setT('receipt', 'show_review_qr', v)} />
          <div className="space-y-1">
            <Label>Footer message</Label>
            <Input value={s.templates?.receipt?.footer_text || ''} onChange={(e) => setT('receipt', 'footer_text', e.target.value)} placeholder="Thank you for your visit!" />
          </div>
          <div className="space-y-1">
            <Label>Social handles</Label>
            <Input value={s.templates?.receipt?.social_handles || ''} onChange={(e) => setT('receipt', 'social_handles', e.target.value)} placeholder="@orderflow · fb.com/yourstore" />
          </div>
        </div>

        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium text-sm">Rider slip template</h4>
          <Toggle label="Show maps link / QR" checked={s.templates?.rider?.show_maps_qr !== false} onChange={(v) => setT('rider', 'show_maps_qr', v)} />
          <Toggle label="Large cash-to-collect" checked={s.templates?.rider?.large_cash !== false} onChange={(v) => setT('rider', 'large_cash', v)} />
        </div>

        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium text-sm">Cash drawer</h4>
          <p className="text-xs text-gray-500">A drawer connects to a network printer's RJ11 port and opens on an ESC/POS kick command. Browser printers cannot drive a drawer.</p>
          <Toggle label="Open on cash payment (recommended)" checked={s.drawer_on_cash} onChange={(v) => setS((p) => ({ ...p, drawer_on_cash: v }))} />
          <div>
            <Toggle label="Open on card / digital payment" checked={s.drawer_on_card} onChange={(v) => setS((p) => ({ ...p, drawer_on_card: v }))} />
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mt-1">
              Off by default — a drawer that opens on every card payment is a theft risk and an annoyance. Cash is the only payment type that needs the drawer. Enable only if your workflow requires it.
            </p>
          </div>
          <Toggle label="Open on cash refund" checked={s.drawer_on_cash_refund} onChange={(v) => setS((p) => ({ ...p, drawer_on_cash_refund: v }))} />
          <Toggle label="Open at Day End close" checked={s.drawer_on_day_end} onChange={(v) => setS((p) => ({ ...p, drawer_on_day_end: v }))} />
        </div>

        <div className="space-y-3 border-t pt-4">
          <h4 className="font-medium text-sm">No Sale (manual drawer-open)</h4>
          <p className="text-xs text-gray-500">Every No Sale is recorded in Cash Management as a loss-prevention signal. A spike by one staff member on one shift is exactly what the variance report surfaces.</p>
          <Toggle label="Require staff PIN for No Sale" checked={s.drawer_require_pin_nosale} onChange={(v) => setS((p) => ({ ...p, drawer_require_pin_nosale: v }))} />
          <div className="space-y-1">
            <Label>Allowed roles</Label>
            <div className="flex flex-wrap gap-2">
              {['admin', 'manager', 'user'].map((r) => (
                <button key={r} type="button" onClick={() => setS((p) => ({ ...p, nosale_allowed_roles: (p.nosale_allowed_roles || []).includes(r) ? (p.nosale_allowed_roles || []).filter((x) => x !== r) : [...(p.nosale_allowed_roles || []), r] }))}
                  className={`px-3 py-1.5 rounded-full text-sm border capitalize ${(s.nosale_allowed_roles || []).includes(r) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300'}`}>
                  {r === 'admin' ? 'owner' : r}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <Label>No-sale alert threshold per session</Label>
            <Input type="number" min={0} value={s.nosale_alert_threshold || 0} onChange={(e) => setS((p) => ({ ...p, nosale_alert_threshold: Number(e.target.value) }))} />
            <p className="text-xs text-gray-500">Warn when a single session exceeds this many No Sales. 0 = off.</p>
          </div>
        </div>

        <Button onClick={save} disabled={saving}><Save className="w-4 h-4 mr-2" />{saving ? 'Saving…' : 'Save settings'}</Button>
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          {['kitchen', 'receipt', 'rider'].map((t) => (
            <Button key={t} size="sm" variant={previewType === t ? 'default' : 'outline'} onClick={() => setPreviewType(t)} className="capitalize">{t}</Button>
          ))}
        </div>
        <div className="border rounded-lg bg-gray-100 p-4 flex justify-center">
          <iframe title="preview" srcDoc={renderReceiptHTML(doc, profileLite)} className="bg-white shadow" style={{ width: width, height: 420, border: 0 }} />
        </div>
        <p className="text-xs text-gray-500 text-center">Live preview at {width}</p>
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-700">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}