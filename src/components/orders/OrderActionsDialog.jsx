import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { orderFulfilment } from '@/lib/fulfilment';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  XCircle, RotateCcw, AlertTriangle, History, ShieldAlert,
  Clock, Printer, Truck, UserPlus, MessageCircle,
} from 'lucide-react';
import RiderFormDialog from '@/components/delivery/RiderFormDialog';
import { workState } from '@/lib/paymentBadge';
import { printNow, kickAutoDrawer } from '@/lib/thermalPrint';
import { activeRidersOf } from '@/lib/riderRoster';
import RefundSection from '@/components/orders/RefundSection';
import {
  CANCEL_REASONS, ISSUE_TYPES,
  REASON_LABELS, ISSUE_LABELS,
} from '@/lib/orderIssues';

const STATUS_LABELS = {
  scheduled: 'Scheduled', pending: 'Pending', confirmed: 'Confirmed', preparing: 'Preparing',
  ready: 'Ready', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};

export default function OrderActionsDialog({ order, open, onOpenChange, vendor, riders = [], onAssignRider, onRiderCreated, standalone = false }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('actions');

  const { data: refunds = [] } = useQuery({
    queryKey: ['order-refunds', order?.id],
    queryFn: () => base44.entities.Refund.filter({ order_id: order.id }, '-issued_at', 100),
    enabled: !!order?.id,
  });
  const { data: issues = [] } = useQuery({
    queryKey: ['order-issues', order?.id],
    queryFn: () => base44.entities.OrderIssue.filter({ order_id: order.id }, '-created_at', 100),
    enabled: !!order?.id,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['recent-orders'] });
    queryClient.invalidateQueries({ queryKey: ['order-refunds', order?.id] });
    queryClient.invalidateQueries({ queryKey: ['order-issues', order?.id] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-inventory'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-cash'] });
  };

  const mutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke('manageOrderIssue', payload).then((r) => r.data),
    onSuccess: (data, vars) => {
      if (vars.action === 'refund' && data?.refund_failed) {
        // Unmistakable failure: a provider error means nothing was returned.
        toast.error(`Refund failed — no money was returned to the customer. ${data.error || 'Please try again.'}`);
      } else if (data?.error) {
        toast.error(data.error);
      } else {
        // WhatsApp is a staff decision now, not an auto-fire: opening the
        // customer chat from inside this async callback is a popup the
        // browser blocks. The backend still builds the message — it ships on
        // the toast as a real, clickable "Send WhatsApp update" gesture.
        toast.success(
          vars.action === 'cancel' ? 'Order cancelled' :
          vars.action === 'refund' ? (data?.mode === 'connected' ? 'Refund issued' : 'Refund recorded') :
          'Issue reported',
          {
            duration: 10000,
            ...(data?.whatsappUrl && {
              action: { label: 'Send WhatsApp update', onClick: () => window.open(data.whatsappUrl, '_blank') },
            }),
          }
        );
      }
      invalidateAll();
      if (vars.action === 'cancel' && data?.requiresRefund) {
        toast.message('Payment was taken — open the Refund tab to return the customer’s money.', { duration: 6000 });
      }
      // Cash refund → kick the drawer (default ON in print settings). Fire-and-forget.
      // Cash refunds move real cash — kick the drawer on the SERVER-reported
      // destination (the old vars.destination check could never fire: the
      // submit payload never carried it). Same behaviour as the panel path.
      if (vars.action === 'refund' && !data?.refund_failed && data?.destination === 'cash') {
        kickAutoDrawer('cash_refund', data?.refund?.reason || '', order?.id).catch(() => {});
      }
      onOpenChange(false);
    },
    onError: (err) => {
      const msg = err?.response?.data?.error || err?.message || 'Action failed';
      toast.error(msg);
    },
  });

  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            Order #{order.order_number}
            <Badge className={order.status === 'cancelled' ? 'bg-red-500' : order.refund_status === 'full' ? 'bg-amber-500' : 'bg-blue-500'}>
              {STATUS_LABELS[order.status] || order.status}
            </Badge>
            {order.refund_total > 0 && (
              <Badge variant="outline" className="text-amber-700 border-amber-300">
                Refunded {order.refund_total?.toFixed(2)}
              </Badge>
            )}
            {order.has_issues && <Badge variant="outline" className="text-amber-700 border-amber-300">Issue logged</Badge>}
          </DialogTitle>
          <DialogDescription>
            {new Date(order.created_date).toLocaleString()} · {order.customer_name} · {order.payment_method || 'cash'}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid grid-cols-3">
            <TabsTrigger value="actions"><AlertTriangle className="w-4 h-4 mr-1.5" />Actions</TabsTrigger>
            <TabsTrigger value="history"><History className="w-4 h-4 mr-1.5" />History</TabsTrigger>
            <TabsTrigger value="print"><Printer className="w-4 h-4 mr-1.5" />Print</TabsTrigger>
          </TabsList>

          <TabsContent value="actions" className="space-y-4 mt-4">
            {(orderFulfilment(order) === 'delivery' || order.status === 'out_for_delivery') && onAssignRider && !standalone && (
              <RiderSection order={order} riders={riders} onAssignRider={onAssignRider} vendorId={vendor?.id} onRiderCreated={onRiderCreated} />
            )}
            {order.status !== 'cancelled' && (
              <CancelSection order={order} onAction={(p) => mutation.mutate(p)} pending={mutation.isPending} />
            )}
            <RefundSection order={order} vendor={vendor} refunds={refunds} onAction={(p) => mutation.mutate(p)} pending={mutation.isPending} />
            <IssueSection order={order} onAction={(p) => mutation.mutate(p)} pending={mutation.isPending} />
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <HistoryTimeline order={order} refunds={refunds} issues={issues} />
          </TabsContent>

          <TabsContent value="print" className="mt-4">
            <PrintSection order={order} vendor={vendor} standalone={standalone} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

