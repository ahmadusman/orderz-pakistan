import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { vendorScope } from '@/lib/vendorScope';
import { formatMoney } from '@/lib/businessDay';
import { Badge } from '@/components/ui/badge';
import Skeleton from '@/components/dashboard/Skeleton';
import EmptyState from '@/components/dashboard/EmptyState';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Undo2, XCircle, Banknote, AlertTriangle } from 'lucide-react';

// Refunds & cancellations log — the vendor-wide audit view of money that left
// the till. Refunds come from the append-only Refund entity; cancellations
// from the frozen cancellation record on each order. Previously this history
// was only reachable one order at a time inside Order Management.
export default function RefundsCancellationsLog() {
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const vendorId = user?.id;
  const currency = user?.vendor_currency || 'USD';

  const refundsQ = useQuery({
    queryKey: ['money-refund-log', vendorId],
    queryFn: () => base44.entities.Refund.filter(
      // All statuses: failed refunds must be listed here too (marked, never
      // counted) — previously they lived only in a toast and order History.
      vendorScope(vendorId),
      '-created_date',
      200
    ),
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  const cancelsQ = useQuery({
    queryKey: ['money-cancellation-log', vendorId],
    queryFn: () => base44.entities.Order.filter(
      vendorScope(vendorId, { status: 'cancelled' }),
      '-created_date',
      200
    ),
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  // Delivered orders feed two audit lists: COD shortfalls (customer handed
  // over less than the total — recorded on the order, never the rider) and
  // unpaid deliveries (delivered with nothing collected — these can never
  // quietly disappear; they stay visible here until settled or refunded).
  const deliveredQ = useQuery({
    queryKey: ['money-delivered-log', vendorId],
    queryFn: () => base44.entities.Order.filter(
      vendorScope(vendorId, { status: 'delivered' }),
      '-created_date',
      200
    ),
    enabled: !!vendorId,
    staleTime: 30 * 1000,
  });

  const allRefunds = refundsQ.data || [];
  // Only succeeded refunds count toward money that left the till. Failed
  // attempts are listed for follow-up but excluded from every total.
  const refunds = allRefunds.filter((r) => r.status === 'succeeded');
  const failedRefunds = allRefunds.filter((r) => r.status === 'failed');
  const cancelled = useMemo(
    () => (cancelsQ.data || []).filter((o) => o.cancellation),
    [cancelsQ.data]
  );
  const codShortfalls = useMemo(
    () => (deliveredQ.data || []).filter((o) => Number(o.cod_shortfall?.amount) > 0),
    [deliveredQ.data]
  );
  const unpaidDeliveries = useMemo(
    () => (deliveredQ.data || []).filter((o) => o.payment_status === 'pending' && !o.cod_shortfall),
    [deliveredQ.data]
  );

  const totalRefunded = refunds.reduce((s, r) => s + (r.amount || 0), 0);
  const cancelledValue = cancelled.reduce((s, o) => s + (o.total_amount || 0) - (o.refund_total || 0), 0);
  const shortfallTotal = codShortfalls.reduce((s, o) => s + (Number(o.cod_shortfall?.amount) || 0), 0);
  const unpaidValue = unpaidDeliveries.reduce((s, o) => s + (Number(o.total_amount) || 0) - (Number(o.refund_total) || 0), 0);

  if (resolvingVendor || refundsQ.isLoading || cancelsQ.isLoading) {
    return <div className="p-4 md:p-6 grid gap-4 lg:grid-cols-2">
      <Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" />
    </div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Refunds &amp; Cancellations</h1>
        <p className="text-sm text-gray-500">
          Every refund issued and every order cancelled — money that left the till, newest first.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Refunds */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Undo2 className="w-4 h-4 text-gray-500" />
              <h2 className="font-semibold text-gray-900">Refunds</h2>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{formatMoney(currency, totalRefunded)}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                {refunds.length} record{refunds.length === 1 ? '' : 's'}
                {failedRefunds.length > 0 && ` · ${failedRefunds.length} failed`}
              </p>
            </div>
          </div>
          {allRefunds.length === 0 ? (
            <EmptyState icon={Undo2} title="No refunds issued" description="Refunds you issue from Order Management will be logged here." />
          ) : (
            <ul className="divide-y divide-gray-100 max-h-[480px] overflow-y-auto">
              {allRefunds.map((r) => {
                const failed = r.status === 'failed';
                return (
                  <li key={r.id} className="px-4 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">
                        {r.order_number || 'Order'} {r.is_full && !failed && <Badge className="bg-gray-100 text-gray-600 ml-1">full</Badge>}
                        {failed && <Badge className="bg-red-50 text-red-600 ml-1">failed — no money moved</Badge>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {r.reason}{r.note ? ` — ${r.note}` : ''}
                        {failed && r.failure_message ? ` — ${r.failure_message}` : ''}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {new Date(r.issued_at || r.created_date).toLocaleString()} · {r.actor_name || '—'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {failed ? (
                        <p className="font-semibold text-gray-400 line-through">{formatMoney(currency, r.amount)}</p>
                      ) : (
                        <p className="font-semibold text-red-600">-{formatMoney(currency, r.amount)}</p>
                      )}
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {r.mode === 'connected' ? (r.provider || 'online') : r.destination}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Cancellations */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <XCircle className="w-4 h-4 text-gray-500" />
              <h2 className="font-semibold text-gray-900">Cancellations</h2>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{cancelled.length} order{cancelled.length === 1 ? '' : 's'}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">{formatMoney(currency, cancelledValue)} value</p>
            </div>
          </div>
          {cancelled.length === 0 ? (
            <EmptyState icon={XCircle} title="No cancelled orders" description="Orders you cancel will appear here with who cancelled them and why." />
          ) : (
            <ul className="divide-y divide-gray-100 max-h-[480px] overflow-y-auto">
              {cancelled.map((o) => (
                <li key={o.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{o.order_number} · {o.customer_name || 'Customer'}</p>
                    <p className="text-xs text-gray-500">
                      {o.cancellation.reason || 'No reason recorded'}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(o.cancellation.cancelled_at || o.created_date).toLocaleString()} · {o.cancellation.cancelled_by_name || o.cancellation.initiator || '—'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-gray-900">{formatMoney(currency, o.total_amount)}</p>
                    <Badge className="bg-gray-100 text-gray-600 mt-0.5">{o.cancellation.initiator || 'cancelled'}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* COD shortfalls & unpaid deliveries — the two states that must never
          quietly disappear. Shortfalls: the customer handed over less than the
          total; the gap lives on the ORDER, never the rider. Unpaid
          deliveries: delivered with nothing collected. */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Banknote className="w-4 h-4 text-gray-500" />
              <h2 className="font-semibold text-gray-900">COD shortfalls</h2>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{formatMoney(currency, shortfallTotal)}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">
                {codShortfalls.length} order{codShortfalls.length === 1 ? '' : 's'} · uncollected at delivery
              </p>
            </div>
          </div>
          {codShortfalls.length === 0 ? (
            <EmptyState icon={Banknote} title="No short collections" description="If a rider collects less than the order total, the gap is recorded here with its reason — against the customer's order, never the rider." />
          ) : (
            <ul className="divide-y divide-gray-100 max-h-[480px] overflow-y-auto">
              {codShortfalls.map((o) => (
                <li key={o.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{o.order_number} · {o.customer_name || 'Customer'}</p>
                    <p className="text-xs text-gray-500">{o.cod_shortfall.reason || 'No reason recorded'}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Collected {formatMoney(currency, o.amount_paid)} of {formatMoney(currency, o.total_amount)} · {new Date(o.cod_shortfall.recorded_at || o.created_date).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-amber-600">-{formatMoney(currency, o.cod_shortfall.amount)}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">customer owes</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-gray-500" />
              <h2 className="font-semibold text-gray-900">Unpaid deliveries</h2>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{unpaidDeliveries.length} order{unpaidDeliveries.length === 1 ? '' : 's'}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">{formatMoney(currency, unpaidValue)} outstanding</p>
            </div>
          </div>
          {unpaidDeliveries.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="No unpaid deliveries" description="Delivered orders where nothing was collected stay listed here until settled — they cannot quietly disappear." />
          ) : (
            <ul className="divide-y divide-gray-100 max-h-[480px] overflow-y-auto">
              {unpaidDeliveries.map((o) => (
                <li key={o.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{o.order_number} · {o.customer_name || 'Customer'}</p>
                    <p className="text-xs text-gray-500">Delivered with nothing collected</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(o.created_date).toLocaleString()}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-gray-900">{formatMoney(currency, o.total_amount)}</p>
                    <Badge className="bg-amber-50 text-amber-700 mt-0.5">unpaid</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}