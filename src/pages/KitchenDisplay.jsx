import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { isItemLocked, NAV_ITEMS_BY_ID } from '@/lib/vendorNav';
import { effectivePlanTier } from '@/lib/trialStatus';
import { channelOf } from '@/lib/orderChannel';
import FeatureGateScreen from '@/components/dashboard/FeatureGateScreen';
import useStandalone from '@/hooks/useStandalone';
import StandaloneManifest from '@/components/standalone/StandaloneManifest';
import StandaloneKitchenScreen from '@/components/kitchen/standalone/StandaloneKitchenScreen';
import KitchenTicketLines from '@/components/kitchen/KitchenTicketLines';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { RefreshCw, Check, Clock, Calendar, Package } from 'lucide-react';
import { useKitchenAlert } from '@/hooks/useKitchenAlert';
import KitchenAlertBanner from '@/components/kitchen/KitchenAlertBanner';
import { useOrderAlertContext } from '@/components/alerts/OrderAlertProvider';
import { kitchenPaymentVisible, kitchenPaymentQueryClause } from '@/lib/paymentBadge';

// Channel chip per CANONICAL channel (lib/orderChannel) — the kitchen reads the
// structured source, never the legacy coarse mirror.
const CHANNEL_CHIP = {
  web_menu: { label: 'Online', cls: 'bg-blue-100 text-blue-700' },
  mobile_app: { label: 'App', cls: 'bg-blue-100 text-blue-700' },
  whatsapp: { label: 'WhatsApp', cls: 'bg-blue-100 text-blue-700' },
  phone: { label: 'Phone', cls: 'bg-blue-100 text-blue-700' },
  qr_general: { label: 'QR', cls: 'bg-blue-100 text-blue-700' },
  aggregator: { label: 'Platform', cls: 'bg-blue-100 text-blue-700' },
  unknown: { label: 'Online', cls: 'bg-blue-100 text-blue-700' },
  pos: { label: 'POS', cls: 'bg-purple-100 text-purple-700' },
  kiosk: { label: 'Kiosk', cls: 'bg-orange-100 text-orange-700' },
  table_ordering: { label: 'Table', cls: 'bg-teal-100 text-teal-700' },
  qr_table: { label: 'Table', cls: 'bg-teal-100 text-teal-700' },
};

// Split a check's lines into fired rounds. Lines without fired_at (legacy
// online/POS orders) form one implicit round keyed ''. Voided lines stay in
// their round (the kitchen must see what was pulled) but never gate a
// round's doneness. A round is done when every non-voided line reports
// item_status 'ready'.
export function splitOrderRounds(order) {
  const voidedById = Object.fromEntries((order.voided_lines || []).map((v) => [v.line_id, v]));
  const map = new Map();
  (order.items || []).forEach((line) => {
    const key = line.fired_at || '';
    if (!map.has(key)) map.set(key, { key, at: line.fired_at || null, lines: [] });
    map.get(key).lines.push(line);
  });
  const rounds = [...map.values()];
  rounds.forEach((r, i) => {
    r.index = rounds.length > 1 ? i + 1 : null;
    r.done = r.lines.filter((l) => !voidedById[l.line_id]).every((l) => l.item_status === 'ready');
  });
  return rounds;
}

// Expand an order into per-round kitchen tickets — only the rounds still
// being cooked. Round 2 of a check whose round 1 is done is its own ticket,
// with its own Mark Ready, and its urgency clock starts at its fired_at.
function toRoundTickets(order, isNew) {
  const rounds = splitOrderRounds(order);
  return rounds
    .filter((r) => !r.done)
    .map((r) => ({
      ...order,
      _roundKey: r.key,
      _roundIndex: r.index,
      _roundTotal: rounds.length,
      _roundAt: r.at,
      _isNew: isNew(order.id),
      items: r.lines,
    }));
}

