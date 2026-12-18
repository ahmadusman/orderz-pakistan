import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { orderNetContribution } from '@/lib/revenue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import {
  ArrowLeft, Crown, Package, PauseCircle, PlayCircle, MessageCircle, Truck,
} from 'lucide-react';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { persistVendorData } from '@/lib/vendorPersist';
import { enqueuePaymentCompletion, kickAutoDrawer } from '@/lib/thermalPrint';
import OrderActionsDialog from '@/components/orders/OrderActionsDialog';
import RiderGateDialog from '@/components/orders/RiderGateDialog';
import useStandalone from '@/hooks/useStandalone';
import StandaloneManifest from '@/components/standalone/StandaloneManifest';
import StandaloneOrdersScreen from '@/components/orders/standalone/StandaloneOrdersScreen';
import OpsHeader from '@/components/ops/OpsHeader';
import OpsListView from '@/components/ops/OpsListView';
import DeliveryBoardView from '@/components/ops/DeliveryBoardView';
import OrderDetailPanel from '@/components/ops/OrderDetailPanel';
import RiderRosterDrawer from '@/components/ops/RiderRosterDrawer';
import PauseOrdersDialog from '@/components/ops/PauseOrdersDialog';
import WhatsAppCenterDialog from '@/components/ops/WhatsAppCenterDialog';
import {
  scopeOrders, opsStatusCounts, statusTabMatches, loadOpsView, saveOpsView,
} from '@/lib/opsFilters';
import { orderFulfilment } from '@/lib/fulfilment';
import { refundFromPanel, recordCodCollected } from '@/lib/opsMoney';
import { riderGate as checkRiderGate } from '@/lib/orderStatusGate';
import { aimAutoOpen, abandonAutoOpen } from '@/lib/whatsappAutoOpen';
import { defaultMasterEnabled } from '@/lib/statusMessages';
import { makeStatusChangeHandler } from '@/lib/opsStatusChange';
import { NEXT_STATUS } from '@/components/ops/OrderRow';
import { useModuleGate } from '@/hooks/useModuleGate';
import { planLabel } from '@/lib/vendorNav';

