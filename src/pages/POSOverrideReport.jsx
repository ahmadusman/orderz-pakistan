import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ShieldAlert, TrendingUp, TrendingDown, Receipt, Save } from 'lucide-react';
import { toast } from '@/lib/dialogs';
import { sumOverrideValue } from '@/lib/overrideAudit';

const money = (currency, n) => `${currency} ${(Number(n) || 0).toFixed(2)}`;

export default function POSOverrideReport() {
  const qc = useQueryClient();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [terminal, setTerminal] = useState('all');
  const [itemQuery, setItemQuery] = useState('');
  const [thresholdInput, setThresholdInput] = useState('');

  const { data: overrides = [], isLoading } = useQuery({
    queryKey: ['pos-overrides-report'],
    queryFn: () => base44.entities.POSPriceOverride.filter({}, '-created_date', 1000),
    staleTime: 60 * 1000,
  });

  const { data: printSettings } = useQuery({
    queryKey: ['pos-overrides-print-settings'],
    queryFn: async () => {
      const list = await base44.entities.PrintSettings.filter({});
      return Array.isArray(list) ? list[0] : list;
    },
    staleTime: 60 * 1000,
  });

  React.useEffect(() => {
    if (printSettings) setThresholdInput(String(printSettings.pos_override_alert_threshold ?? 0));
  }, [printSettings]);

  const { data: me } = useQuery({
    queryKey: ['pos-overrides-me'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000,
  });
  const currency = me?.vendor_currency || 'USD';

  const terminals = useMemo(() => {
    const map = new Map();
    for (const o of overrides) {
      if (o.terminal_id) map.set(o.terminal_id, o.terminal_name || o.terminal_id);
    }
 return Array.from(map, ([id, name]) => ({ id, name }));
  }, [overrides]);

  const filtered = useMemo(() => {
    const fromMs = from ? new Date(from).getTime() : null;
    const toMs = to ? new Date(to).getTime() + 86400000 : null;
    return overrides.filter((o) => {
      const t = new Date(o.created_date).getTime();
      if (fromMs && t < fromMs) return false;
      if (toMs && t > toMs) return false;
      if (terminal !== 'all' && o.terminal_id !== terminal) return false;
      if (itemQuery && !((o.item_name || '').toLowerCase().includes(itemQuery.toLowerCase()))) return false;
      return true;
    });
  }, [overrides, from, to, terminal, itemQuery]);

  const stats = useMemo(() => {
    // ONE source for the override figure: the same overrideAudit helper Day
    // End uses, summing the same POSPriceOverride log.
    const totalValue = sumOverrideValue(filtered);
    const netDelta = filtered.reduce((s, o) => s + (Number(o.delta) || 0), 0);
    const orders = new Set(filtered.map((o) => o.order_id)).size;
    return { totalValue, netDelta, count: filtered.length, orders };
  }, [filtered]);

  const byStaff = useMemo(() => {
    const map = new Map();
    for (const o of filtered) {
      const key = o.staff_name || '—';
      if (!map.has(key)) map.set(key, { name: key, value: 0, count: 0 });
      const r = map.get(key);
      r.value += Math.abs(Number(o.override_value) || 0);
      r.count += 1;
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const byItem = useMemo(() => {
    const map = new Map();
    for (const o of filtered) {
      const key = o.item_name || '—';
      if (!map.has(key)) map.set(key, { name: key, value: 0, count: 0 });
      const r = map.get(key);
      r.value += Math.abs(Number(o.override_value) || 0);
      r.count += 1;
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const saveThreshold = async () => {
    const val = Number(thresholdInput) || 0;
    try {
      if (printSettings?.id) {
        await base44.entities.PrintSettings.update(printSettings.id, { pos_override_alert_threshold: val });
      } else {
        const me = await base44.auth.me();
        await base44.entities.PrintSettings.create({ vendor_id: me.id, pos_override_alert_threshold: val });
      }
      qc.invalidateQueries({ queryKey: ['pos-overrides-print-settings'] });
      toast.success('Override alert threshold saved');
    } catch (e) {
      toast.error('Could not save threshold');
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-3">
        <ShieldAlert className="w-7 h-7 text-amber-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">POS Price Overrides</h1>
          <p className="text-sm text-gray-500">
            Every manual price change at the point of sale — by staff member, terminal, item, shift and date.
            Overrides are append-only and appear in the staff audit trail.
          </p>
        </div>
      </div>

      {/* Threshold control */}
      <Card>
        <CardHeader><CardTitle className="text-base">Alert threshold</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="threshold">Alert when override value in a business day exceeds</Label>
            <Input
              id="threshold"
              type="number"
              min="0"
              step="0.01"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              className="w-48"
            />
          </div>
          <Button onClick={saveThreshold}><Save className="w-4 h-4 mr-1" />Save</Button>
          <p className="text-xs text-gray-500">0 = off. When exceeded, a warning appears on the dashboard. Mirrors no-sale tracking — the action stays available, the pattern becomes visible.</p>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Terminal</Label>
            <Select value={terminal} onValueChange={setTerminal}>
              <SelectTrigger><SelectValue placeholder="All terminals" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All terminals</SelectItem>
                {terminals.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Item</Label>
            <Input placeholder="Search item name" value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total value overridden" value={money(currency, stats.totalValue)} tone="amber" />
        <StatCard label="Net price difference" value={money(currency, stats.netDelta)} tone={stats.netDelta >= 0 ? 'green' : 'red'} icon={stats.netDelta >= 0 ? TrendingUp : TrendingDown} />
        <StatCard label="Override events" value={String(stats.count)} tone="blue" />
        <StatCard label="Orders affected" value={String(stats.orders)} tone="slate" />
      </div>

      {/* Grouped totals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GroupTable title="By staff / terminal" rows={byStaff} currency={currency} />
        <GroupTable title="By item" rows={byItem} currency={currency} />
      </div>

      {/* Detail table */}
      <Card>
        <CardHeader><CardTitle className="text-base">Override log <span className="text-gray-400 font-normal">({filtered.length})</span></CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-gray-500">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-500">No price overrides in the selected range.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-gray-500 border-b">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Staff / Terminal</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3 text-right">Expected</th>
                    <th className="py-2 pr-3 text-right">Supplied</th>
                    <th className="py-2 pr-3 text-right">Delta</th>
                    <th className="py-2 pr-3">Shift</th>
                    <th className="py-2 pr-3">Order</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => (
                    <tr key={o.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap text-gray-600">{new Date(o.created_date).toLocaleString()}</td>
                      <td className="py-2 pr-3">{o.staff_name || '—'}{o.terminal_name ? <span className="text-gray-400"> · {o.terminal_name}</span> : null}</td>
                      <td className="py-2 pr-3">{o.item_name}</td>
                      <td className="py-2 pr-3 text-right">{money(currency, o.expected_subtotal)}</td>
                      <td className="py-2 pr-3 text-right">{money(currency, o.supplied_subtotal)}</td>
                      <td className={`py-2 pr-3 text-right font-medium ${Number(o.delta) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {Number(o.delta) >= 0 ? '+' : ''}{money(currency, o.delta)}
                      </td>
                      <td className="py-2 pr-3 text-gray-600">{o.shift_label || '—'}</td>
                      <td className="py-2 pr-3 text-gray-500">{o.order_number || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, tone, icon: Icon }) {
  const tones = {
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    slate: 'bg-slate-50 text-slate-700 border-slate-200',
  };
  return (
    <div className={`rounded-xl border p-4 ${tones[tone] || tones.slate}`}>
      <div className="flex items-center gap-2">
        {Icon ? <Icon className="w-4 h-4" /> : <Receipt className="w-4 h-4" />}
        <p className="text-xs font-medium uppercase tracking-wide opacity-80">{label}</p>
      </div>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );
}

function GroupTable({ title, rows, currency }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500">None.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-gray-500 border-b">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3 text-right">Events</th>
                <th className="py-2 pr-3 text-right">Value overridden</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b last:border-0">
                  <td className="py-2 pr-3">{r.name}</td>
                  <td className="py-2 pr-3 text-right">{r.count}</td>
                  <td className="py-2 pr-3 text-right font-medium">{money(currency, r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}