export default function KitchenDisplay() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('open');
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  // Standalone mode (?app=1): wall-mounted tablet display for the wrapped
  // WebView / installed PWA. Additive only — without the param this page is
  // unchanged, and the full-rate poll + realtime subscription below stay the
  // single source of order data in BOTH modes.
  const isStandalone = useStandalone();
  useEffect(() => {
    if (effectiveUser) setUser(effectiveUser);
    else if (!resolvingVendor) base44.auth.redirectToLogin();
  }, [effectiveUser, resolvingVendor]);

  const { data: vendorProfile } = useQuery({
    queryKey: ['vendor-profile-kds', user?.id],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: user.id }).then(p => p[0] || {}),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000
  });

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['kitchen-orders', user?.id],
    // A payment-failed order never reaches the kitchen: payment_status
    // 'failed' is excluded here and in the realtime subscription below. It
    // returns only when the charge succeeds (→ paid) or staff acknowledge
    // it in Order Management (→ pending).
    queryFn: async () => {
      const rows = await base44.entities.Order.filter({
        vendor_id: user?.id,
        status: { $in: ['scheduled', 'pending', 'confirmed', 'preparing', 'ready'] },
        payment_status: { $ne: 'failed' },
        // A card payment still pending (Square charge-after-create, browser
        // died mid-checkout) is hidden exactly like 'failed': same $or clause
        // the realtime rule below uses. Cash, card-on-delivery and bank
        // transfer are legitimately unpaid and keep flowing.
        ...kitchenPaymentQueryClause(),
      }, '-created_date', 100);
      // Belt-and-braces: the same shared rule applied to the fetched page, so
      // this gate cannot silently drift from its definition. A guest-QR check
      // still awaiting staff confirmation is held OUT of the kitchen until it
      // is confirmed in the POS Open Checks panel (confirm_check clears the
      // flag and fires the lines) — the kitchen sees nothing before then.
      return rows.filter((o) => kitchenPaymentVisible(o) && !o.awaiting_confirmation);
    },
    enabled: !!user?.id,
    // Money-critical: full-rate 15s heartbeat even when the tab is hidden, so a
    // dropped realtime channel never silently stalls the kitchen. Deliberately
    // excluded from the visibility backoff (see useVisibilityPoll); the realtime
    // subscription below is the primary transport, this is the safety net.
    refetchInterval: 15000,
    refetchIntervalInBackground: true,
  });

  // Realtime subscription — replaces 5s polling with instant WebSocket updates
  useEffect(() => {
    if (!user?.id) return;
    const ACTIVE_STATUSES = ['scheduled', 'pending', 'confirmed', 'preparing', 'ready'];
    const unsubscribe = base44.entities.Order.subscribe((event) => {
      const order = event.data;
      if (!order || order.vendor_id !== user.id) return;
      queryClient.setQueryData(['kitchen-orders', user.id], (old = []) => {
        // Kitchen visibility = active status AND payment not failed AND not a
        // card charge still pending (same rule as the query above). A failed
        // or still-in-flight charge drops the order out of the kitchen live;
        // a retry that goes through brings it back.
        // A guest-QR check awaiting staff confirmation is held out of the
        // kitchen; the confirm (which clears awaiting_confirmation) arrives as
        // an update and brings the ticket in at that moment.
        const kitchenVisible = ACTIVE_STATUSES.includes(order.status) && kitchenPaymentVisible(order) && !order.awaiting_confirmation;
        if (event.type === 'create') {
          if (!kitchenVisible || old.some(o => o.id === order.id)) return old;
          return [order, ...old];
        }
        if (event.type === 'update') {
          const exists = old.some(o => o.id === order.id);
          if (kitchenVisible) {
            return exists ? old.map(o => o.id === order.id ? order : o) : [order, ...old];
          }
          return exists ? old.filter(o => o.id !== order.id) : old;
        }
        if (event.type === 'delete') {
          return old.filter(o => o.id !== order.id);
        }
        return old;
      });
    });
    return () => unsubscribe();
  }, [user?.id, queryClient]);

  // Round-level Mark Ready: server-side per-line item_status update via
  // manageKdsRounds (vendor-session auth), which flips the whole order to
  // 'ready' only when every non-voided line is cooked.
  const markRoundReady = useMutation({
    mutationFn: ({ orderId, roundKey }) =>
      base44.functions
        .invoke('manageKdsRounds', { action: 'mark_ready', order_id: orderId, round_key: roundKey ?? '' })
        .then((res) => res.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    }
  });

  const { isNewOrder, acknowledge: ackKitchenAlert, soundEnabled, toggleSound, alertActive, newOrderIds } = useKitchenAlert(orders);
  const orderAlert = useOrderAlertContext();
  // Kitchen acknowledging a ticket also acknowledges the app-level alert —
  // the provider owns the sound, so its loop must stop too.
  const acknowledge = () => { ackKitchenAlert(); orderAlert?.acknowledge(); };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  const effectiveTier = effectivePlanTier(user);
  if (isItemLocked(NAV_ITEMS_BY_ID['kitchen'], effectiveTier)) {
    if (isStandalone) {
      return (
        <div className="fixed inset-0 bg-gray-950 flex items-center justify-center p-6">
          <div className="max-w-sm w-full bg-gray-900 rounded-2xl border border-gray-800 p-8 text-center">
            <Package className="w-10 h-10 text-gray-700 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-white">Kitchen Display</h1>
            <p className="text-sm text-gray-400 mt-2">
              This app is part of the Standard package. Upgrade from the OrderFlow dashboard to start using it.
            </p>
          </div>
        </div>
      );
    }
    return <FeatureGateScreen moduleId="kitchen" user={user} />;
  }

  const prepLeadTimeMs = (vendorProfile?.scheduled_orders_min_lead_time ?? 30) * 60 * 1000;
  const openOrders = orders.filter(o => {
    if (['confirmed', 'preparing'].includes(o.status)) return true;
    if (o.status === 'scheduled' && o.scheduled_for) {
      return Date.now() >= new Date(o.scheduled_for).getTime() - prepLeadTimeMs;
    }
    return false;
  });
  const completedOrders = orders.filter(o => o.status === 'ready');

  // The open tab is round-based: each cooking round is its own ticket. A
  // check whose every round is done has already been flipped to 'ready'
  // server-side and lives on the completed tab as a whole-order card.
  const roundTickets = openOrders.flatMap((o) => toRoundTickets(o, isNewOrder));

  // Ticket urgency clock: for an appended round it starts at the round's
  // fired_at (round 2 is fresh food, not an hour-old ticket); whole orders
  // and legacy lines fall back to created_date.
  const ticketTime = (t) => t._roundAt || t.created_date;

  const getOrderColor = (t) => {
    const elapsed = Date.now() - new Date(ticketTime(t)).getTime();
    const minutes = elapsed / (1000 * 60);
    
    if (minutes > 30) return 'bg-red-500';
    if (minutes > 15) return 'bg-orange-500';
    return 'bg-blue-400';
  };

  const getOrderTextColor = (t) => {
    const elapsed = Date.now() - new Date(ticketTime(t)).getTime();
    const minutes = elapsed / (1000 * 60);
    
    if (minutes > 30) return 'text-red-600';
    if (minutes > 15) return 'text-orange-600';
    return 'text-blue-600';
  };

  const getElapsedTime = (date) => {
    const elapsed = Date.now() - new Date(date).getTime();
    const minutes = Math.floor(elapsed / (1000 * 60));
    return `${minutes}m`;
  };

  const handleMarkReady = (orderId, roundKey) => {
    markRoundReady.mutate({ orderId, roundKey });
  };

  // Standalone render: the whole viewport is the wall display — huge type,
  // two columns, one action per ticket. Round tickets are passed through as
  // `openOrders`; each carries its own _roundKey for the per-round action.
  if (isStandalone) {
    return (
      <>
        <StandaloneManifest appKey="kitchen" />
        <StandaloneKitchenScreen
          user={user}
          openOrders={roundTickets}
          completedOrders={completedOrders}
          isLoading={isLoading}
          isPending={markRoundReady.isPending}
          isNewOrder={isNewOrder}
          alertActive={alertActive}
          newOrderIds={newOrderIds}
          soundEnabled={soundEnabled}
          toggleSound={toggleSound}
          acknowledge={acknowledge}
          onMarkReady={handleMarkReady}
        />
      </>
    );
  }

  const displayTickets = activeTab === 'open' ? roundTickets : completedOrders;

  // Group tickets into 3 columns
  const columns = [[], [], []];
  displayTickets.forEach((ticket, index) => {
    columns[index % 3].push(ticket);
  });

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-bold text-white">Kitchen Display</h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })}
            className="bg-gray-800 border-gray-700 text-white"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
        
        <div className="flex gap-2">
          <Button
            onClick={() => setActiveTab('open')}
            className={activeTab === 'open' ? 'bg-white text-gray-900' : 'bg-gray-800 text-white border border-gray-700'}
          >
            {roundTickets.length} Open
          </Button>
          <Button
            onClick={() => setActiveTab('completed')}
            className={activeTab === 'completed' ? 'bg-white text-gray-900' : 'bg-gray-800 text-white border border-gray-700'}
          >
            Completed
          </Button>
        </div>

        <div className="flex gap-2 items-center">
          <KitchenAlertBanner
            alertActive={alertActive}
            newCount={newOrderIds.size}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            onAcknowledge={acknowledge}
          />
        </div>
      </div>

      {/* Ticket Grid */}
      <div className="grid grid-cols-3 gap-4">
        {columns.map((column, colIndex) => (
          <div key={colIndex} className="space-y-4">
            {column.map((ticket) => (
              <Card 
                key={`${ticket.id}-${ticket._roundKey ?? 'all'}`} 
                className={`${getOrderColor(ticket)} border-0 overflow-hidden ${ticket._isNew ? 'ring-4 ring-yellow-400 animate-pulse' : ''}`}
              >
                <CardContent className="p-0">
                  {/* Header */}
                  <div className="bg-white/95 p-4 border-b border-gray-200">
                    {ticket._isNew && (
                      <div className="mb-2">
                        <span className="inline-block bg-yellow-400 text-yellow-900 text-xs font-extrabold px-2 py-0.5 rounded-full animate-bounce">
                          ⚡ NEW
                        </span>
                      </div>
                    )}
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        {/* Kitchen staff call out the ticket number, not the
                            customer. Nameless POS orders therefore show the
                            order token prominently instead of a meaningless
                            "Walk-in Customer" placeholder. */}
                        {(() => {
                          const isWalkIn = !ticket.customer_name || ticket.customer_name.trim().toLowerCase() === 'walk-in customer';
                          return (
                            <h3 className="font-bold text-lg text-gray-900">
                              {isWalkIn
                                ? `#${ticket.order_token || ticket.order_number}`
                                : ticket.customer_name}
                            </h3>
                          );
                        })()}
                        <p className="text-sm text-gray-600">
                          {new Date(ticketTime(ticket)).toLocaleTimeString('en-US', { 
                            hour: '2-digit', 
                            minute: '2-digit' 
                          })}
                        </p>
                        {ticket._roundIndex && (
                          <span className="inline-block mt-1 bg-indigo-100 text-indigo-700 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            Round {ticket._roundIndex} of {ticket._roundTotal}
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="flex items-center gap-1 justify-end mb-1">
                          {CHANNEL_CHIP[channelOf(ticket)] && (
                            <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${CHANNEL_CHIP[channelOf(ticket)].cls}`}>
                              {CHANNEL_CHIP[channelOf(ticket)].label}
                            </span>
                          )}
                        </div>
                        <div className={`text-sm font-semibold ${getOrderTextColor(ticket)}`}>
                          {ticket.order_type === 'delivery' ? 'Delivery' : 
                           ticket.order_type === 'pickup' ? 'Pickup' : 'Dine In'}
                        </div>
                        {ticket.table_number && (
                          <p className="text-xs text-gray-500">Table {ticket.table_number}</p>
                        )}
                        {ticket.order_number && (
                          <p className="text-xs text-gray-500">#{ticket.order_number.slice(-4)}</p>
                        )}
                      </div>
                    </div>

                    {ticket.is_scheduled && ticket.scheduled_for && (
                      <div className="flex items-center gap-1.5 text-sm font-bold text-cyan-700 bg-cyan-50 rounded px-2 py-1 mb-2">
                        <Calendar className="w-4 h-4" />
                        <span>
                          Scheduled for {new Date(ticket.scheduled_for).toLocaleString('en-US', {
                            weekday: 'short', month: 'short', day: 'numeric',
                            hour: 'numeric', minute: '2-digit', hour12: true
                          })}
                        </span>
                      </div>
                    )}

                    {/* Order-level note — kitchen must act on it (allergies,
                        cooking requests). Rendered bold so it survives a
                        two-metre read. */}
                    {ticket.notes && (
                      <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                        📝 {ticket.notes}
                      </div>
                    )}
                  </div>

                  {/* Items — voided lines stay visible (red, struck through) so
                      the kitchen always sees what was pulled off a check */}
                  <div className="bg-white p-4 space-y-2">
                    <KitchenTicketLines ticket={ticket} />
                  </div>

                  {/* Footer */}
                  {activeTab === 'open' && (
                    <div className="bg-white border-t border-gray-200 p-3">
                      <Button
                        onClick={() => handleMarkReady(ticket.id, ticket._roundKey)}
                        className="w-full bg-green-600 hover:bg-green-700 text-white"
                        disabled={markRoundReady.isPending}
                      >
                        <Check className="w-4 h-4 mr-2" />
                        {ticket._roundIndex ? `Round ${ticket._roundIndex} Ready` : 'Mark Ready'}
                      </Button>
                    </div>
                  )}

                  {activeTab === 'completed' && (
                    <div className="bg-white border-t border-gray-200 p-3 text-center">
                      <span className="text-sm text-gray-600">
                        Ready {getElapsedTime(ticket.updated_date)} ago
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ))}
      </div>

      {displayTickets.length === 0 && (
        <div className="text-center py-20">
          <div className="text-gray-500 text-xl">No orders to display</div>
        </div>
      )}
    </div>
  );
}