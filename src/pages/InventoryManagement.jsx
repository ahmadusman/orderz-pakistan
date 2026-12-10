import { confirmDialog } from '@/lib/dialogs';
import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ArrowLeft, Plus, Search, Package, AlertTriangle, TrendingDown, DollarSign,
  Edit2, Trash2, ArrowUpDown, Truck, FileText, Star, Phone, Mail, CheckCircle,
  Boxes, ClipboardList,
} from 'lucide-react';
import InventoryItemDialog from '@/components/inventory/InventoryItemDialog';
import StockAdjustDialog from '@/components/inventory/StockAdjustDialog';
import SupplierDialog from '@/components/inventory/SupplierDialog';
import PurchaseOrderDialog from '@/components/inventory/PurchaseOrderDialog';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';

const CATEGORY_COLORS = {
  ingredients: 'bg-amber-100 text-amber-700',
  beverages: 'bg-blue-100 text-blue-700',
  packaging: 'bg-purple-100 text-purple-700',
  supplies: 'bg-gray-100 text-gray-700',
  other: 'bg-pink-100 text-pink-700',
};

const PO_STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-600',
  sent: 'bg-blue-100 text-blue-700',
  confirmed: 'bg-indigo-100 text-indigo-700',
  partially_received: 'bg-amber-100 text-amber-700',
  received: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

