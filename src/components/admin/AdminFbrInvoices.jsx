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

// ADMIN — FISCAL INVOICES
//
// Every sale reported to a sales-tax authority, across all vendors, with the
// state that authority left it in:
//   • FBR — federal Digital Invoicing (fbr_* fields on the order)
//   • PRA — Punjab e-IMS (the generic tax_* fields)
// A stuck sale (queued while the authority was unreachable, or failed on a
// validation error) can be re-sent here; the retry runs the same server-side
// path as the automatic reporting, which never invoices a sale twice.
const PAGE_SIZE = 50;

const STATUS_OPTIONS = [
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'Queued' },
  { value: 'reported', label: 'Reported' },
  { value: 'not_sent', label: 'Not sent' },
  { value: 'all', label: 'All statuses' },
];

const AUTHORITY_OPTIONS = [
  { value: 'all', label: 'All authorities' },
  { value: 'fbr', label: 'FBR' },
  { value: 'pra', label: 'PRA' },
  { value: 'srb', label: 'SRB' },
  { value: 'kpra', label: 'KPRA' },
  { value: 'bra', label: 'BRA' },
];

// Authorities whose record lives in the generic tax_* fields (everything except
// FBR, which keeps its own fbr_* fields).
const PROVINCIAL = new Set(['pra', 'srb', 'kpra', 'bra']);

const STATUS_CLASS = {
  failed: 'bg-red-100 text-red-700 border-red-200',
  queued: 'bg-amber-100 text-amber-800 border-amber-200',
  reported: 'bg-green-100 text-green-700 border-green-200',
  not_sent: 'bg-gray-100 text-gray-600 border-gray-200',
};

const AUTHORITY_CLASS = {
  fbr: 'bg-slate-100 text-slate-700 border-slate-200',
  pra: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  srb: 'bg-sky-100 text-sky-800 border-sky-200',
  kpra: 'bg-violet-100 text-violet-800 border-violet-200',
  bra: 'bg-teal-100 text-teal-800 border-teal-200',
};

const AUTHORITY_LABEL = { fbr: 'FBR', pra: 'PRA', srb: 'SRB', kpra: 'KPRA', bra: 'BRA' };

const statusLabel = (s) => ({ failed: 'Failed', queued: 'Queued', reported: 'Reported', not_sent: 'Not sent' }[s] || s || 'Not sent');

// Which authority owns this sale's fiscal record. PRA keeps its answer in the
// generic tax_* fields; everything else is FBR's.
const authorityOf = (order) => (PROVINCIAL.has(order?.tax_authority_used) ? order.tax_authority_used : 'fbr');
const statusOf = (order) => (PROVINCIAL.has(authorityOf(order)) ? order?.tax_status : order?.fbr_status) || 'not_sent';
const invoiceOf = (order) => (PROVINCIAL.has(authorityOf(order)) ? order?.tax_invoice_number : order?.fbr_invoice_number) || '';
const pendingRefOf = (order) => (PROVINCIAL.has(authorityOf(order))
  ? order?.tax_response?.provisional_ref
  : order?.fbr_provisional_ref) || '';

// The authority's own complaint, wherever the stored response keeps it.
function errorText(order) {
  const r = PROVINCIAL.has(authorityOf(order)) ? order?.tax_response : order?.fbr_response;
  if (!r || typeof r !== 'object') return '';
  if (Array.isArray(r.errors) && r.errors.length) return r.errors.join(' · ');
  if (r.error) return String(r.error);
  const inner = r.response;
  if (inner && typeof inner === 'object') {
    if (inner.error) return String(inner.error);
    if (inner.errorCode) return String(inner.errorCode);
    if (inner.message) return String(inner.message);
  }
  if (r.http_status) return `HTTP ${r.http_status}`;
  return '';
}

