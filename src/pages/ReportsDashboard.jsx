import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue, orderNetContribution } from '@/lib/revenue';
import { reportWindow } from '@/lib/reportWindow';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  ArrowLeft, BarChart3, DollarSign, Package, Users, TrendingUp, TrendingDown,
  AlertTriangle, ShoppingBag, Calendar, Filter, Download, UserCog, Star, HandCoins
} from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

export default function ReportsDashboard() {
  const [user, setUser] = useState(null);
  const [dateRange, setDateRange] = useState('30');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);



  const { data: orders = [] } = useQuery({
    queryKey: ['reports-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id }, '-created_date', 500),
    enabled: !!user?.id
  });

  const { data: inventory = [] } = useQuery({
    queryKey: ['reports-inventory', user?.id],
    queryFn: () => base44.entities.InventoryItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  // Pooled across the vendor's Restaurant Group (syncGroupCustomers resolves the
  // scope server-side); a standalone vendor sees exactly its own customers.
  const { data: customers = [] } = useQuery({
    queryKey: ['reports-customers', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('syncGroupCustomers', {});
      return res?.data?.customers || [];
    },
    enabled: !!user?.id
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['reports-staff', user?.id],
    queryFn: () => base44.entities.Staff.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['reports-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['reports-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';
  // Business-day range — the same rollover-aware windows Day End and the
  // dashboard use, so a 01:30 order lands on the same day everywhere.
  const { start: filterStart, end: filterEnd } = reportWindow({
    now: new Date(),
    tz: user.vendor_timezone || 'UTC',
    rolloverTime: user.day_end_settings?.day_rollover_time || '04:00',
    days: dateRange,
    customStart: startDate || undefined,
    customEnd: endDate || undefined,
  });

  // Filter orders by date range
  const filteredOrders = orders.filter(order => {
    const orderDate = new Date(order.created_date);
    return orderDate >= filterStart && orderDate <= filterEnd;
  });

  // ============ SALES OVERVIEW ============
  // Canonical net revenue (tips EXCLUDED) + the tip total as its own line.
  const rev = computeRevenue(filteredOrders);
  const totalRevenue = rev.net;
  const tipsCollected = rev.tipsCollected;
  const totalOrders = filteredOrders.length;
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const deliveredOrders = filteredOrders.filter(o => o.status === 'delivered').length;
  const cancelledOrders = filteredOrders.filter(o => o.status === 'cancelled').length;

  // Sales by day
  const salesByDay = {};
  filteredOrders.forEach(order => {
    const day = new Date(order.created_date).toLocaleDateString('en-US', { weekday: 'short' });
    if (!salesByDay[day]) salesByDay[day] = { day, revenue: 0, orders: 0 };
    salesByDay[day].revenue += orderNetContribution(order);
    salesByDay[day].orders += 1;
  });
  const salesByDayData = Object.values(salesByDay);

  // Sales by category
  const salesByCategory = {};
  filteredOrders.forEach(order => {
    (order?.items ?? []).forEach(item => {
      const menuItem = menuItems.find(m => m.id === item?.menu_item_id);
      const category = categories.find(c => c.id === menuItem?.category_id);
      const catName = category?.name || 'Uncategorized';
      if (!salesByCategory[catName]) salesByCategory[catName] = 0;
      salesByCategory[catName] += item?.subtotal || 0;
    });
  });
  const salesByCategoryData = Object.entries(salesByCategory).map(([name, value]) => ({ name, value }));

  // ============ INVENTORY VALUATION ============
  const filteredInventory = categoryFilter === 'all' 
    ? inventory 
    : inventory.filter(item => item.category === categoryFilter);

  const totalInventoryValue = filteredInventory.reduce((sum, item) => 
    sum + (item.current_stock * (item.unit_cost || 0)), 0);
  const totalItems = filteredInventory.length;
  const lowStockItems = filteredInventory.filter(item => 
    item.minimum_stock > 0 && item.current_stock <= item.minimum_stock);
  const outOfStockItems = filteredInventory.filter(item => item.current_stock === 0);

  const inventoryByCategory = {};
  filteredInventory.forEach(item => {
    if (!inventoryByCategory[item.category]) {
      inventoryByCategory[item.category] = { category: item.category, value: 0, items: 0 };
    }
    inventoryByCategory[item.category].value += item.current_stock * (item.unit_cost || 0);
    inventoryByCategory[item.category].items += 1;
  });
  const inventoryByCategoryData = Object.values(inventoryByCategory);

  // ============ CUSTOMER LIFETIME VALUE ============
  const customerLTV = customers.map(customer => ({
    name: customer.customer_name || customer.customer_phone,
    phone: customer.customer_phone,
    totalSpent: customer.total_spent || 0,
    totalOrders: customer.total_orders || 0,
    avgOrder: customer.total_orders > 0 ? (customer.total_spent / customer.total_orders) : 0,
    lastOrder: customer.last_order_date
  })).sort((a, b) => b.totalSpent - a.totalSpent);

  const topCustomers = customerLTV.slice(0, 10);
  const avgCustomerLTV = customers.length > 0 
    ? customers.reduce((sum, c) => sum + (c.total_spent || 0), 0) / customers.length 
    : 0;

  // Customer segments
  const vipCustomers = customers.filter(c => (c.total_spent || 0) > avgCustomerLTV * 2).length;
  const regularCustomers = customers.filter(c => {
    const spent = c.total_spent || 0;
    return spent >= avgCustomerLTV && spent <= avgCustomerLTV * 2;
  }).length;
  const occasionalCustomers = customers.length - vipCustomers - regularCustomers;

  const customerSegmentsData = [
    { name: 'VIP', value: vipCustomers, color: '#8B5CF6' },
    { name: 'Regular', value: regularCustomers, color: '#3B82F6' },
    { name: 'Occasional', value: occasionalCustomers, color: '#6B7280' }
  ];

  // ============ STAFF PERFORMANCE ============
  const staffPerformance = staff.map(member => {
    const staffOrders = filteredOrders.filter(o => o.staff_id === member.id);
    const totalSales = staffOrders.reduce((sum, o) => sum + orderNetContribution(o), 0);
    return {
      name: member.name,
      role: member.role,
      orders: staffOrders.length,
      sales: totalSales,
      avgOrder: staffOrders.length > 0 ? totalSales / staffOrders.length : 0
    };
  }).sort((a, b) => b.sales - a.sales);

  const COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6'];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <BarChart3 className="w-8 h-8 text-blue-600" />
              Reports Dashboard
            </h1>
            <p className="text-gray-600">Comprehensive business analytics</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-36">
              <Calendar className="w-4 h-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
              <SelectItem value="365">Last year</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-36"
            />
            <span className="text-gray-500">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-36"
            />
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="ingredients">Ingredients</SelectItem>
              <SelectItem value="beverages">Beverages</SelectItem>
              <SelectItem value="packaging">Packaging</SelectItem>
              <SelectItem value="supplies">Supplies</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-blue-600 mb-1">
              <DollarSign className="w-4 h-4" />
              <span className="text-xs font-medium">Revenue</span>
            </div>
            <p className="text-2xl font-bold text-blue-900">{currency} {totalRevenue.toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-emerald-600 mb-1">
              <HandCoins className="w-4 h-4" />
              <span className="text-xs font-medium">Tips Collected</span>
            </div>
            <p className="text-2xl font-bold text-emerald-900">{currency} {tipsCollected.toFixed(2)}</p>
            <p className="text-[10px] text-emerald-700">Staff payout — excluded from revenue</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-green-600 mb-1">
              <ShoppingBag className="w-4 h-4" />
              <span className="text-xs font-medium">Orders</span>
            </div>
            <p className="text-2xl font-bold text-green-900">{totalOrders}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-purple-600 mb-1">
              <TrendingUp className="w-4 h-4" />
              <span className="text-xs font-medium">Avg Order</span>
            </div>
            <p className="text-2xl font-bold text-purple-900">{currency} {avgOrderValue.toFixed(0)}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-orange-600 mb-1">
              <Package className="w-4 h-4" />
              <span className="text-xs font-medium">Inventory Value</span>
            </div>
            <p className="text-2xl font-bold text-orange-900">{currency} {totalInventoryValue.toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-cyan-50 to-cyan-100 border-cyan-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-cyan-600 mb-1">
              <Users className="w-4 h-4" />
              <span className="text-xs font-medium">Customers</span>
            </div>
            <p className="text-2xl font-bold text-cyan-900">{customers.length}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-red-600 mb-1">
              <AlertTriangle className="w-4 h-4" />
              <span className="text-xs font-medium">Low Stock</span>
            </div>
            <p className="text-2xl font-bold text-red-900">{lowStockItems.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="sales" className="space-y-4">
        <TabsList>
          <TabsTrigger value="sales">Sales Overview</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="customers">Customer LTV</TabsTrigger>
          <TabsTrigger value="staff">Staff Performance</TabsTrigger>
        </TabsList>

        {/* Sales Overview Tab */}
        <TabsContent value="sales" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Sales by Day</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={salesByDayData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="day" />
                    <YAxis />
                    <Tooltip formatter={(value) => `${currency} ${value.toLocaleString()}`} />
                    <Bar dataKey="revenue" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sales by Category</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={salesByCategoryData}
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {salesByCategoryData.map((entry, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => `${currency} ${value.toLocaleString()}`} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Order Status Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4">
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <p className="text-3xl font-bold text-green-600">{deliveredOrders}</p>
                  <p className="text-sm text-green-700">Delivered</p>
                </div>
                <div className="text-center p-4 bg-yellow-50 rounded-lg">
                  <p className="text-3xl font-bold text-yellow-600">
                    {filteredOrders.filter(o => o.status === 'pending').length}
                  </p>
                  <p className="text-sm text-yellow-700">Pending</p>
                </div>
                <div className="text-center p-4 bg-purple-50 rounded-lg">
                  <p className="text-3xl font-bold text-purple-600">
                    {filteredOrders.filter(o => o.status === 'preparing').length}
                  </p>
                  <p className="text-sm text-purple-700">Preparing</p>
                </div>
                <div className="text-center p-4 bg-red-50 rounded-lg">
                  <p className="text-3xl font-bold text-red-600">{cancelledOrders}</p>
                  <p className="text-sm text-red-700">Cancelled</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Inventory Tab */}
        <TabsContent value="inventory" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Inventory Value by Category</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={inventoryByCategoryData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="category" />
                    <YAxis />
                    <Tooltip formatter={(value) => `${currency} ${value.toLocaleString()}`} />
                    <Bar dataKey="value" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                  Low Stock Items
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {lowStockItems.length === 0 ? (
                    <p className="text-center py-8 text-gray-500">All items adequately stocked</p>
                  ) : (
                    lowStockItems.map(item => (
                      <div key={item.id} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                        <div>
                          <p className="font-semibold">{item.item_name}</p>
                          <p className="text-xs text-gray-600">{item.category}</p>
                        </div>
                        <div className="text-right">
                          <Badge className="bg-red-500">{item.current_stock} {item.unit}</Badge>
                          <p className="text-xs text-gray-500 mt-1">Min: {item.minimum_stock}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Inventory Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4">
                <div className="text-center p-4 bg-blue-50 rounded-lg">
                  <p className="text-3xl font-bold text-blue-600">{totalItems}</p>
                  <p className="text-sm text-blue-700">Total Items</p>
                </div>
                <div className="text-center p-4 bg-green-50 rounded-lg">
                  <p className="text-3xl font-bold text-green-600">
                    {filteredInventory.filter(i => i.current_stock > i.minimum_stock).length}
                  </p>
                  <p className="text-sm text-green-700">Well Stocked</p>
                </div>
                <div className="text-center p-4 bg-yellow-50 rounded-lg">
                  <p className="text-3xl font-bold text-yellow-600">{lowStockItems.length}</p>
                  <p className="text-sm text-yellow-700">Low Stock</p>
                </div>
                <div className="text-center p-4 bg-red-50 rounded-lg">
                  <p className="text-3xl font-bold text-red-600">{outOfStockItems.length}</p>
                  <p className="text-sm text-red-700">Out of Stock</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Customer LTV Tab */}
        <TabsContent value="customers" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Customer Segments</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={customerSegmentsData}
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      dataKey="value"
                      label={({ name, value }) => `${name}: ${value}`}
                    >
                      {customerSegmentsData.map((entry, index) => (
                        <Cell key={index} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>LTV Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="p-4 bg-purple-50 rounded-lg">
                    <p className="text-sm text-purple-600 font-medium">Average Customer LTV</p>
                    <p className="text-3xl font-bold text-purple-900">{currency} {avgCustomerLTV.toFixed(0)}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 bg-purple-100 rounded-lg text-center">
                      <Star className="w-5 h-5 text-purple-600 mx-auto mb-1" />
                      <p className="text-xl font-bold text-purple-900">{vipCustomers}</p>
                      <p className="text-xs text-purple-700">VIP</p>
                    </div>
                    <div className="p-3 bg-blue-100 rounded-lg text-center">
                      <Users className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                      <p className="text-xl font-bold text-blue-900">{regularCustomers}</p>
                      <p className="text-xs text-blue-700">Regular</p>
                    </div>
                    <div className="p-3 bg-gray-100 rounded-lg text-center">
                      <Users className="w-5 h-5 text-gray-600 mx-auto mb-1" />
                      <p className="text-xl font-bold text-gray-900">{occasionalCustomers}</p>
                      <p className="text-xs text-gray-700">Occasional</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Top 10 Customers by Lifetime Value</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 px-3">Rank</th>
                      <th className="text-left py-2 px-3">Customer</th>
                      <th className="text-right py-2 px-3">Total Spent</th>
                      <th className="text-right py-2 px-3">Orders</th>
                      <th className="text-right py-2 px-3">Avg Order</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topCustomers.map((customer, index) => (
                      <tr key={index} className="border-b hover:bg-gray-50">
                        <td className="py-2 px-3">
                          <Badge className={index < 3 ? 'bg-yellow-500' : 'bg-gray-400'}>#{index + 1}</Badge>
                        </td>
                        <td className="py-2 px-3 font-medium">{customer.name}</td>
                        <td className="py-2 px-3 text-right font-semibold text-green-600">
                          {currency} {customer.totalSpent.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right">{customer.totalOrders}</td>
                        <td className="py-2 px-3 text-right">{currency} {customer.avgOrder.toFixed(0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Staff Performance Tab */}
        <TabsContent value="staff" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Sales by Staff Member</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={staffPerformance.slice(0, 10)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip formatter={(value) => `${currency} ${value.toLocaleString()}`} />
                    <Bar dataKey="sales" fill="#10B981" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Orders by Staff Member</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={staffPerformance.slice(0, 10)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip />
                    <Bar dataKey="orders" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Staff Performance Details</CardTitle>
            </CardHeader>
            <CardContent>
              {staffPerformance.length === 0 ? (
                <p className="text-center py-8 text-gray-500">No staff data available</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2 px-3">Staff Member</th>
                        <th className="text-left py-2 px-3">Role</th>
                        <th className="text-right py-2 px-3">Orders</th>
                        <th className="text-right py-2 px-3">Total Sales</th>
                        <th className="text-right py-2 px-3">Avg Order Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffPerformance.map((member, index) => (
                        <tr key={index} className="border-b hover:bg-gray-50">
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2">
                              <UserCog className="w-4 h-4 text-gray-400" />
                              <span className="font-medium">{member.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <Badge variant="outline">{member.role}</Badge>
                          </td>
                          <td className="py-2 px-3 text-right">{member.orders}</td>
                          <td className="py-2 px-3 text-right font-semibold text-green-600">
                            {currency} {member.sales.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right">{currency} {member.avgOrder.toFixed(0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}