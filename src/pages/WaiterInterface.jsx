import { toast } from '@/lib/dialogs';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import WaiterTerminalLogin from '@/components/waiter/WaiterTerminalLogin';
import WaiterTableGrid from '@/components/waiter/WaiterTableGrid';
import WaiterCheckPanel from '@/components/waiter/WaiterCheckPanel';
import ItemCustomizationDialog from '@/components/waiter/ItemCustomizationDialog';
import { useWaiterOffline } from '@/hooks/useWaiterOffline';
import {
  UserCheck, Grid, ChefHat, LogOut, Users, WifiOff, CheckCircle,
  Sparkles, Clock, Receipt, AlertCircle,
} from 'lucide-react';

// Waiter tablet. Authentication is two-layer (device terminal token + staff
// PIN, both validated server-side in managePOSTerminal) — this page never
// touches vendor entities directly and holds no vendor session. Every order
// action (create check, append round, void line) runs through the server,
// which prices all lines from stored menu data.
export default function WaiterInterface() {
  const [session, setSession] = useState(null); // { staff, vendor, terminal, staffPin }
  const [terminalToken, setTerminalToken] = useState(() => localStorage.getItem('waiter_terminal_token') || '');
  const [selectedTable, setSelectedTable] = useState(null);
  const [cart, setCart] = useState([]);
  const [orderNote, setOrderNote] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [actionsTable, setActionsTable] = useState(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // Idempotency key for a new check — stable across retries of the same send
  // (including offline queue replay), cleared when the cart empties.
  const checkKeyRef = useRef(null);

  // All tablet data comes from one server call: menu (full customization
  // data), tables, open checks and the signed-in waiter's record.
  // NOTE: declared BEFORE useWaiterOffline below — that hook receives
  // refreshData as an argument, so it must already be initialized here.
  const { data: waiterData, refetch: refreshData } = useQuery({
    queryKey: ['waiter-data', terminalToken],
    queryFn: async () => {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_waiter_data',
        terminal_token: terminalToken,
      });
      if (!res.data?.success) throw new Error(res.data?.error || 'Could not load tablet data');
      return res.data;
    },
    enabled: !!session && !!terminalToken,
    ...visibilityPollOptions(30 * 1000),
  });

  // Offline queue for sends — refreshData, declared above, is the callback
  // fired after the queue drains so the tablet shows the server's state.
  const { isOnline, queuedCount, queueOp } = useWaiterOffline(refreshData);

  const handleLogin = (loginResult) => {
    setTerminalToken(localStorage.getItem('waiter_terminal_token') || '');
    setSession(loginResult);
  };

  const handleLogout = () => {
    setSession(null);
    setCart([]);
    setSelectedTable(null);
    setOrderNote('');
  };

  // Shared action invoker — attaches the device token and staff PIN, throws
  // readable errors from the response body.
  const waiterAction = async (payload) => {
    const res = await base44.functions.invoke('managePOSTerminal', {
      terminal_token: terminalToken,
      staff_pin: session.staffPin,
      ...payload,
    });
    if (!res.data?.success) {
      throw new Error(res.data?.error || 'Request failed');
    }
    return res.data;
  };

  const tables = waiterData?.tables || [];
  const checks = waiterData?.checks || [];
  const menuItems = waiterData?.menu_items || [];
  const categories = (waiterData?.categories || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const myTableIds = session?.staff?.assigned_tables || [];

  const checkForTable = (tableId) => checks.find((c) => c.table_id === tableId);

  // Deep link from Table Management (?table=<id>) preselects that table.
  const urlTableId = new URLSearchParams(window.location.search).get('table');
  useEffect(() => {
    if (!urlTableId || !session) return;
    const match = tables.find((t) => t.id === urlTableId);
    if (match && selectedTable?.id !== match.id) setSelectedTable(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTableId, session, tables.length]);

  // Fresh check key whenever the cart empties — a rebuilt cart must never be
  // mistaken for a retry of the old send.
  useEffect(() => {
    if (cart.length === 0) checkKeyRef.current = null;
  }, [cart.length]);

  // ── Cart (items in the waiter's hand, nothing sent yet) ──
  const addToCart = (item, variation = null, selections = []) => {
    const itemUnitPrice =
      item.base_price +
      (variation?.price || 0) +
      selections.reduce((sum, sel) => sum + (sel.price || sel.price_adjustment || 0), 0);
    setCart((c) => [
      ...c,
      {
        id: `${item.id}-${variation?.name || 'base'}-${selections.map((s) => s.name).sort().join(',')}-${Date.now()}`,
        item_id: item.id,
        name: item.name,
        base_price: item.base_price,
        variation,
        selections,
        quantity: 1,
        total: itemUnitPrice,
      },
    ]);
    setSelectedItem(null);
  };

  const updateQuantity = (cartId, change) => {
    setCart((c) =>
      c
        .map((item) => {
          if (item.id !== cartId) return item;
          const newQuantity = Math.max(0, item.quantity + change);
          if (newQuantity === 0) return null;
          const unitPrice = item.total / item.quantity;
          return { ...item, quantity: newQuantity, total: unitPrice * newQuantity };
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (cartId) => setCart((c) => c.filter((item) => item.id !== cartId));

  const cartTotal = (cart || []).reduce((sum, item) => sum + item.total, 0);

  // Choices only — the server prices every line from stored menu data.
  const cartToLines = () =>
    (cart || []).map((item) => {
      const selections = item.selections || [];
      return {
        menu_item_id: item.item_id,
        name: item.name,
        client_line_id: item.id,
        quantity: item.quantity || 1,
        variation: item.variation?.name || '',
        addons: selections.filter((s) => !s?.group).map((s) => s?.name ?? ''),
        customizations: selections.filter((s) => s?.group).map((s) => ({
          group: s.group,
          option: s.name,
        })),
      };
    });

  const handleSend = async () => {
    if (!selectedTable) {
      toast.info('Please select a table first');
      return;
    }
    if (cart.length === 0) {
      toast.info('Cart is empty');
      return;
    }

    const existingCheck = checkForTable(selectedTable.id);
    const items = cartToLines();

    // One idempotency key per new-check send; appends replay safely by
    // client_line_id instead.
    if (!existingCheck && !checkKeyRef.current) {
      checkKeyRef.current = `wc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    const client_order_id = existingCheck ? null : checkKeyRef.current;

    if (!isOnline) {
      queueOp({
        action: existingCheck ? 'append_check_items' : 'create_table_check',
        terminal_token: terminalToken,
        staff_pin: session.staffPin,
        ...(existingCheck ? { order_id: existingCheck.id } : { table_id: selectedTable.id }),
        client_order_id,
        items,
        notes: orderNote || '',
      });
      setCart([]);
      setOrderNote('');
      toast.success('Offline — round queued. It will send when the connection returns.');
      return;
    }

    setSending(true);
    try {
      await waiterAction(
        existingCheck
          ? { action: 'append_check_items', order_id: existingCheck.id, items, notes: orderNote || '' }
          : { action: 'create_table_check', table_id: selectedTable.id, items, notes: orderNote || '', client_order_id }
      );
      setCart([]);
      setOrderNote('');
      refreshData();
      toast.success(existingCheck ? 'Round sent to the kitchen' : 'Check opened & sent to the kitchen');
    } catch (error) {
      refreshData();
      toast.error(error.message || 'Failed to send. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleVoid = async (lineId, reason) => {
    try {
      const check = checkForTable(selectedTable.id);
      await waiterAction({ action: 'void_check_line', order_id: check.id, line_id: lineId, reason });
      refreshData();
      toast.success('Line voided — the kitchen has been notified');
    } catch (error) {
      toast.error(error.message || 'Failed to void the line');
    }
  };

  // Confirm a held guest QR first order — staff-only server-side (terminal
  // token + staff PIN): fires the held lines to the kitchen.
  const handleConfirmCheck = async () => {
    const check = checkForTable(selectedTable.id);
    if (!check) return;
    setConfirming(true);
    try {
      await waiterAction({ action: 'confirm_check', order_id: check.id });
      refreshData();
      toast.success('Guest order confirmed — sent to the kitchen');
    } catch (error) {
      refreshData();
      toast.error(error.message || 'Failed to confirm the order');
    } finally {
      setConfirming(false);
    }
  };

  // Table status changes ride the existing POS terminal action.
  const handleTableStatus = async (table, status) => {
    try {
      await base44.functions.invoke('managePOSTerminal', {
        action: 'set_table_status',
        terminal_token: terminalToken,
        table_id: table.id,
        status,
      });
      refreshData();
      setActionsTable(null);
    } catch (error) {
      toast.error(error.message || 'Failed to update the table');
    }
  };

  const handleAssign = async (mode, tableIds) => {
    try {
      const data = await waiterAction({ action: 'assign_tables_to_staff', table_ids: tableIds, mode });
      setSession((s) => ({ ...s, staff: { ...s.staff, assigned_tables: data.assigned_tables } }));
      setActionsTable(null);
      toast.success(mode === 'add' ? 'Tables assigned to you' : 'Tables unassigned');
    } catch (error) {
      toast.error(error.message || 'Assignment failed');
    }
  };

  const handleAssignSection = (table) => {
    const zone = (table.location || '').trim();
    const sectionTables = zone ? tables.filter((t) => (t.location || '').trim() === zone) : [table];
    handleAssign('add', sectionTables.map((t) => t.id));
  };

  // ── Login screen (no session yet) ──
  if (!session) {
    return <WaiterTerminalLogin onSuccess={handleLogin} />;
  }

  const currency = session.vendor?.vendor_currency || 'USD';
  const myTables = tables.filter((t) => myTableIds.includes(t.id));
  const isMine = (table) => myTableIds.includes(table.id);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Item customization dialog */}
      {selectedItem && (
        <ItemCustomizationDialog
          item={selectedItem}
          currency={currency}
          onAddToCart={addToCart}
          onClose={() => setSelectedItem(null)}
        />
      )}

      {/* Table actions dialog (status changes + self-assignment) */}
      <Dialog open={!!actionsTable} onOpenChange={(o) => !o && setActionsTable(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Table Actions</DialogTitle>
            <DialogDescription>Manage table status and assignments</DialogDescription>
          </DialogHeader>
          {actionsTable && (
            <div className="space-y-4">
              <div className="text-center py-2">
                <h3 className="text-2xl font-bold">Table {actionsTable.table_number}</h3>
                <Badge className="mt-2">{actionsTable.status}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => handleTableStatus(actionsTable, 'available')} className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-600" /> Ready for Service
                </Button>
                <Button variant="outline" onClick={() => handleTableStatus(actionsTable, 'cleaning')} className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-600" /> Needs Cleaning
                </Button>
                <Button variant="outline" onClick={() => handleTableStatus(actionsTable, 'occupied')} className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-red-600" /> Occupied
                </Button>
                <Button variant="outline" onClick={() => handleTableStatus(actionsTable, actionsTable.status === 'needs_bill' ? 'occupied' : 'needs_bill')} className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-amber-600" />
                  {actionsTable.status === 'needs_bill' ? 'Clear Bill Flag' : 'Needs Bill'}
                </Button>
                <Button variant="outline" onClick={() => handleTableStatus(actionsTable, 'reserved')} className="flex items-center gap-2 col-span-2">
                  <Clock className="w-4 h-4 text-yellow-600" /> Reserved
                </Button>
              </div>

              <div className="space-y-2 pt-4 border-t">
                <p className="text-sm font-semibold">Assignment:</p>
                <Button
                  variant={isMine(actionsTable) ? 'destructive' : 'default'}
                  className="w-full"
                  onClick={() => handleAssign(isMine(actionsTable) ? 'remove' : 'add', [actionsTable.id])}
                >
                  {isMine(actionsTable) ? 'Unassign from Me' : 'Assign to Me'}
                </Button>
                {(actionsTable.location || '').trim() && (
                  <Button variant="outline" className="w-full" onClick={() => handleAssignSection(actionsTable)}>
                    <Users className="w-4 h-4 mr-2" />
                    Take whole section ({(actionsTable.location || '').trim()})
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="bg-blue-600 text-white p-4 shadow-lg">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">{session.vendor?.vendor_name}</h1>
            <p className="text-sm text-blue-100">
              {session.staff?.name} · {session.terminal?.terminal_name}
              {session.terminal?.assigned_section ? ` (${session.terminal.assigned_section})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {!isOnline && (
              <Badge className="bg-amber-500 text-white">
                <WifiOff className="w-3 h-3 mr-1" /> Offline{queuedCount > 0 ? ` · ${queuedCount} queued` : ''}
              </Badge>
            )}
            <div className="text-right">
              <div className="text-sm text-blue-100">Today's Orders</div>
              <div className="text-xl font-bold">{session.staff?.total_orders_taken || 0}</div>
            </div>
            <Button variant="secondary" onClick={handleLogout}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 p-6">
        {/* Tables & Menu */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="my-tables">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="my-tables">
                <UserCheck className="w-4 h-4 mr-2" />
                My Tables ({myTables.length})
              </TabsTrigger>
              <TabsTrigger value="all-tables">
                <Grid className="w-4 h-4 mr-2" />
                All Tables
              </TabsTrigger>
              <TabsTrigger value="menu">
                <ChefHat className="w-4 h-4 mr-2" />
                Menu
              </TabsTrigger>
            </TabsList>

            <TabsContent value="my-tables" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>My Assigned Tables</CardTitle>
                </CardHeader>
                <CardContent>
                  {myTables.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <AlertCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm">No tables assigned to you yet</p>
                      <p className="text-xs mt-1">Go to All Tables, long-press a table to assign it to you</p>
                    </div>
                  ) : (
                    <WaiterTableGrid
                      tables={myTables}
                      checks={checks}
                      myTableIds={myTableIds}
                      selectedTableId={selectedTable?.id}
                      onSelect={setSelectedTable}
                      onOpenActions={setActionsTable}
                      onFreeTable={(t) => handleTableStatus(t, 'available')}
                    />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="all-tables" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>All Tables</CardTitle>
                </CardHeader>
                <CardContent>
                  <WaiterTableGrid
                    tables={tables}
                    checks={checks}
                    myTableIds={myTableIds}
                    selectedTableId={selectedTable?.id}
                    onSelect={setSelectedTable}
                    onOpenActions={setActionsTable}
                    onFreeTable={(t) => handleTableStatus(t, 'available')}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="menu" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Menu Items</CardTitle>
                </CardHeader>
                <CardContent>
                  {categories.map((category) => {
                    const categoryItems = menuItems.filter((item) => item.category_id === category.id);
                    if (categoryItems.length === 0) return null;
                    return (
                      <div key={category.id} className="mb-6">
                        <h3 className="font-bold text-lg mb-3">{category.name}</h3>
                        <div className="grid md:grid-cols-2 gap-3">
                          {categoryItems.map((item) => {
                            const hasOptions =
                              (item.variations && item.variations.length > 0) ||
                              (item.addons && item.addons.length > 0) ||
                              (item.customization_groups && item.customization_groups.length > 0);
                            let displayPrice = item.base_price;
                            let showFromPrice = false;
                            if (item.variations && item.variations.length > 0) {
                              displayPrice = item.base_price + Math.min(...item.variations.map((v) => v.price));
                              showFromPrice = true;
                            }
                            return (
                              <button
                                key={item.id}
                                onClick={() => {
                                  if (hasOptions) setSelectedItem(item);
                                  else addToCart(item);
                                }}
                                className="text-left p-4 rounded-lg border hover:border-blue-400 hover:bg-blue-50 transition"
                              >
                                <div className="flex justify-between items-start">
                                  <div className="flex-1">
                                    <div className="font-semibold">{item.name}</div>
                                    {item.description && (
                                      <div className="text-xs text-gray-600 mt-1">
                                        {item.description.substring(0, 50)}...
                                      </div>
                                    )}
                                    {hasOptions && (
                                      <div className="mt-2">
                                        <Badge variant="secondary" className="text-xs">Customizable</Badge>
                                      </div>
                                    )}
                                  </div>
                                  <div className="font-bold text-blue-600 ml-2">
                                    {showFromPrice && <span className="text-xs font-normal mr-1">From</span>}
                                    {currency} {displayPrice?.toFixed(2) || '0.00'}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Check panel */}
        <div>
          <WaiterCheckPanel
            table={selectedTable}
            check={selectedTable ? checkForTable(selectedTable.id) : null}
            cart={cart}
            cartTotal={cartTotal}
            currency={currency}
            note={orderNote}
            onNoteChange={setOrderNote}
            onSend={handleSend}
            sending={sending}
            onVoid={handleVoid}
            onQtyChange={updateQuantity}
            onRemoveLine={removeFromCart}
            onClearCart={() => setCart([])}
            onConfirm={handleConfirmCheck}
            confirming={confirming}
            isOnline={isOnline}
            queuedCount={queuedCount}
          />
        </div>
      </div>
    </div>
  );
}