// Standalone (?app=1) and starter-plan states keep the order lifecycle arrays
// the wrapped app has always used.
const BOARD_ORDER_STATUSES = ['scheduled', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery'];

// The master WhatsApp toggle's default lives with the message copy
// (src/lib/statusMessages.js → defaultMasterEnabled): vendor accounts created
// BEFORE the launch cutoff start OFF so the feature never surprises an
// operating store; accounts created after it start ON. The settings save and
// the backfill use the same rule.

// Phone check: the detail panel opens as a full-height sheet below this width.
function useIsPhone() {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const handler = () => setIsPhone(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return isPhone;
}

export default function OrderManagement() {
  const [user, setUser] = useState(null);
  const [riders, setRiders] = useState([]);
  // Standalone-only: the rider-gate modal for the wrapped app.
  const [riderGate, setRiderGate] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showWhatsAppCenter, setShowWhatsAppCenter] = useState(false);
  const [showPauseDialog, setShowPauseDialog] = useState(false);

  // One filter row, shared by both views.
  const [statusTab, setStatusTab] = useState('today');
  const [channel, setChannel] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [orderTypeFilter, setOrderTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortDesc, setSortDesc] = useState(true);

  // List / Delivery board view (persisted per vendor), in-place panel, roster drawer.
  const [view, setView] = useState('list');
  const [expandedId, setExpandedId] = useState(null);
  const [sheetOrderId, setSheetOrderId] = useState(null);
  const [rosterOpen, setRosterOpen] = useState(false);

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const deliveryGate = useModuleGate('delivery');

  const { effectiveUser } = useEffectiveVendor();
  const isStandalone = useStandalone();

  const fetchRiders = () => {
    if (!effectiveUser) return;
    // ALL riders, including inactive — the roster drawer lists them (with a
    // Reactivate action); assignment dropdowns filter active themselves via
    // activeRidersOf. Never filter inactive riders out here: that hid them
    // with no way to reactivate (one-way door).
    base44.entities.DeliveryRider.filter({ vendor_id: effectiveUser.id })
      .then((all) => setRiders(all))
      .catch(() => {});
  };

  useEffect(() => {
    if (effectiveUser) {
      setUser(effectiveUser);
      fetchRiders();
    }
  }, [effectiveUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // View selection: a ?view=board link (the /DeliveryManagement redirect)
  // wins once; afterwards the vendor's persisted choice applies.
  useEffect(() => {
    if (!user) return;
    const urlView = new URLSearchParams(window.location.search).get('view');
    setView(urlView === 'board' ? 'board' : loadOpsView(user.id));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setViewAndPersist = (next) => {
    setView(next);
    if (user) saveOpsView(user.id, next);
  };

  // Real-time order subscription.
  useEffect(() => {
    if (!user?.id) return;
    const unsubscribe = base44.entities.Order.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    });
    return () => { if (typeof unsubscribe === 'function') unsubscribe(); };
  }, [user?.id, queryClient]);

  // Load the 25 most recent orders first; "Show more" extends the fetch in
  // batches of 25. Search / date / channel filters need the full history so
  // they can still match older orders, so they bypass the cap.
  const [ordersLimit, setOrdersLimit] = useState(25);
  const filterActive = channel !== 'all' || !!searchQuery || !!dateFrom || !!dateTo;
  const effectiveLimit = filterActive ? 500 : ordersLimit;

  const { data: ordersData, isLoading, isFetching } = useQuery({
    queryKey: ['orders', user?.id, effectiveLimit],
    queryFn: async () => {
      // One fetch (capped) — both views and every filter derive from it.
      const allOrders = await base44.entities.Order.filter({ vendor_id: user?.id }, '-created_date', effectiveLimit);

      // Sales metrics computed from the RAW fetch, before any filter.
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7);
      const revenueOrders = allOrders.filter((o) => o.status !== 'cancelled');
      const sumFor = (list) => list.reduce((sum, o) => sum + orderNetContribution(o), 0);
      const sales = {
        today: {
          sales: sumFor(revenueOrders.filter((o) => new Date(o.created_date) >= todayStart)),
          orders: revenueOrders.filter((o) => new Date(o.created_date) >= todayStart).length,
        },
        week: {
          sales: sumFor(revenueOrders.filter((o) => new Date(o.created_date) >= weekStart)),
          orders: revenueOrders.filter((o) => new Date(o.created_date) >= weekStart).length,
        },
        total: { sales: sumFor(revenueOrders), orders: revenueOrders.length },
      };
      return { orders: allOrders, sales };
    },
    enabled: !!user?.id,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    // Money-critical screen: 30s heartbeat that never backs off.
    refetchInterval: 30 * 1000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });

  const { data: dispatches = [] } = useQuery({
    queryKey: ['ops-dispatches', user?.id],
    queryFn: () => base44.entities.DeliveryDispatch.filter({ vendor_id: user.id }, '-created_date', 200),
    enabled: !!user?.id,
    staleTime: 30 * 1000,
  });
  const { data: cashMovements = [] } = useQuery({
    queryKey: ['ops-cash-movements', user?.id],
    queryFn: () => base44.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 500),
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  });

  // Vendor's WhatsApp configuration (master toggle + per-status toggles +
  // template overrides). No record = computed default: master ON for
  // post-launch accounts, OFF for existing ones; all six statuses on with the
  // shared push-notification copy. Edited in Store Settings → Features.
  const { data: waConfigRecord } = useQuery({
    queryKey: ['whatsapp-status-config', user?.id],
    queryFn: () => base44.entities.WhatsAppStatusConfig.filter({ vendor_id: user.id }).then((l) => l[0] || null),
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  });
  const whatsappConfig = waConfigRecord
    ? { statuses: waConfigRecord.statuses, templates: waConfigRecord.templates }
    : {};

  // ── Master WhatsApp toggle ─────────────────────────────────────────────
  // ON  → changing an order's status auto-opens WhatsApp click-to-chat with
  //       that status's message prefilled (the popup is claimed synchronously
  //       in the vendor's click handler, aimed only once the change applied).
  // OFF → status changes do nothing else; the detail panel's manual send
  //       action remains for occasional messages.
  // Persisted per vendor (WhatsAppStatusConfig.master_enabled), so it
  // survives reload. The optimistic override makes the switch feel instant;
  // it resets only when a save fails.
  const [masterOverride, setMasterOverride] = useState(null);
  const masterDefault = useMemo(
    () => defaultMasterEnabled(user?.created_date),
    [user?.created_date]
  );
  const waMaster = masterOverride !== null
    ? masterOverride
    : (waConfigRecord?.master_enabled === true || (!waConfigRecord && masterDefault));

  const masterToggleMutation = useMutation({
    mutationFn: async (next) => {
      // Patch, never overwrite — per-status toggles and templates must
      // survive a master-toggle flip.
      if (waConfigRecord) return base44.entities.WhatsAppStatusConfig.update(waConfigRecord.id, { master_enabled: next });
      return base44.entities.WhatsAppStatusConfig.create({ vendor_id: user.id, master_enabled: next });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-status-config'] }),
    onError: () => {
      setMasterOverride(null);
      toast.error('Could not save the WhatsApp toggle — try again');
    },
  });

  const allOrders = ordersData?.orders || [];

  // ── The one filtered set both views consume ─────────────────────────────
  const scopedOrders = useMemo(
    () => scopeOrders(allOrders, { channel, search: searchQuery, dateFrom, dateTo }),
    [allOrders, channel, searchQuery, dateFrom, dateTo]
  );
  const statusCounts = useMemo(() => opsStatusCounts(scopedOrders), [scopedOrders]);
  const filteredOrders = useMemo(() => {
    const list = scopedOrders.filter((o) => statusTabMatches(o, statusTab));
    const dir = sortDesc ? -1 : 1;
    if (sortBy === 'total') {
      return [...list].sort((a, b) => dir * ((a.total_amount || 0) - (b.total_amount || 0)));
    }
    if (sortBy === 'customer') {
      return [...list].sort((a, b) => dir * ((a.customer_name || '').localeCompare(b.customer_name || '')));
    }
    return sortDesc ? list : [...list].reverse();
  }, [scopedOrders, statusTab, sortBy, sortDesc]);

  // Standalone arrays (unchanged behaviour for the wrapped app).
  // Type filter reads the CANONICAL fulfilment: 'pickup' covers counter and
  // kiosk sales (all collected in person), never the derived mirror.
  const typeMatch = (o) => orderTypeFilter === 'all' || orderFulfilment(o) === orderTypeFilter;
  const recentDelivered = allOrders
    .filter((o) => o.status === 'delivered')
    .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
    .slice(0, 10);
  const boardOrders = [...allOrders.filter((o) => BOARD_ORDER_STATUSES.includes(o.status)), ...recentDelivered].filter(typeMatch);
  const pastOrders = allOrders.filter((o) => ['delivered', 'cancelled'].includes(o.status)).filter(typeMatch);

  // New-order alerting moved to the app-level OrderAlertProvider (Pass F).
  // The per-screen bell that lived here (mixkit wav + toast on column-count
  // increase) is deleted — the provider owns sound, title and acknowledgement.

  const invalidateAll = () => {
    ['orders', 'recent-orders', 'kitchen-orders', 'pos-incoming-orders', 'dashboard-cash',
      'ops-dispatches', 'ops-cash-movements', 'uber-dispatches', 'delivery-orders',
    ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
  };

  // Rider gate as a row/panel state: open the shared detail panel (its
  // Delivery section carries every resolution path) instead of a modal.
  // Server-side enforcement in updateOrderStatus is unchanged.
  const openGateOn = (orderId) => {
    if (view === 'list' && !isPhone) setExpandedId(orderId);
    else setSheetOrderId(orderId);
  };

  const updateOrderMutation = useMutation({
    mutationFn: async ({ orderId, data }) => {
      const order = allOrders.find((o) => o.id === orderId);
      let updatedOrder;
      if (data.status) {
        // Status changes route through the backend rider gate.
        const res = await base44.functions.invoke('updateOrderStatus', {
          action: 'set_status', order_id: orderId, status: data.status,
        });
        updatedOrder = res.data.order || { id: orderId, status: data.status };
      } else {
        updatedOrder = await base44.entities.Order.update(orderId, data);
      }
      // Receipt + drawer at the moment a payment is recorded complete.
      if (data.payment_status === 'paid' && order && order.payment_status !== 'paid') {
        enqueuePaymentCompletion(orderId, {
          paymentMethod: data.payment_method || order.payment_method,
          hasCash: (data.payment_method || order.payment_method) === 'cash',
        }).catch(() => {});
      }
      return updatedOrder;
    },
    onSuccess: (updatedOrder, vars) => {
      invalidateAll();
      toast.success('Order updated successfully!');
      // Auto-open: aim the claimed popup at WhatsApp NOW that the change has
      // actually applied, and record the update as OPENED (never "sent" — what
      // happens inside WhatsApp is unknowable). The popup was claimed
      // synchronously in the vendor's click handler, before this await.
      if (vars?.waUrl) {
        if (vars.waWindow) {
          aimAutoOpen(vars.waWindow, vars.waUrl);
          whatsappOpenedMutation.mutate({ orderId: vars.orderId, status: vars.waStatus });
        } else {
          // Popup blocked despite the direct gesture — a one-tap fallback,
          // offered only after the change applied. Not recorded as opened:
          // the vendor may never tap it.
          toast('Order updated — WhatsApp popup was blocked', {
            action: { label: 'Open WhatsApp', onClick: () => window.open(vars.waUrl, '_blank') },
          });
        }
      }
    },
    onError: (error, vars) => {
      // The claimed popup must never survive a failed change — the vendor
      // must not end up having messaged a status that didn't apply.
      abandonAutoOpen(vars?.waWindow);
      const gate = error?.response?.data;
      if (gate?.code === 'rider_required') {
        if (isStandalone) { setRiderGate(gate); return; }
        toast.error(gate?.error || 'This delivery needs a rider on record first.');
        openGateOn(vars.orderId);
        return;
      }
      toast.error('Failed to update order: ' + (gate?.error || error.message));
    },
  });

  const invokeFn = (fn, payload) => base44.functions.invoke(fn, payload).then((r) => r.data);

  // One-click cancel on a failed-payment banner: resolves the failed order
  // server-side (manageOrderIssue cancel, reason 'payment_failed') so the red
  // card leaves the board. No money was taken, so no refund step follows.
  const failCancelMutation = useMutation({
    mutationFn: (order) => base44.functions.invoke('manageOrderIssue', {
      action: 'cancel',
      order_id: order.id,
      reason: 'payment_failed',
      note: 'Cancelled from the failed-payment banner.',
    }).then((r) => r.data),
    onSuccess: () => { toast.success('Order cancelled'); invalidateAll(); },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Action failed'),
  });

  // manageOrderIssue — cancel and report issue (the panel's refund goes
  // through the same function via refundFromPanel).
  const issueMutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke('manageOrderIssue', payload).then((r) => r.data),
    onSuccess: (data, vars) => {
      if (data?.refund_failed) { toast.error(data.error || 'Refund failed'); }
      else if (data?.error) { toast.error(data.error); }
      else {
        toast.success(
          vars.action === 'cancel' ? 'Order cancelled' : 'Issue reported',
          {
            duration: 10000,
            ...(data?.whatsappUrl && { action: { label: 'Send WhatsApp update', onClick: () => window.open(data.whatsappUrl, '_blank') } }),
          }
        );
        if (vars.action === 'cancel' && data?.requiresRefund) {
          toast.message('Payment was taken — use the Money section to return the customer’s money.', { duration: 6000 });
        }
      }
      invalidateAll();
    },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Action failed'),
  });

  const refundMutation = useMutation({
    // The panel's refund — through the central refund workflow, never a
    // direct Order write.
    mutationFn: (payload) => refundFromPanel(invokeFn, payload),
    onSuccess: (data) => {
      if (data?.refund_failed) {
        // Unmistakable failure: a provider error means nothing was returned.
        toast.error(`Refund failed — no money was returned to the customer. ${data.error || 'Please try again.'}`);
      } else if (data?.error) {
        toast.error(data.error);
      } else {
        toast.success(data?.mode === 'connected' ? 'Refund issued' : 'Refund recorded', {
          duration: 10000,
          ...(data?.whatsappUrl && { action: { label: 'Send WhatsApp update', onClick: () => window.open(data.whatsappUrl, '_blank') } }),
        });
        // Cash refunds move real cash — kick the drawer, same as the dialog
        // path, so both surfaces behave identically.
        if (data?.destination === 'cash') {
          kickAutoDrawer('cash_refund', data?.refund?.reason || '', data?.refund?.order_id).catch(() => {});
        }
      }
      invalidateAll();
    },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Refund failed'),
  });

  // Record a payment (panel Money section) — canonical cash path, not a raw
  // Order write: the server derives the paid amount from the order and posts a
  // ledger movement when the cash lands outside the till session's window.
  const recordPaymentMutation = useMutation({
    mutationFn: ({ orderId, method }) =>
      base44.functions.invoke('cashManagement', { action: 'recordOrderPayment', order_id: orderId, method }).then((r) => r.data),
    onSuccess: (data, vars) => {
      invalidateAll();
      enqueuePaymentCompletion(vars.orderId, {
        paymentMethod: vars.method,
        hasCash: vars.method === 'cash',
        triggeredBy: 'ops_panel',
      }).catch(() => {});
      toast.success(data?.already_paid ? 'Order was already paid' : 'Payment recorded');
    },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Could not record payment'),
  });

  // COD collected by the rider — canonical rider-flow path; the derived rider
  // float and Day End pick it up with no second step.
  const codMutation = useMutation({
    mutationFn: ({ dispatchId, amount, shortfallReason }) => recordCodCollected(invokeFn, { dispatchId, amount, shortfallReason }),
    onSuccess: () => {
      toast.success('Cash collection recorded — rider float updated');
      invalidateAll();
    },
    onError: (err) => toast.error(err?.response?.data?.error || err?.message || 'Could not record collection'),
  });

  // Records that the vendor OPENED a customer WhatsApp update for a status —
  // the honest label; whether it was actually sent in WhatsApp is unknowable.
  // Routed through the canonical function so the append is atomic; the
  // record retires the offer for that status and shows in the order's
  // activity history. Used by the auto-open and the panel's manual action.
  const whatsappOpenedMutation = useMutation({
    mutationFn: ({ orderId, status }) =>
      base44.functions.invoke('recordWhatsAppUpdate', { order_id: orderId, status }).then((r) => r.data),
    onSuccess: () => invalidateAll(),
    onError: () => toast.error('The WhatsApp chat opened, but the update could not be recorded on this order'),
  });

  // Uber Direct actions from the panel (dispatch / failure resolution).
  const uberMutation = useMutation({
    mutationFn: ({ action, payload }) => base44.functions.invoke('manageUberDelivery', { action, ...payload }).then((r) => r.data),
    onSuccess: (data, vars) => {
      if (!data?.ok) { toast.error(data?.error || 'Action failed'); return; }
      if (vars.action === 'dispatch') {
        toast.success(`Dispatched to Uber — fee ${(data.fee ?? 0).toFixed(2)}`, {
          duration: 8000,
          ...(data.refunded_delta > 0 && { description: `Re-quote was lower: ${(data.refunded_delta).toFixed(2)} refunded to the customer automatically.` }),
          ...(data.absorbed_delta > 0 && { description: `Re-quote came in ${(data.absorbed_delta).toFixed(2)} higher — absorbed by you.` }),
        });
      } else if (vars.action === 'resolve_failure') {
        toast.success(
          data.resolution === 'fee_refund_pickup' ? 'Delivery fee refunded — order switched to pickup' : 'Order refunded and cancelled',
          {
            duration: 10000,
            ...(data.whatsappUrl && { action: { label: 'Send WhatsApp update', onClick: () => window.open(data.whatsappUrl, '_blank') } }),
          }
        );
      }
      invalidateAll();
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Action failed'),
  });

  // Board quick/bulk assign — canonical assign path: the server stamps the
  // rider, moves the order out and creates the dispatch record.
  const boardAssignMutation = useMutation({
    mutationFn: ({ orderId, riderId }) =>
      base44.functions.invoke('manageRiderDelivery', { action: 'assign_rider', order_id: orderId, rider_id: riderId }).then((r) => r.data),
    onSuccess: () => { toast.success('Rider assigned — order is out for delivery'); invalidateAll(); },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Failed to assign rider'),
  });

  // ── Status changes — the ONE path every control uses (list row advance,
  // standalone orders board, delivery board 'Mark delivered') ──────────────
  // Extracted into lib/opsStatusChange.js so the PAGE path — claim the
  // popup synchronously, then mutate with the claim threaded through to
  // updateOrderStatus's onSuccess (aimAutoOpen) / onError (abandonAutoOpen)
  // — is testable (tests/opsStatusChange.test.js), not just the helpers.
  const handleStatusChange = makeStatusChangeHandler({
    orders: allOrders,
    master: waMaster,
    config: whatsappConfig,
    vendor: user,
    dispatches,
    mutate: (vars) => updateOrderMutation.mutate(vars),
  });

  // Standalone orders board: a failed card charge is accepted only through the
  // two-step "Accept anyway" — acknowledge unpaid (payment_status → pending),
  // then advance through the canonical updateOrderStatus path.
  const acceptFailedStandalone = async (order, next) => {
    try {
      await base44.entities.Order.update(order.id, { payment_status: 'pending' });
      handleStatusChange(order.id, next);
    } catch {
      toast.error('Could not acknowledge the order. Reverting.');
    }
  };

  // ── WhatsApp hand-offs (unchanged) ─────────────────────────────────────
  const sendOrderToRider = (order, rider) => {
    const currency = user.vendor_currency || 'PKR';
    let message = `🛵 *New Delivery Assignment*\n\n`;
    message += `*${user.vendor_store_name || 'Restaurant'}*\n━━━━━━━━━━━━━━━━\n\n`;
    message += `📋 *Order #${order.order_number}*\n\n`;
    message += `👤 *Customer Details:*\nName: ${order.customer_name}\nPhone: ${order.customer_phone}\n📍 Address: ${order.customer_address || 'N/A'}\n\n`;
    if (order.delivery_location?.lat && order.delivery_location?.lng) {
      message += `📌 *Location:*\nhttps://www.google.com/maps?q=${order.delivery_location.lat},${order.delivery_location.lng}\n\n`;
    }
    message += `🛒 *Order Items:*\n`;
    (order?.items ?? []).forEach((item) => { message += `  • ${item?.quantity}x ${item?.name}\n`; });
    message += `\n💰 *Total Amount:* ${currency} ${order.total_amount?.toFixed(2)}\n`;
    message += `💳 Payment: ${order.payment_method || 'Cash on Delivery'}\n\n`;
    if (order.notes) message += `📝 *Special Instructions:*\n${order.notes}\n\n`;
    message += `⏰ *Pickup from:*\n${user.vendor_store_name || 'Restaurant'}\n`;
    if (user.vendor_location?.address) message += `${user.vendor_location.address}\n`;
    if (user.vendor_phone) message += `📞 ${user.vendor_phone}`;
    const whatsappUrl = `https://web.whatsapp.com/send?phone=${rider.phone?.replace(/\D/g, '')}&text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, 'RiderWhatsApp', 'width=1000,height=600');
  };

  const sendRiderDetailsToCustomer = (order, rider) => {
    if (!order.customer_phone || order.customer_phone === 'N/A') return;
    const currency = user.vendor_currency || 'PKR';
    let customerPhone = order.customer_phone?.replace(/\D/g, '');
    if (customerPhone && !customerPhone.startsWith('92') && customerPhone.length === 10) customerPhone = '92' + customerPhone;
    let riderPhone = rider.phone?.replace(/\D/g, '');
    if (riderPhone && !riderPhone.startsWith('92') && riderPhone.length === 10) riderPhone = '92' + riderPhone;
    let message = `🛵 *Your Delivery Rider*\n\n`;
    message += `Hello ${order.customer_name}! 👋\n\n`;
    message += `Your order #${order.order_number} has been assigned to a delivery rider:\n\n`;
    message += `━━━━━━━━━━━━━━━━\n`;
    message += `👤 *Rider Name:* ${rider.name}\n📞 *WhatsApp Contact:* ${rider.phone}\n🛵 *Vehicle:* ${rider.vehicle_type}\n`;
    message += `━━━━━━━━━━━━━━━━\n\n`;
    message += `💰 *Order Total:* ${currency} ${order.total_amount?.toFixed(2)}\n`;
    message += `📍 *Delivery To:* ${order.customer_address}\n\n`;
    message += `📲 *Contact Rider:* https://wa.me/${riderPhone}\n\n`;
    message += `The rider will contact you shortly for delivery.\n\n`;
    message += `*${user.vendor_store_name || 'Restaurant'}*\nThank you for your order! 🙏`;
    const whatsappUrl = `https://web.whatsapp.com/send?phone=${customerPhone}&text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  // The panel's rider assign/change — the SERVER assign path, the same one the
  // rider gate and the till use. It owns the in-house dispatch (the source of
  // truth) and the order's rider mirror, so the browser never writes rider
  // fields itself. WhatsApp hand-offs only run after it persisted.
  const assignRiderToOrder = async (orderId, riderId) => {
    const order = allOrders.find((o) => o.id === orderId);
    const rider = riders.find((r) => r.id === riderId);
    if (!rider) return;
    try {
      await boardAssignMutation.mutateAsync({ orderId, riderId });
      sendOrderToRider(order, rider);
      sendRiderDetailsToCustomer(order, rider);
      toast.success(`Order assigned to ${rider.name} - Notifications sent`);
    } catch (error) {
      toast.error(`Assignment to ${rider.name} did NOT go through — the order was not updated and nothing was sent.`, { duration: 8000 });
    }
  };

  // Rider gate pre-flight for a row (server still enforces on every write).
  const gateFor = (order) => {
    const next = NEXT_STATUS(order);
    if (!next) return null;
    const g = checkRiderGate(order, next, (dispatches || []).filter((d) => d.order_id === order.id));
    return g ? { ...g, reason: 'This delivery needs a rider on record first.' } : null;
  };

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-vd-accent"></div>
      </div>
    );
  }

  if ((user?.subscription_package || 'starter') === 'starter') {
    if (isStandalone) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-vd-page p-6">
          <div className="vd-card max-w-sm p-6 text-center">
            <Package className="mx-auto mb-3 h-10 w-10 text-vd-meta" />
            <h1 className="text-lg font-bold text-vd-text">Order Management</h1>
            <p className="mt-2 text-sm text-vd-meta">
              This app is part of the Standard package. Upgrade from the OrderFlow dashboard to start using it.
            </p>
          </div>
        </div>
      );
    }
    return (
      <div className="vd-scope min-h-screen bg-vd-page p-6">
        <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))} className="mb-4 flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" />Back to Dashboard
        </Button>
        <Card className="mx-auto mt-20 max-w-2xl">
          <CardHeader>
            <CardTitle className="text-2xl">Order Management - Standard Feature</CardTitle>
            <CardDescription>Upgrade to the Standard or All-in-One package to access order management</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-vd-body">With the Standard package and above, you get:</p>
              <ul className="list-inside list-disc space-y-2 text-vd-body">
                <li>Complete order management system</li>
                <li>Real-time order notifications</li>
                <li>Advanced filtering and sorting</li>
                <li>Bulk order actions</li>
                <li>Customer communication tools</li>
              </ul>
              <Button className="bg-vd-accent text-white hover:opacity-90" onClick={() => navigate(createPageUrl('VendorPayment'))}>
                <Crown className="mr-2 h-4 w-4" />Upgrade to Standard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';

  // Standalone render: the wrapped app / installed PWA is untouched.
  if (isStandalone) {
    return (
      <>
        <StandaloneManifest appKey="orders" />
        <StandaloneOrdersScreen
          user={user}
          orders={boardOrders}
          pastOrders={pastOrders}
          currency={currency}
          isLoading={isLoading}
          search={searchQuery}
          orderType={orderTypeFilter}
          sortBy={sortBy}
          sortOrder={sortDesc ? 'desc' : 'asc'}
          onSearchChange={setSearchQuery}
          onOrderTypeChange={setOrderTypeFilter}
          onSortChange={(nextSortBy, nextSortOrder) => { setSortBy(nextSortBy); setSortDesc(nextSortOrder === 'desc'); }}
          onStatusChange={(id, next) => handleStatusChange(id, next)}
          onAcceptFailed={acceptFailedStandalone}
          onFailCancel={(order) => failCancelMutation.mutate(order)}
          onView={setSelectedOrder}
          onCancel={setSelectedOrder}
          onVendorUpdate={(patch) => setUser((prev) => ({ ...prev, ...patch }))}
        />
        <RiderGateDialog
          gate={riderGate}
          currency={currency}
          onResolved={() => { queryClient.invalidateQueries({ queryKey: ['orders'] }); setRiderGate(null); }}
          onClose={() => setRiderGate(null)}
        />
        <OrderActionsDialog
          order={selectedOrder}
          open={!!selectedOrder}
          onOpenChange={(o) => !o && setSelectedOrder(null)}
          vendor={user}
          riders={riders}
          dispatches={dispatches}
          onAssignRider={assignRiderToOrder}
          standalone
        />
      </>
    );
  }

  const sheetOrder = allOrders.find((o) => o.id === sheetOrderId) || null;

  // The ONE panel both views open — same component, same props, everywhere.
  const renderPanel = (order) => (
    <OrderDetailPanel
      order={order}
      vendor={user}
      riders={riders}
      dispatches={dispatches}
      onAssignRider={assignRiderToOrder}
      onOpenRoster={() => setRosterOpen(true)}
      onIssueAction={(p) => issueMutation.mutate(p)}
      onRefund={(p) => refundMutation.mutate(p)}
      onCodCollected={(vars) => codMutation.mutate(vars)}
      onRecordPayment={({ orderId, method }) => recordPaymentMutation.mutate({ orderId, method })}
      onUberAction={(action, payload) => uberMutation.mutate({ action, payload })}
      whatsappConfig={whatsappConfig}
      onWhatsAppOpened={(vars) => whatsappOpenedMutation.mutate(vars)}
      issuePending={issueMutation.isPending || refundMutation.isPending}
    />
  );

  return (
    <div className="vd-scope flex min-h-screen flex-col bg-vd-page">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-vd-border bg-vd-card px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))} className="shrink-0 text-vd-meta">
            <ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">Back</span>
          </Button>
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-vd-control bg-vd-accent">
              <Package className="h-4 w-4 text-white" />
            </div>
            <h1 className="vd-h1 truncate">Orders</h1>
            <Badge className="hidden border-0 bg-vd-accentSoft text-xs text-vd-accentText sm:inline-flex">
              {user.subscription_package?.replace('_', ' ').toUpperCase()}
            </Badge>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {/* Master WhatsApp toggle — per-vendor, persisted, survives reload.
              ON: every status change auto-opens WhatsApp with that status's
              message. OFF: status changes do nothing else; the panel's
              manual send action remains. */}
          <div className="flex items-center gap-2">
            <div className="hidden flex-col items-end md:flex">
              <label htmlFor="wa-master-toggle" className="cursor-pointer text-xs font-semibold text-vd-body">
                WhatsApp updates
              </label>
              <span className="text-[12px] leading-tight text-vd-meta">
                Opens WhatsApp automatically on every status change
              </span>
            </div>
            <Switch
              id="wa-master-toggle"
              aria-label="WhatsApp updates"
              checked={waMaster}
              onCheckedChange={(next) => { setMasterOverride(next); masterToggleMutation.mutate(next); }}
              disabled={masterToggleMutation.isPending}
            />
          </div>
          <Button onClick={() => setShowWhatsAppCenter(true)} variant="outline" size="sm" className="rounded-vd-control">
            <MessageCircle className="h-4 w-4" /><span className="hidden sm:inline">WhatsApp</span>
          </Button>
          <Button
            onClick={() => setShowPauseDialog(true)}
            size="sm"
            className={`rounded-vd-control ${user.orders_paused_until && new Date(user.orders_paused_until) > new Date() ? 'bg-vd-danger text-white hover:opacity-90' : 'bg-vd-accent text-white hover:opacity-90'}`}
          >
            <PauseCircle className="h-4 w-4" />
            <span className="hidden sm:inline">
              {user.orders_paused_until && new Date(user.orders_paused_until) > new Date() ? 'Paused' : 'Pause'}
            </span>
          </Button>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 space-y-4 p-3 sm:p-5">
        {/* Pause banner */}
        {user.orders_paused_until && new Date(user.orders_paused_until) > new Date() && (
          <div className="vd-card flex flex-wrap items-center justify-between gap-3 bg-vd-warnBg p-4">
            <div className="flex items-center gap-3">
              <PauseCircle className="h-6 w-6 text-vd-pausedDot" />
              <div>
                <p className="font-semibold text-vd-warnText">Online Ordering is Paused</p>
                <p className="text-sm text-vd-warnText">Orders will resume at {new Date(user.orders_paused_until).toLocaleTimeString()}</p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={async () => {
                await persistVendorData(user, { orders_paused_until: null });
                setUser((prev) => ({ ...prev, orders_paused_until: null }));
                const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
                if (profiles.length > 0) await base44.entities.PublicVendorProfile.update(profiles[0].id, { orders_paused_until: null });
                toast.success('Online ordering resumed!');
              }}
              className="bg-vd-accent text-white hover:opacity-90"
            >
              <PlayCircle className="mr-2 h-4 w-4" />Resume Now
            </Button>
          </div>
        )}

        {/* The one filter row — scopes both views */}
        <OpsHeader
          view={view}
          onViewChange={setViewAndPersist}
          statusTab={statusTab}
          onStatusTabChange={setStatusTab}
          statusCounts={statusCounts}
          channel={channel}
          onChannelChange={setChannel}
          search={searchQuery}
          onSearchChange={setSearchQuery}
          dateFrom={dateFrom}
          onDateFromChange={setDateFrom}
          dateTo={dateTo}
          onDateToDateChange={setDateTo}
          sortBy={sortBy}
          onSortByChange={setSortBy}
          sortDesc={sortDesc}
          onToggleSortDesc={() => setSortDesc((v) => !v)}
          onOpenRiders={() => setRosterOpen(true)}
        />

        {/* VIEW 1 — LIST */}
        {view === 'list' && (
          <OpsListView
            orders={filteredOrders}
            currency={currency}
            isLoading={isLoading}
            expandedId={expandedId}
            onToggle={(order) => {
              if (isPhone) { setSheetOrderId(order.id); return; }
              setExpandedId((prev) => (prev === order.id ? null : order.id));
            }}
            gateFor={gateFor}
            onAdvance={(orderId, status) => handleStatusChange(orderId, status)}
            advanceBusy={updateOrderMutation.isPending}
            // A failed card charge reaches the kitchen only through the
            // row's deliberate two-step "Cook anyway" — this resets
            // payment_status to pending (acknowledged unpaid).
            onAcknowledgeFailed={(order) =>
              updateOrderMutation.mutate({ orderId: order.id, data: { payment_status: 'pending' } })
            }
            onFailCancel={(order) => failCancelMutation.mutate(order)}
            renderPanel={renderPanel}
          />
        )}

        {/* VIEW 2 — DELIVERY BOARD (plan-gated exactly as the old screen) */}
        {view === 'board' && (
          deliveryGate.status === 'loading' ? (
            <div className="vd-card h-40 animate-pulse bg-vd-muted" />
          ) : deliveryGate.status === 'entitled' ? (
            <DeliveryBoardView
              orders={filteredOrders}
              riders={riders}
              dispatches={dispatches}
              user={user}
              currency={currency}
              gateFor={gateFor}
              onOpenPanel={(order) => setSheetOrderId(order.id)}
              onAssignRider={(orderId, riderId) => boardAssignMutation.mutate({ orderId, riderId })}
              onMarkDelivered={(orderId) => handleStatusChange(orderId, 'delivered')}
              assignBusy={boardAssignMutation.isPending || updateOrderMutation.isPending}
            />
          ) : (
            <div className="vd-card p-8 text-center">
              <Truck className="mx-auto mb-3 h-10 w-10 text-vd-meta" />
              <h3 className="vd-h2">Delivery board</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-vd-meta">
                Dispatch and tracking for your own riders is part of the {planLabel('all_in_one')} plan. The list view, orders and rider roster stay available.
              </p>
            </div>
          )
        )}

        {/* Show more — only when no filter is active and the cap was hit */}
        {!filterActive && allOrders.length >= effectiveLimit && (
          <div className="flex justify-center py-3">
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => setOrdersLimit((l) => l + 25)}>
              {isFetching ? 'Loading…' : 'Show more'}
            </Button>
          </div>
        )}
      </div>

      {/* Detail panel — full-height sheet on a phone (list) and for board rows */}
      <Sheet open={!!sheetOrder} onOpenChange={(o) => !o && setSheetOrderId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-lg">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-vd-divider bg-vd-card px-4 py-3">
            <h3 className="vd-h3 truncate">Order #{sheetOrder?.order_number}</h3>
            <Button size="sm" variant="ghost" onClick={() => setSheetOrderId(null)}>Close</Button>
          </div>
          <div className="p-4">{sheetOrder && renderPanel(sheetOrder)}</div>
        </SheetContent>
      </Sheet>

      {/* Rider roster drawer */}
      <RiderRosterDrawer
        open={rosterOpen}
        onOpenChange={setRosterOpen}
        riders={riders}
        orders={allOrders}
        dispatches={dispatches}
        movements={cashMovements}
        currency={currency}
        vendorId={user.id}
        onChanged={fetchRiders}
      />

      <WhatsAppCenterDialog open={showWhatsAppCenter} onOpenChange={setShowWhatsAppCenter} />
      <PauseOrdersDialog
        open={showPauseDialog}
        onOpenChange={setShowPauseDialog}
        vendor={user}
        onVendorUpdate={(patch) => setUser((prev) => ({ ...prev, ...patch }))}
      />
    </div>
  );
}