export default function InventoryManagement() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [itemDialog, setItemDialog] = useState({ open: false, item: null });
  const [stockDialog, setStockDialog] = useState({ open: false, item: null });
  const [supplierDialog, setSupplierDialog] = useState({ open: false, supplier: null });
  const [poDialog, setPoDialog] = useState(false);
  const [txFilter, setTxFilter] = useState('all');

  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const vid = user?.id;

  const { data: items = [], isLoading: loadingItems } = useQuery({
    queryKey: ['inventory-items', vid], queryFn: () => base44.entities.InventoryItem.filter({ vendor_id: vid }),
    enabled: !!vid,
  });
  const { data: transactions = [] } = useQuery({
    queryKey: ['inventory-tx', vid], queryFn: () => base44.entities.InventoryTransaction.filter({ vendor_id: vid }, '-created_date', 100),
    enabled: !!vid,
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ['inventory-suppliers', vid], queryFn: () => base44.entities.Supplier.filter({ vendor_id: vid }),
    enabled: !!vid,
  });
  const { data: purchaseOrders = [] } = useQuery({
    queryKey: ['inventory-pos', vid], queryFn: () => base44.entities.PurchaseOrder.filter({ vendor_id: vid }, '-created_date', 50),
    enabled: !!vid,
  });

  // ── Derived stats ──
  const stats = useMemo(() => {
    const totalItems = items.length;
    const lowStock = items.filter(i => i.current_stock <= (i.minimum_stock || 0) && i.current_stock > 0);
    const outOfStock = items.filter(i => i.current_stock <= 0);
    const totalValue = items.reduce((sum, i) => sum + (i.current_stock || 0) * (i.unit_cost || 0), 0);
    return { totalItems, lowStock: lowStock.length, outOfStock: outOfStock.length, totalValue };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const matchSearch = i.item_name?.toLowerCase().includes(search.toLowerCase());
      const matchCat = categoryFilter === 'all' || i.category === categoryFilter;
      return matchSearch && matchCat;
    });
  }, [items, search, categoryFilter]);

  const filteredTx = useMemo(() => {
    if (txFilter === 'all') return transactions;
    return transactions.filter(t => t.transaction_type === txFilter);
  }, [transactions, txFilter]);

  // ── Mutations ──
  const saveItemMutation = useMutation({
    mutationFn: async (data) => {
      if (itemDialog.item) return base44.entities.InventoryItem.update(itemDialog.item.id, data);
      return base44.entities.InventoryItem.create({ ...data, vendor_id: vid });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['inventory-items'] }); setItemDialog({ open: false, item: null }); },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id) => base44.entities.InventoryItem.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['inventory-items'] }),
  });

  const stockAdjustMutation = useMutation({
    mutationFn: async ({ type, quantity, reason, notes }) => {
      const item = stockDialog.item;
      const sign = type === 'in' ? 1 : (type === 'out' || type === 'waste') ? -1 : 0;
      const newBalance = type === 'adjustment' ? quantity : item.current_stock + (sign * quantity);
      await base44.entities.InventoryItem.update(item.id, { current_stock: newBalance });
      await base44.entities.InventoryTransaction.create({
        vendor_id: vid, inventory_item_id: item.id, item_name: item.item_name,
        transaction_type: type, quantity: sign * quantity, unit: item.unit,
        cost_per_unit: item.unit_cost || 0, total_cost: Math.abs(quantity) * (item.unit_cost || 0),
        balance_after: newBalance, reason, notes,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-tx'] });
      setStockDialog({ open: false, item: null });
    },
  });

  const saveSupplierMutation = useMutation({
    mutationFn: async (data) => {
      if (supplierDialog.supplier) return base44.entities.Supplier.update(supplierDialog.supplier.id, data);
      return base44.entities.Supplier.create({ ...data, vendor_id: vid });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] }); setSupplierDialog({ open: false, supplier: null }); },
  });

  const deleteSupplierMutation = useMutation({
    mutationFn: (id) => base44.entities.Supplier.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['inventory-suppliers'] }),
  });

  const createPOMutation = useMutation({
    mutationFn: async (data) => {
      const poNumber = `PO-${Date.now().toString().slice(-6)}`;
      return base44.entities.PurchaseOrder.create({
        ...data, vendor_id: vid, po_number: poNumber, order_date: new Date().toISOString().slice(0, 10), status: 'draft',
      });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['inventory-pos'] }); setPoDialog(false); },
  });

  const receivePOMutation = useMutation({
    mutationFn: async (po) => {
      const updates = [];
      for (const li of po.items) {
        const recv = li.received_quantity || 0;
        const remaining = li.quantity - recv;
        if (remaining <= 0) continue;
        const item = items.find(i => i.id === li.inventory_item_id);
        if (item) {
          const newStock = (item.current_stock || 0) + remaining;
          updates.push(base44.entities.InventoryItem.update(item.id, { current_stock: newStock }));
          updates.push(base44.entities.InventoryTransaction.create({
            vendor_id: vid, inventory_item_id: item.id, item_name: item.item_name,
            transaction_type: 'in', quantity: remaining, unit: li.unit,
            cost_per_unit: li.unit_cost || 0, total_cost: remaining * (li.unit_cost || 0),
            balance_after: newStock, reason: `PO ${po.po_number} received`, notes: '',
          }));
        }
      }
      await Promise.all(updates);
      await base44.entities.PurchaseOrder.update(po.id, {
        status: 'received',
        items: po.items.map(li => ({ ...li, received_quantity: li.quantity })),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-pos'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-tx'] });
    },
  });

  const updatePOStatusMutation = useMutation({
    mutationFn: ({ po, status }) => base44.entities.PurchaseOrder.update(po.id, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['inventory-pos'] }),
  });

  if (resolvingVendor) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-gray-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="px-4 md:px-8 py-4 flex items-center gap-4 max-w-7xl mx-auto">
          <button onClick={() => navigate(createPageUrl('VendorDashboard'))} className="p-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
              <Boxes className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900">Inventory Management</h1>
              <p className="text-xs text-gray-500">Track stock, suppliers & purchase orders</p>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-8 py-6 max-w-7xl mx-auto">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 flex-wrap h-auto">
            <TabsTrigger value="overview" className="gap-1.5"><ClipboardList className="w-4 h-4" /> Overview</TabsTrigger>
            <TabsTrigger value="items" className="gap-1.5"><Package className="w-4 h-4" /> Items</TabsTrigger>
            <TabsTrigger value="movements" className="gap-1.5"><ArrowUpDown className="w-4 h-4" /> Movements</TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-1.5"><Truck className="w-4 h-4" /> Suppliers</TabsTrigger>
            <TabsTrigger value="orders" className="gap-1.5"><FileText className="w-4 h-4" /> Purchase Orders</TabsTrigger>
          </TabsList>

          {/* ── OVERVIEW ── */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard icon={Package} label="Total Items" value={stats.totalItems} color="bg-indigo-100 text-indigo-600" />
              <StatCard icon={AlertTriangle} label="Low Stock" value={stats.lowStock} color="bg-amber-100 text-amber-600" />
              <StatCard icon={TrendingDown} label="Out of Stock" value={stats.outOfStock} color="bg-red-100 text-red-600" />
              <StatCard icon={DollarSign} label="Inventory Value" value={`$${stats.totalValue.toFixed(2)}`} color="bg-green-100 text-green-600" />
            </div>

            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-500" /> Low Stock Alerts</h3>
              {items.filter(i => i.current_stock <= (i.minimum_stock || 0)).length === 0 ? (
                <p className="text-sm text-gray-400 py-4 text-center">All items are well stocked 🎉</p>
              ) : (
                <div className="space-y-2">
                  {items.filter(i => i.current_stock <= (i.minimum_stock || 0)).map(item => (
                    <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-amber-50 border border-amber-100">
                      <div>
                        <p className="font-medium text-sm text-gray-800">{item.item_name}</p>
                        <p className="text-xs text-gray-500">Min: {item.minimum_stock} {item.unit} · Reorder at: {item.reorder_point} {item.unit}</p>
                      </div>
                      <Badge className={item.current_stock <= 0 ? 'bg-red-500' : 'bg-amber-500'}>
                        {item.current_stock} {item.unit} left
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ── ITEMS ── */}
          <TabsContent value="items" className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="flex gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <Input placeholder="Search items..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
                </div>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {['ingredients', 'beverages', 'packaging', 'supplies', 'other'].map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => setItemDialog({ open: true, item: null })} className="w-full sm:w-auto"><Plus className="w-4 h-4 mr-1" /> Add Item</Button>
            </div>

            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {loadingItems ? (
                <p className="p-8 text-center text-gray-400">Loading...</p>
              ) : filteredItems.length === 0 ? (
                <p className="p-8 text-center text-gray-400">No inventory items found. Click "Add Item" to get started.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                      <tr>
                        <th className="text-left px-4 py-3">Item</th>
                        <th className="text-left px-4 py-3">Category</th>
                        <th className="text-right px-4 py-3">Stock</th>
                        <th className="text-right px-4 py-3">Min</th>
                        <th className="text-right px-4 py-3">Unit Cost</th>
                        <th className="text-right px-4 py-3">Value</th>
                        <th className="text-center px-4 py-3">Status</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredItems.map(item => {
                        const isLow = item.current_stock <= (item.minimum_stock || 0);
                        const isOut = item.current_stock <= 0;
                        return (
                          <tr key={item.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-medium text-gray-800">{item.item_name}</td>
                            <td className="px-4 py-3"><Badge className={CATEGORY_COLORS[item.category]}>{item.category}</Badge></td>
                            <td className="px-4 py-3 text-right font-semibold">{item.current_stock} {item.unit}</td>
                            <td className="px-4 py-3 text-right text-gray-500">{item.minimum_stock} {item.unit}</td>
                            <td className="px-4 py-3 text-right text-gray-600">${(item.unit_cost || 0).toFixed(2)}</td>
                            <td className="px-4 py-3 text-right text-gray-600">${((item.current_stock || 0) * (item.unit_cost || 0)).toFixed(2)}</td>
                            <td className="px-4 py-3 text-center">
                              {isOut ? <Badge className="bg-red-500">Out</Badge> : isLow ? <Badge className="bg-amber-500">Low</Badge> : <Badge className="bg-green-500">OK</Badge>}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-1">
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setStockDialog({ open: true, item })} title="Adjust Stock"><ArrowUpDown className="w-4 h-4 text-blue-600" /></Button>
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setItemDialog({ open: true, item })} title="Edit"><Edit2 className="w-4 h-4 text-gray-600" /></Button>
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: 'Delete this item?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteItemMutation.mutate(item.id); }} title="Delete"><Trash2 className="w-4 h-4 text-red-500" /></Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>

          {/* ── MOVEMENTS ── */}
          <TabsContent value="movements" className="space-y-4">
            <div className="flex items-center justify-between">
              <Select value={txFilter} onValueChange={setTxFilter}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="in">Stock In</SelectItem>
                  <SelectItem value="out">Stock Out</SelectItem>
                  <SelectItem value="waste">Waste</SelectItem>
                  <SelectItem value="adjustment">Adjustment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {filteredTx.length === 0 ? (
                <p className="p-8 text-center text-gray-400">No stock movements recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                      <tr>
                        <th className="text-left px-4 py-3">Item</th>
                        <th className="text-left px-4 py-3">Type</th>
                        <th className="text-right px-4 py-3">Quantity</th>
                        <th className="text-right px-4 py-3">Balance After</th>
                        <th className="text-left px-4 py-3">Reason</th>
                        <th className="text-left px-4 py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredTx.map(tx => (
                        <tr key={tx.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-gray-800">{tx.item_name}</td>
                          <td className="px-4 py-3">
                            <Badge className={tx.transaction_type === 'in' ? 'bg-green-100 text-green-700' : tx.transaction_type === 'out' ? 'bg-blue-100 text-blue-700' : tx.transaction_type === 'waste' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'}>
                              {tx.transaction_type}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">{tx.quantity > 0 ? '+' : ''}{tx.quantity} {tx.unit}</td>
                          <td className="px-4 py-3 text-right text-gray-600">{tx.balance_after} {tx.unit}</td>
                          <td className="px-4 py-3 text-gray-600">{tx.reason || '—'}</td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{new Date(tx.created_date).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>

          {/* ── SUPPLIERS ── */}
          <TabsContent value="suppliers" className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={() => setSupplierDialog({ open: true, supplier: null })}><Plus className="w-4 h-4 mr-1" /> Add Supplier</Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {suppliers.length === 0 ? (
                <p className="col-span-full p-8 text-center text-gray-400">No suppliers added yet.</p>
              ) : suppliers.map(s => (
                <div key={s.id} className="bg-white rounded-xl border border-gray-100 p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-800">{s.supplier_name}</h3>
                      {s.contact_person && <p className="text-xs text-gray-500">{s.contact_person}</p>}
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setSupplierDialog({ open: true, supplier: s })}><Edit2 className="w-3.5 h-3.5 text-gray-500" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: 'Delete supplier?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteSupplierMutation.mutate(s.id); }}><Trash2 className="w-3.5 h-3.5 text-red-500" /></Button>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-gray-600">
                    {s.phone && <p className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> {s.phone}</p>}
                    {s.email && <p className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> {s.email}</p>}
                    <p className="flex items-center gap-1.5"><Star className="w-3 h-3 text-amber-400" /> {s.rating || 5} / 5</p>
                    <p className="text-gray-400 capitalize">Terms: {(s.payment_terms || 'cod').replace(/_/g, ' ')}</p>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* ── PURCHASE ORDERS ── */}
          <TabsContent value="orders" className="space-y-4">
            <div className="flex justify-end">
              <Button onClick={() => setPoDialog(true)}><Plus className="w-4 h-4 mr-1" /> Create PO</Button>
            </div>
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              {purchaseOrders.length === 0 ? (
                <p className="p-8 text-center text-gray-400">No purchase orders yet. Create one to start ordering from suppliers.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                      <tr>
                        <th className="text-left px-4 py-3">PO Number</th>
                        <th className="text-left px-4 py-3">Supplier</th>
                        <th className="text-right px-4 py-3">Items</th>
                        <th className="text-right px-4 py-3">Total</th>
                        <th className="text-center px-4 py-3">Status</th>
                        <th className="text-left px-4 py-3">Date</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {purchaseOrders.map(po => (
                        <tr key={po.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-gray-800">{po.po_number}</td>
                          <td className="px-4 py-3 text-gray-600">{po.supplier_name}</td>
                          <td className="px-4 py-3 text-right text-gray-600">{po.items?.length || 0}</td>
                          <td className="px-4 py-3 text-right font-semibold">${(po.total_amount || 0).toFixed(2)}</td>
                          <td className="px-4 py-3 text-center"><Badge className={PO_STATUS_COLORS[po.status]}>{po.status?.replace(/_/g, ' ')}</Badge></td>
                          <td className="px-4 py-3 text-gray-400 text-xs">{po.order_date ? new Date(po.order_date).toLocaleDateString() : '—'}</td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1">
                              {po.status === 'draft' && (
                                <Button size="sm" variant="outline" onClick={() => updatePOStatusMutation.mutate({ po, status: 'sent' })}>Send</Button>
                              )}
                              {(po.status === 'sent' || po.status === 'confirmed') && (
                                <Button size="sm" variant="outline" onClick={async () => { if (await confirmDialog({ title: 'Please confirm', body: 'Mark all items as received? This will update inventory.', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) receivePOMutation.mutate(po); }}>
                                  <CheckCircle className="w-3.5 h-3.5 mr-1" /> Receive
                                </Button>
                              )}
                              {po.status !== 'cancelled' && po.status !== 'received' && (
                                <Button size="sm" variant="ghost" onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: 'Cancel this PO?', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) updatePOStatusMutation.mutate({ po, status: 'cancelled' }); }}>Cancel</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Dialogs */}
      <InventoryItemDialog open={itemDialog.open} onClose={() => setItemDialog({ open: false, item: null })} onSave={saveItemMutation.mutate} item={itemDialog.item} suppliers={suppliers} />
      <StockAdjustDialog open={stockDialog.open} onClose={() => setStockDialog({ open: false, item: null })} onSave={stockAdjustMutation.mutate} item={stockDialog.item} />
      <SupplierDialog open={supplierDialog.open} onClose={() => setSupplierDialog({ open: false, supplier: null })} onSave={saveSupplierMutation.mutate} supplier={supplierDialog.supplier} />
      <PurchaseOrderDialog open={poDialog} onClose={() => setPoDialog(false)} onSave={createPOMutation.mutate} suppliers={suppliers} inventoryItems={items} />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}