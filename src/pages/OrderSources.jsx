import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EmptyState from '@/components/dashboard/EmptyState';
import Skeleton from '@/components/dashboard/Skeleton';
import {
  ArrowLeft, BarChart3, Download, Settings as SettingsIcon, TrendingUp, TrendingDown,
  ArrowRightLeft, Sparkles, Info, ArrowUp, ArrowDown,
} from 'lucide-react';
import {
  BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import {
  computeReport, periodFromPreset, resolveRates, SOURCE_LABELS, PLATFORM_LABELS,
  DIRECT_COLOR, AGGREGATOR_COLOR, familyOf,
} from '@/lib/orderSources';
import { formatMoney } from '@/lib/businessDay';
import { useVendorOrders } from '@/hooks/useVendorOrders';
import CommissionRatesDialog from '@/components/ordersources/CommissionRatesDialog';
import TruncatedWarning from '@/components/dashboard/TruncatedWarning';

const fmtPct = (n) => `${(n * 100).toFixed(1)}%`;

export default function OrderSources() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [preset, setPreset] = useState('week');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [ratesOpen, setRatesOpen] = useState(false);

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: vendorOrders, isLoading } = useVendorOrders(user?.id);
  const orders = vendorOrders?.orders || [];

  const rates = resolveRates(user?.aggregator_commission_rates);
  const currency = user?.vendor_currency || 'USD';
  const tz = user?.vendor_timezone || 'UTC';
  const rolloverTime = user?.day_end_settings?.day_rollover_time || '04:00';

  const report = useMemo(() => {
    if (!user || !orders.length) return null;
    const w = periodFromPreset(preset, tz, rolloverTime, customStart, customEnd);
    return computeReport(orders, { ...w, rates, currency });
  }, [orders, user, preset, customStart, customEnd, rates, currency, tz, rolloverTime]);

  const handleExport = async () => {
    try {
      const res = await base44.functions.invoke('orderSources', {
        action: 'export', preset,
        ...(preset === 'custom' ? { start: customStart, end: customEnd } : {}),
      });
      const blob = new Blob([res.data], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `order_sources_${preset}.csv`;
      document.body.appendChild(a); a.click(); URL.revokeObjectURL(url); a.remove();
    } catch (e) {
      // fall back silently — the on-screen figures are still visible
    }
  };

  const handleBackfill = async () => {
    try {
      const res = await base44.functions.invoke('orderSources', { action: 'backfill' });
      const d = res.data;
      if (d?.ok) {
        const msg = `Tagged ${d.updated} historical orders. ${d.stillUnknown} online orders remain Unknown (we don't guess).`;
        // simple toast via existing lib
        const { toast } = await import('@/lib/dialogs');
        toast.success(msg);
      }
    } catch (e) {
      const { toast } = await import('@/lib/dialogs');
      toast.error('Backfill failed: ' + e.message);
    }
  };

  if (resolvingVendor || !user) return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ArrowRightLeft className="w-6 h-6 text-blue-600" />
              Order Sources
            </h1>
            <p className="text-gray-600 text-sm">Where your orders come from — and what you keep by going direct.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={preset} onValueChange={setPreset}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>
          {preset === 'custom' && (
            <>
              <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="w-40" />
              <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="w-40" />
            </>
          )}
          <Button variant="outline" size="sm" onClick={() => setRatesOpen(true)} className="flex items-center gap-1">
            <SettingsIcon className="w-4 h-4" /> Rates
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} className="flex items-center gap-1">
            <Download className="w-4 h-4" /> Export
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !report ? (
        <Card><CardContent className="py-16">
          <EmptyState icon={BarChart3} title="No orders yet" description="Your direct vs aggregator split will appear here once orders start coming in." />
        </CardContent></Card>
      ) : (
        <>
          <TruncatedWarning truncated={vendorOrders?.truncated} />
          {/* Headline: direct vs aggregator */}
          <div className="grid md:grid-cols-2 gap-4">
            <Card className="border border-gray-200">
              <CardHeader className="pb-2">
                <CardDescription>Direct orders — your own channels</CardDescription>
                <CardTitle className="text-3xl">{formatMoney(currency, report.headline.directRev)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline gap-3 text-sm text-gray-600">
                  <span className="font-semibold text-gray-900">{report.headline.directOrders} orders</span>
                  <span className="text-blue-600 font-medium">{fmtPct(report.headline.directPct)} of revenue</span>
                </div>
                <div className="mt-3 h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${report.headline.directPct * 100}%` }} />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-gray-200">
              <CardHeader className="pb-2">
                <CardDescription>Aggregator orders — marketplaces</CardDescription>
                <CardTitle className="text-3xl">{formatMoney(currency, report.headline.aggRev)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline gap-3 text-sm text-gray-600">
                  <span className="font-semibold text-gray-900">{report.headline.aggOrders} orders</span>
                  <span className="text-slate-500 font-medium">{fmtPct(report.headline.aggPct)} of revenue</span>
                </div>
                <div className="mt-3 h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full bg-slate-400" style={{ width: `${report.headline.aggPct * 100}%` }} />
                </div>
                {report.platformRows.length > 0 && (
                  <div className="mt-3 text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-1">
                    {report.platformRows.map((p) => (
                      <span key={p.platform}>{p.label}: {formatMoney(currency, p.revenue)} @ {p.rate}%</span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Savings estimate */}
          <Card className="border border-blue-200 bg-blue-50/50">
            <CardContent className="py-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
              <div className="text-sm">
                <p className="font-semibold text-gray-900">
                  You would have paid an estimated {formatMoney(currency, report.headline.savings)} in aggregator commission this period for these direct orders.
                </p>
                <p className="text-gray-500 mt-0.5">
                  Based on direct order value × {report.headline.appliedRate}% ({report.headline.rateBasis}). Set your actual rates with the Rates button above.
                  {report.headline.aggCommission > 0 && ` Aggregator commission paid this period: ~${formatMoney(currency, report.headline.aggCommission)}.`}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Breakdown by source */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Breakdown by source</CardTitle>
              <CardDescription>Sorted by revenue. Aggregator expands to each platform below.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-500 border-b">
                      <th className="py-2 font-medium">Source</th>
                      <th className="py-2 font-medium text-right">Orders</th>
                      <th className="py-2 font-medium text-right">Revenue</th>
                      <th className="py-2 font-medium text-right">Share</th>
                      <th className="py-2 font-medium text-right">Avg order</th>
                      <th className="py-2 font-medium text-right">vs prev</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.source} className="border-b last:border-0">
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${r.family === 'direct' ? 'bg-blue-600' : r.family === 'aggregator' ? 'bg-slate-400' : 'bg-gray-300'}`} />
                            <span className="font-medium text-gray-900">{r.label}</span>
                            {r.family === 'unknown' && <Badge variant="outline" className="text-xs">Unknown</Badge>}
                          </div>
                        </td>
                        <td className="py-2.5 text-right">{r.orders}</td>
                        <td className="py-2.5 text-right font-medium">{formatMoney(currency, r.revenue)}</td>
                        <td className="py-2.5 text-right text-gray-600">{fmtPct(r.share)}</td>
                        <td className="py-2.5 text-right text-gray-600">{formatMoney(currency, r.aov)}</td>
                        <td className="py-2.5 text-right">
                          {r.revChange === null ? (
                            <span className="text-gray-400">—</span>
                          ) : (
                            <span className={`inline-flex items-center gap-0.5 ${r.revChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                              {r.revChange >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                              {Math.abs(r.revChange).toFixed(1)}%
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {report.rows.length === 0 && (
                      <tr><td colSpan={6} className="py-10"><EmptyState icon={BarChart3} title="No orders in this period" description="Pick a different period to see your source split." /></td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {report.platformRows.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Aggregator platforms</p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 border-b">
                        <th className="py-2 font-medium">Platform</th>
                        <th className="py-2 font-medium text-right">Orders</th>
                        <th className="py-2 font-medium text-right">Revenue</th>
                        <th className="py-2 font-medium text-right">Your rate</th>
                        <th className="py-2 font-medium text-right">Est. commission</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.platformRows.map((p) => (
                        <tr key={p.platform} className="border-b last:border-0">
                          <td className="py-2.5 font-medium">{p.label}</td>
                          <td className="py-2.5 text-right">{p.orders}</td>
                          <td className="py-2.5 text-right">{formatMoney(currency, p.revenue)}</td>
                          <td className="py-2.5 text-right text-gray-600">{p.rate}%</td>
                          <td className="py-2.5 text-right font-medium text-slate-600">{formatMoney(currency, p.commission)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {report.unknownOrders > 0 && (
                <div className="mt-4 flex items-start gap-2 text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <Info className="w-4 h-4 mt-0.5 shrink-0" />
                  <p>
                    {report.unknownOrders} orders ({formatMoney(currency, report.unknownRev)}) are tagged <span className="font-medium">Unknown</span> — their source couldn't be derived reliably. New orders are tagged automatically; historical online orders can't be split without guessing.
                    <button onClick={handleBackfill} className="ml-1 text-blue-600 underline hover:text-blue-700">Tag historical counter/kiosk/table orders</button>
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Trend */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Source mix over time</CardTitle>
              <CardDescription>Direct (blue) vs aggregator (slate) across the period — watch your direct share grow.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.trend.every((d) => d.direct === 0 && d.aggregator === 0) ? (
                <div className="h-48 flex items-center justify-center">
                  <EmptyState icon={TrendingUp} title="No data yet" description="Your source mix trend will chart here." />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={report.trend} stackOffset="expand">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                    <Tooltip formatter={(v) => formatMoney(currency, v)} />
                    <Legend />
                    <Bar dataKey="direct" stackId="a" name="Direct" fill={DIRECT_COLOR} />
                    <Bar dataKey="aggregator" stackId="a" name="Aggregator" fill={AGGREGATOR_COLOR} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-4">
            {/* New vs returning by source */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">New vs returning by source</CardTitle>
                <CardDescription>Aggregators acquire customers expensively; direct channels keep them cheaply.</CardDescription>
              </CardHeader>
              <CardContent>
                {report.newReturning.length === 0 ? (
                  <EmptyState icon={BarChart3} title="No customers yet" description="New vs returning splits by channel appear here." />
                ) : (
                  <div className="space-y-3">
                    {report.newReturning.map((n) => {
                      const total = n.new + n.returning;
                      const newPct = total ? (n.new / total) * 100 : 0;
                      return (
                        <div key={n.source}>
                          <div className="flex items-center justify-between text-sm mb-1">
                            <span className="font-medium text-gray-900">{n.label}</span>
                            <span className="text-gray-500">{n.new} new · {n.returning} returning</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 overflow-hidden flex">
                            <div className="h-full bg-blue-600" style={{ width: `${newPct}%` }} />
                            <div className="h-full bg-slate-300" style={{ width: `${100 - newPct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AOV by source */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Average order value by source</CardTitle>
                <CardDescription>Direct orders are typically higher value — see if that holds for you.</CardDescription>
              </CardHeader>
              <CardContent>
                {report.rows.length === 0 ? (
                  <EmptyState icon={BarChart3} title="No data" description="AOV by channel appears here." />
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={report.rows.filter((r) => r.orders > 0)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" fontSize={11} tickFormatter={(v) => formatMoney(currency, v)} />
                      <YAxis type="category" dataKey="label" width={110} fontSize={11} />
                      <Tooltip formatter={(v) => formatMoney(currency, v)} />
                      <Bar dataKey="aov" name="AOV" radius={[0, 4, 4, 0]}>
                        {report.rows.filter((r) => r.orders > 0).map((r, i) => (
                          <Cell key={i} fill={familyOf(r.source) === 'aggregator' ? AGGREGATOR_COLOR : DIRECT_COLOR} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <CommissionRatesDialog open={ratesOpen} onOpenChange={setRatesOpen} user={user} />
    </div>
  );
}