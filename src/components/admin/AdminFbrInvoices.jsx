import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import moment from 'moment';

// ADMIN — FBR INVOICES
//
// Every sale that went through FBR Digital Invoicing, across all vendors, with
// the state FBR left it in. A stuck sale (queued while FBR was unreachable, or
// failed on a validation error) can be re-sent here; the retry runs the same
// server-side path as the automatic reporting, which never invoices a sale twice.
const PAGE_SIZE = 50;

const STATUS_OPTIONS = [
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'Queued' },
  { value: 'reported', label: 'Reported' },
  { value: 'not_sent', label: 'Not sent' },
  { value: 'all', label: 'All statuses' },
];

const STATUS_CLASS = {
  failed: 'bg-red-100 text-red-700 border-red-200',
  queued: 'bg-amber-100 text-amber-800 border-amber-200',
  reported: 'bg-green-100 text-green-700 border-green-200',
  not_sent: 'bg-gray-100 text-gray-600 border-gray-200',
};

const statusLabel = (s) => ({ failed: 'Failed', queued: 'Queued', reported: 'Reported', not_sent: 'Not sent' }[s] || s || 'Not sent');

// FBR's own complaint, wherever the stored response keeps it.
function errorText(order) {
  const r = order?.fbr_response;
  if (!r || typeof r !== 'object') return '';
  if (Array.isArray(r.errors) && r.errors.length) return r.errors.join(' · ');
  if (r.error) return String(r.error);
  const inner = r.response;
  if (inner && typeof inner === 'object') {
    if (inner.error) return String(inner.error);
    if (inner.errorCode) return String(inner.errorCode);
  }
  if (r.http_status) return `HTTP ${r.http_status}`;
  return '';
}

export default function AdminFbrInvoices() {
  const [status, setStatus] = useState('failed');
  const [orders, setOrders] = useState([]);
  const [vendors, setVendors] = useState({});
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retrying, setRetrying] = useState(null);

  // Store names for the vendor column — one lookup per page, never per row.
  const resolveVendors = async (items) => {
    const ids = [...new Set(items.map((o) => o.vendor_id).filter(Boolean))];
    if (!ids.length) return {};
    const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: { $in: ids } });
    const list = Array.isArray(profiles) ? profiles : profiles?.items || [];
    const map = {};
    list.forEach((p) => { map[p.vendor_id] = p.vendor_store_name || ''; });
    return map;
  };

  useEffect(() => {
    let live = true;
    setLoading(true);
    setOrders([]);
    setCursor(null);
    setHasMore(false);
    (async () => {
      try {
        const query = status === 'all' ? {} : { fbr_status: status };
        const page = await base44.entities.Order.filter(query, { sort: '-created_date', limit: PAGE_SIZE });
        if (!live) return;
        const items = page?.items || [];
        setOrders(items);
        setCursor(page?.next_cursor || null);
        setHasMore(!!page?.has_more);
        const map = await resolveVendors(items);
        if (live) setVendors((prev) => ({ ...prev, ...map }));
      } catch (e) {
        if (live) toast.error(e?.message || 'Could not load FBR invoices.');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [status]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const query = status === 'all' ? {} : { fbr_status: status };
      const page = await base44.entities.Order.filter(query, { sort: '-created_date', limit: PAGE_SIZE, cursor });
      const items = page?.items || [];
      setOrders((prev) => [...prev, ...items]);
      setCursor(page?.next_cursor || null);
      setHasMore(!!page?.has_more);
      const map = await resolveVendors(items);
      setVendors((prev) => ({ ...prev, ...map }));
    } catch (e) {
      toast.error(e?.message || 'Could not load more.');
    } finally {
      setLoadingMore(false);
    }
  };

  const retry = async (order) => {
    setRetrying(order.id);
    try {
      const res = await base44.functions.invoke('reportInvoiceToFBR', { order_id: order.id });
      const data = res.data || {};
      const fresh = await base44.entities.Order.get(order.id).catch(() => null);
      if (fresh) setOrders((prev) => prev.map((o) => (o.id === fresh.id ? fresh : o)));

      if (data.status === 'reported') toast.success(`FBR invoice ${data.invoice_number || ''} issued.`);
      else if (data.status === 'queued') toast.error('FBR is unreachable — the sale stays queued and will be retried.');
      else if (data.status === 'failed') toast.error(`FBR rejected it: ${(data.errors || []).join(' · ') || 'see the stored response'}`);
      else if (data.reason === 'fbr_disabled') toast.error('FBR reporting is switched off for this store.');
      else if (data.reason === 'missing_token') toast.error('No FBR token is saved for this store.');
      else toast.error('Nothing was sent to FBR for this order.');
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Retry failed.');
    } finally {
      setRetrying(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 flex-wrap">
        <div>
          <CardTitle>FBR Invoices</CardTitle>
          <CardDescription>
            Every sale reported to FBR Digital Invoicing. Retry a queued or failed sale to swap its provisional
            reference for FBR's real invoice number.
          </CardDescription>
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading FBR invoices…
          </div>
        ) : !orders.length ? (
          <p className="py-12 text-center text-sm text-gray-500">No orders with this FBR status.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead>FBR status</TableHead>
                  <TableHead>Invoice number</TableHead>
                  <TableHead>Errors</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => {
                  const st = order.fbr_status || 'not_sent';
                  const canRetry = st === 'failed' || st === 'queued';
                  return (
                    <TableRow key={order.id}>
                      <TableCell>
                        <p className="font-medium text-gray-900">{order.order_number || order.id.slice(0, 8)}</p>
                        <p className="text-xs text-gray-500">
                          {order.created_date ? moment(order.created_date).format('DD MMM YYYY, HH:mm') : ''}
                          {order.total_amount != null ? ` · ${order.total_amount}` : ''}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm text-gray-700">
                        {vendors[order.vendor_id] || (order.vendor_id ? order.vendor_id.slice(0, 8) : '—')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_CLASS[st] || STATUS_CLASS.not_sent}>
                          {statusLabel(st)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {order.fbr_invoice_number ? (
                          <span className="font-medium text-gray-900">{order.fbr_invoice_number}</span>
                        ) : order.fbr_provisional_ref ? (
                          <span className="text-amber-700">pending · {order.fbr_provisional_ref}</span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-red-700 max-w-[280px]">
                        {errorText(order) ? (
                          <span className="flex items-start gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span className="break-words">{errorText(order)}</span>
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canRetry || retrying === order.id}
                          onClick={() => retry(order)}
                        >
                          {retrying === order.id
                            ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                            : <RefreshCw className="w-3.5 h-3.5 mr-1" />}
                          Retry
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {hasMore && (
          <div className="pt-4 text-center">
            <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Load more
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}