// The status filter applies to whichever authority's status field the row uses.
function buildQuery(status, authority) {
  const st = status === 'all' ? null : status;
  if (authority !== 'all' && authority !== 'fbr') {
    return st ? { tax_authority_used: authority, tax_status: st } : { tax_authority_used: authority };
  }
  if (authority === 'fbr') {
    return st ? { fbr_status: st } : { fbr_status: { $exists: true } };
  }
  return st
    ? {
      $or: [
        { fbr_status: st },
        { tax_authority_used: 'pra', tax_status: st },
        { tax_authority_used: 'srb', tax_status: st },
        { tax_authority_used: 'kpra', tax_status: st },
        { tax_authority_used: 'bra', tax_status: st },
      ],
    }
    : {};
}

export default function AdminFbrInvoices() {
  const [status, setStatus] = useState('failed');
  const [authority, setAuthority] = useState('all');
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
        const page = await base44.entities.Order.filter(buildQuery(status, authority), { sort: '-created_date', limit: PAGE_SIZE });
        if (!live) return;
        const items = page?.items || [];
        setOrders(items);
        setCursor(page?.next_cursor || null);
        setHasMore(!!page?.has_more);
        const map = await resolveVendors(items);
        if (live) setVendors((prev) => ({ ...prev, ...map }));
      } catch (e) {
        if (live) toast.error(e?.message || 'Could not load fiscal invoices.');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [status, authority]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await base44.entities.Order.filter(buildQuery(status, authority), { sort: '-created_date', limit: PAGE_SIZE, cursor });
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
    const label = AUTHORITY_LABEL[authorityOf(order)];
    try {
      // The dispatcher picks the vendor's own authority and mirrors the answer
      // into the order's generic tax_* fields — one path for both.
      const res = await base44.functions.invoke('reportInvoiceToTaxAuthority', { order_id: order.id });
      const data = res.data || {};
      const fresh = await base44.entities.Order.get(order.id).catch(() => null);
      if (fresh) setOrders((prev) => prev.map((o) => (o.id === fresh.id ? fresh : o)));

      if (data.status === 'reported') toast.success(`${AUTHORITY_LABEL[data.authority] || label} invoice ${data.invoice_number || ''} issued.`);
      else if (data.status === 'queued') toast.error(`${AUTHORITY_LABEL[data.authority] || label} is unreachable — the sale stays queued and will be retried.`);
      else if (data.status === 'failed') toast.error(`${AUTHORITY_LABEL[data.authority] || label} rejected it: ${(data.errors || []).join(' · ') || 'see the stored response'}`);
      else if (['fbr_disabled', 'pra_disabled', 'srb_disabled', 'kpra_disabled'].includes(data.reason)) toast.error(`${AUTHORITY_LABEL[data.authority] || label} reporting is switched off for this store.`);
      else if (data.reason === 'missing_token') toast.error(`No ${AUTHORITY_LABEL[data.authority] || label} token is saved for this store.`);
      else if (data.reason === 'missing_credentials') toast.error(`This store's ${AUTHORITY_LABEL[data.authority] || label} credentials are incomplete.`);
      else if (data.reason === 'no_authority') toast.error('This store invoices under no tax authority.');
      else toast.error('Nothing was sent to the authority for this order.');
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
          <CardTitle>Fiscal Invoices</CardTitle>
          <CardDescription>
            Every sale reported to a sales-tax authority (FBR federal, PRA Punjab, SRB Sindh). Retry a queued or failed sale
            to swap its provisional reference for the authority's real invoice number.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={authority} onValueChange={setAuthority}>
            <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {AUTHORITY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading fiscal invoices…
          </div>
        ) : !orders.length ? (
          <p className="py-12 text-center text-sm text-gray-500">No invoices with this status.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Tax authority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Invoice number</TableHead>
                  <TableHead>Errors</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => {
                  const auth = authorityOf(order);
                  const st = statusOf(order);
                  const invoice = invoiceOf(order);
                  const pendingRef = pendingRefOf(order);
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
                        <Badge variant="outline" className={AUTHORITY_CLASS[auth]}>
                          {AUTHORITY_LABEL[auth]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_CLASS[st] || STATUS_CLASS.not_sent}>
                          {statusLabel(st)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {invoice ? (
                          <span className="font-medium text-gray-900">{invoice}</span>
                        ) : pendingRef ? (
                          <span className="text-amber-700">pending · {pendingRef}</span>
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