// ── Cancel ──────────────────────────────────────────────────────────────────
function CancelSection({ order, onAction, pending }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [share, setShare] = useState(true);
  const disabled = order.status === 'delivered';

  return (
    <div className="border border-red-200 rounded-xl p-4 bg-red-50/40">
      <h4 className="font-semibold flex items-center gap-2 text-red-700"><XCircle className="w-4 h-4" />Cancel order</h4>
      <p className="text-xs text-gray-500 mt-1">A reason is required. Inventory is restored and the customer is notified.</p>
      {disabled ? (
        <p className="text-sm text-amber-700 mt-2">Delivered orders can’t be cancelled — use Refund instead.</p>
      ) : (
        <div className="space-y-3 mt-3">
          <div>
            <Label className="text-xs">Reason *</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Select a reason…" /></SelectTrigger>
              <SelectContent>
                {CANCEL_REASONS.map((r) => <SelectItem key={r} value={r}>{REASON_LABELS[r]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Internal note (optional)</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" rows={2} />
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600">
            <Checkbox checked={share} onCheckedChange={setShare} /> Share the reason with the customer
          </label>
          <Button
            size="sm" variant="destructive" disabled={!reason || pending}
            onClick={() => onAction({ action: 'cancel', order_id: order.id, reason, note, share_reason_with_customer: share })}
          >
            <XCircle className="w-4 h-4 mr-2" />Cancel order
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Delivery rider ───────────────────────────────────────────────────────────
function RiderSection({ order, riders, onAssignRider, vendorId, onRiderCreated }) {
  const [riderId, setRiderId] = useState('');
  const [showAddRider, setShowAddRider] = useState(false);
  // Roster fallback: legacy assignments stamped only delivery_rider_id, so
  // resolve name/phone from the roster when the order doesn't carry them —
  // the same join Delivery Management already does.
  const rosterRider = !order.delivery_rider_name && order.delivery_rider_id
    ? (riders || []).find(r => r.id === order.delivery_rider_id)
    : null;
  const assignedName = order.delivery_rider_name || (rosterRider && rosterRider.name);
  const assignedPhone = order.delivery_rider_phone || (rosterRider && rosterRider.phone);
  return (
    <div className="border border-teal-200 rounded-xl p-4 bg-teal-50/30">
      <h4 className="font-semibold flex items-center gap-2 text-teal-700"><Truck className="w-4 h-4" />Delivery rider</h4>
      {assignedName ? (
        <p className="text-xs text-teal-800 mt-1">
          Assigned to <strong>{assignedName}</strong>{assignedPhone ? ` · ${assignedPhone}` : ''} — choose another rider to reassign.
        </p>
      ) : (
        <p className="text-xs text-gray-500 mt-1">Assigning a rider sends them the pickup details on WhatsApp.</p>
      )}
      {activeRidersOf(riders).length > 0 ? (
        <div className="flex gap-2 mt-3">
          <Select value={riderId} onValueChange={setRiderId}>
            <SelectTrigger className="flex-1 bg-white">
              <SelectValue placeholder="Choose rider…" />
            </SelectTrigger>
            <SelectContent>
              {activeRidersOf(riders).map((r) => (
                <SelectItem key={r.id} value={r.id}>{r.name} · {r.vehicle_type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={!riderId}
            onClick={() => { onAssignRider(order.id, riderId); setRiderId(''); }}
            className="bg-teal-600 hover:bg-teal-700"
          >
            Assign
          </Button>
        </div>
      ) : (
        <div className="mt-3 bg-white/70 border border-teal-200 rounded-lg p-3">
          <p className="text-xs text-gray-600">
            No active riders to assign. Drivers added under Staff Management don't appear here —
            riders are the records you assign orders to, track live, and reconcile cash for. Add a
            rider below, or reactivate an inactive one from the Riders drawer.
          </p>
          <Button
            size="sm"
            className="mt-2 bg-teal-600 hover:bg-teal-700"
            onClick={() => setShowAddRider(true)}
          >
            <UserPlus className="w-4 h-4 mr-1" /> Add rider
          </Button>
        </div>
      )}
      <RiderFormDialog
        open={showAddRider}
        onOpenChange={setShowAddRider}
        vendorId={vendorId}
        onSaved={(rider) => {
          onRiderCreated?.(rider);
          setRiderId(rider.id);
        }}
      />
    </div>
  );
}

// ── Refund — moved to src/components/orders/RefundSection.jsx (rebuilt: a
// 2-click primary path with a click-time confirmation, and the full audit
// form behind "More options") and re-exported below for existing importers.

// ── Report issue ─────────────────────────────────────────────────────────────
function IssueSection({ order, onAction, pending }) {
  const [type, setType] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50">
      <h4 className="font-semibold flex items-center gap-2 text-gray-700"><AlertTriangle className="w-4 h-4" />Report an issue</h4>
      <p className="text-xs text-gray-500 mt-1">Record a problem that did not result in a refund. Feeds the Issues report.</p>
      <div className="space-y-3 mt-3">
        <div>
          <Label className="text-xs">Type *</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Select a type…" /></SelectTrigger>
            <SelectContent>
              {ISSUE_TYPES.map((t) => <SelectItem key={t} value={t}>{ISSUE_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Note *</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" rows={2} placeholder="What went wrong?" />
        </div>
        <Button size="sm" variant="outline" disabled={!type || !note.trim() || pending}
          onClick={() => onAction({ action: 'report_issue', order_id: order.id, type, note })}>
          <AlertTriangle className="w-4 h-4 mr-2" />Report issue
        </Button>
      </div>
    </div>
  );
}

// ── History timeline ─────────────────────────────────────────────────────────
function HistoryTimeline({ order, refunds, issues }) {
  const queryClient = useQueryClient();
  const [resolvingId, setResolvingId] = useState(null);
  const resolveMutation = useMutation({
    mutationFn: (issueId) => base44.functions.invoke('manageOrderIssue', { action: 'resolve_issue', issue_id: issueId }).then((r) => r.data),
    onSuccess: () => {
      toast.success('Issue resolved');
      queryClient.invalidateQueries({ queryKey: ['order-issues', order?.id] });
      setResolvingId(null);
    },
    onError: (e) => { toast.error(e?.message || 'Could not resolve the issue'); setResolvingId(null); },
  });

  const events = useMemo(() => {
    const list = [];
    list.push({ t: order.created_date, icon: Clock, tone: 'text-gray-500', title: 'Order placed', by: order.customer_name });
    if (order.cancellation) {
      list.push({ t: order.cancellation.cancelled_at, icon: XCircle, tone: 'text-red-600', title: `Cancelled · ${REASON_LABELS[order.cancellation.reason] || order.cancellation.reason}`, by: order.cancellation.cancelled_by_name });
    }
    for (const r of refunds) {
      const ok = r.status === 'succeeded';
      list.push({
        t: r.issued_at,
        icon: ok ? RotateCcw : ShieldAlert,
        tone: ok ? (r.mode === 'connected' ? 'text-green-600' : 'text-amber-600') : 'text-red-600',
        title: `Refund ${r.amount?.toFixed(2)} · ${r.mode === 'connected' ? 'connected' : 'recorded'} · ${REASON_LABELS[r.reason] || r.reason}${r.status === 'failed' ? ' (failed)' : ''}`,
        by: r.actor_name,
      });
    }
    for (const i of issues) {
      list.push({
        t: i.created_at,
        icon: AlertTriangle,
        tone: 'text-amber-600',
        title: `Issue · ${ISSUE_LABELS[i.type] || i.type}: ${i.note}`,
        by: i.actor_name,
        issueId: i.is_resolved ? null : i.id,
        resolved: !!i.is_resolved,
      });
    }
    // WhatsApp updates — labelled honestly: "opened", never "sent". The
    // platform cannot see whether the vendor actually pressed send in WhatsApp.
    for (const w of order?.whatsapp_updates || []) {
      if (!w?.status) continue;
      list.push({
        t: w.opened_at,
        icon: MessageCircle,
        tone: 'text-green-600',
        title: `WhatsApp update opened · ${STATUS_LABELS[w.status] || w.status}`,
        by: w.opened_by_name,
      });
    }
    return list.sort((a, b) => new Date(b.t) - new Date(a.t));
  }, [order, refunds, issues]);

  if (!events.length) return <p className="text-sm text-gray-400">No history yet.</p>;
  return (
    <div className="space-y-3">
      {events.map((e, idx) => (
        <div key={idx} className="flex gap-3">
          <div className="flex flex-col items-center">
            <e.icon className={`w-4 h-4 ${e.tone}`} />
            {idx < events.length - 1 && <div className="w-px flex-1 bg-gray-200 mt-1" />}
          </div>
          <div className="pb-3">
            <p className="text-sm font-medium text-gray-800">
              {e.title}
              {e.resolved && <span className="ml-2 text-xs font-medium text-green-600">Resolved</span>}
            </p>
            <p className="text-xs text-gray-400">{e.t ? new Date(e.t).toLocaleString() : ''}{e.by ? ` · ${e.by}` : ''}</p>
            {e.issueId && (
              <Button size="sm" variant="outline" className="mt-1.5 h-7 text-xs"
                disabled={resolvingId === e.issueId}
                onClick={() => { setResolvingId(e.issueId); resolveMutation.mutate(e.issueId); }}>
                {resolvingId === e.issueId ? 'Resolving…' : 'Resolve'}
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Print section ───────────────────────────────────────────────────────────
function PrintSection({ order, vendor, standalone = false }) {
  const { data: printers = [] } = useQuery({
    queryKey: ['order-print-printers', vendor?.id],
    queryFn: () => base44.entities.Printer.filter({ vendor_id: vendor.id, is_active: true }),
    enabled: !!vendor?.id, staleTime: 60 * 1000,
  });
  const { data: profile } = useQuery({
    queryKey: ['order-print-profile', vendor?.id],
    queryFn: async () => { const l = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendor.id }); return Array.isArray(l) ? l[0] : l; },
    enabled: !!vendor?.id, staleTime: 60 * 1000,
  });
  const [busy, setBusy] = useState(false);

  const profileLite = profile || { vendor_store_name: vendor?.vendor_store_name, vendor_currency: vendor?.vendor_currency || 'PKR', vendor_timezone: vendor?.vendor_timezone, vendor_phone: vendor?.vendor_phone, vendor_location: { address: '' }, vendor_tax: {} };

  // A failed card charge collected nothing: a printed "receipt" would read as
  // paid money and a printed kitchen ticket would send the kitchen cooking.
  // Printing is blocked on the shared workState gate until the order is
  // acknowledged or paid — the same rule every other surface obeys.
  const ws = workState(order);
  if (!ws.workable) {
    return (
      <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
        <p className="font-medium flex items-center gap-1.5"><ShieldAlert className="w-4 h-4" />Printing disabled — payment failed</p>
        <p className="text-xs">Nothing was collected on this order. Acknowledge it (Accept anyway) or take payment before printing.</p>
      </div>
    );
  }

  const doPrint = async (type, printer, isReprint = false) => {
    setBusy(true);
    try {
      const ok = await printNow({ order, profile: profileLite, receiptType: type, printer, isReprint });
      if (ok) toast.success(`${type} printed`);
      else toast.error('Browser blocked the print window');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const TYPES = [
    { key: 'kitchen', label: 'Kitchen ticket' },
    { key: 'receipt', label: 'Customer receipt' },
    { key: 'rider', label: 'Rider slip' },
  ];

  // Printers available for each type (role match). Browser printers always work.
  const printersFor = (type) => printers.filter((p) => (p.roles || []).includes(type));

  if (printers.length === 0) {
    return (
      <div className="text-sm text-gray-500 space-y-2">
        <p>No printers configured.</p>
        {standalone
          ? <p className="text-xs text-gray-400">Set one up from the dashboard on a desktop device.</p>
          : <a href="/Printers" className="text-blue-600 hover:underline">Set up a printer →</a>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
        Prints via your browser (any printer shared with this device). Reprints are marked “REPRINT” so the kitchen never confuses them with new orders.
      </p>
      {TYPES.map((t) => {
        const ps = printersFor(t.key);
        if (ps.length === 0) return null;
        return (
          <div key={t.key} className="border rounded-lg p-3">
            <p className="font-medium text-sm mb-2">{t.label}</p>
            <div className="flex flex-wrap gap-2">
              {ps.map((p) => (
                <Button key={p.id} size="sm" variant="outline" disabled={busy} onClick={() => doPrint(t.key, p, true)}>
                  <Printer className="w-3.5 h-3.5 mr-1.5" />{p.name}
                </Button>
              ))}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => doPrint(t.key, null, true)}>
                Browser default
              </Button>
            </div>
          </div>
        );
      })}
      <Button size="sm" disabled={busy} onClick={() => Promise.all(TYPES.filter((t) => printersFor(t.key).length).map((t) => doPrint(t.key, printersFor(t.key)[0], true)))}>
        <Printer className="w-4 h-4 mr-1.5" />Print all
      </Button>
    </div>
  );
}

// Shared sections — the consolidated Orders screen's detail panel
// (src/components/ops/OrderDetailPanel.jsx) reuses these exact blocks so the
// standalone Order Actions dialog and the panel can never drift apart.
export { CancelSection, RefundSection, IssueSection, HistoryTimeline, PrintSection };