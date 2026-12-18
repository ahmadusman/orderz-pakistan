import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue, orderNetContribution } from '@/lib/revenue';
import { orderFulfilment } from '@/lib/fulfilment';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, TrendingUp, DollarSign, ShoppingBag, Users,
  Clock, Star, Package, Crown, Calendar, BarChart3,
  PieChart as PieChartIcon, AlertCircle, Loader2, TrendingDown, ArrowUp, ArrowDown
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer
} from 'recharts';

const COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#06B6D4', '#84CC16'];

export default function Analytics() {
  const [user, setUser] = useState(null);
  const [dateRange, setDateRange] = useState('30'); // days
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['analytics-orders', user?.id, dateRange],
    queryFn: async () => {
      // Paginated — a single 1000-row filter would silently understate revenue
      // for vendors with more orders in the window.
      const allOrders = [];
      let skip = 0;
      while (skip < 5000) {
        const batch = await base44.entities.Order.filter({ vendor_id: user?.id }, '-created_date', 500, skip);
        allOrders.push(...batch);
        if (!batch || batch.length < 500) break;
        skip += 500;
      }
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - parseInt(dateRange));
      return allOrders.filter(o => new Date(o.created_date) >= cutoffDate);
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['analytics-menu', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['analytics-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  });

  // Calculate analytics
  const analytics = useMemo(() => {
    if (!orders.length) return null;

    const currency = user?.vendor_currency || 'PKR';

    // Revenue by day
    const revenueByDay = {};
    const ordersByDay = {};
    orders.forEach(order => {
      const date = new Date(order.created_date).toLocaleDateString();
      revenueByDay[date] = (revenueByDay[date] || 0) + orderNetContribution(order);
      ordersByDay[date] = (ordersByDay[date] || 0) + 1;
    });

    const dailyTrend = Object.keys(revenueByDay).sort().map(date => ({
      date,
      revenue: revenueByDay[date],
      orders: ordersByDay[date],
      avgOrder: revenueByDay[date] / ordersByDay[date]
    }));

    // Sales by item
    const itemSales = {};
    const itemQuantities = {};
    orders.forEach(order => {
      (order?.items ?? []).forEach(item => {
        const key = item?.menu_item_id || item?.name;
        itemSales[key] = (itemSales[key] || 0) + (item?.subtotal || 0);
        itemQuantities[key] = (itemQuantities[key] || 0) + (item?.quantity || 0);
      });
    });

    const topItems = Object.entries(itemSales)
      .map(([itemId, revenue]) => {
        const item = menuItems.find(m => m.id === itemId);
        return {
          name: item?.name || itemId,
          revenue,
          quantity: itemQuantities[itemId],
          avgPrice: revenue / itemQuantities[itemId]
        };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    // Sales by category
    const categorySales = {};
    orders.forEach(order => {
      (order?.items ?? []).forEach(item => {
        const menuItem = menuItems.find(m => m.id === item?.menu_item_id);
        if (menuItem) {
          const category = categories.find(c => c.id === menuItem.category_id);
          const categoryName = category?.name || 'Uncategorized';
          categorySales[categoryName] = (categorySales[categoryName] || 0) + (item?.subtotal || 0);
        }
      });
    });

    const categoryData = Object.entries(categorySales).map(([name, value]) => ({
      name,
      value
    }));

    // Sales by hour
    const hourSales = Array.from({ length: 24 }, (_, i) => ({ hour: i, revenue: 0, orders: 0 }));
    orders.forEach(order => {
      const hour = new Date(order.created_date).getHours();
      hourSales[hour].revenue += orderNetContribution(order);
      hourSales[hour].orders += 1;
    });

    const peakHours = hourSales
      .map(h => ({ ...h, hourLabel: `${h.hour}:00` }))
      .filter(h => h.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Popular combos
    const combos = {};
    orders.forEach(order => {
      const items = order?.items ?? [];
      if (Array.isArray(items) && items.length > 1) {
        const itemNames = items.map(i => i?.name || 'Unknown').sort().join(' + ');
        combos[itemNames] = (combos[itemNames] || 0) + 1;
      }
    });

    const popularCombos = Object.entries(combos)
      .map(([combo, count]) => ({ combo, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Customer insights
    const customerPhones = {};
    orders.forEach(order => {
      if (order.customer_phone && order.customer_phone !== 'N/A') {
        if (!customerPhones[order.customer_phone]) {
          customerPhones[order.customer_phone] = {
            name: order.customer_name,
            orders: 0,
            totalSpent: 0
          };
        }
        customerPhones[order.customer_phone].orders += 1;
        customerPhones[order.customer_phone].totalSpent += orderNetContribution(order);
      }
    });

    const repeatCustomers = Object.values(customerPhones).filter(c => c.orders > 1).length;
    const topCustomers = Object.entries(customerPhones)
      .map(([phone, data]) => ({ phone, ...data }))
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 10);

    // Revenue forecasting (simple linear regression)
    const forecast = [];
    if (dailyTrend.length >= 7) {
      const last7Days = dailyTrend.slice(-7);
      const avgRevenue = last7Days.reduce((sum, d) => sum + d.revenue, 0) / 7;
      const trend = (dailyTrend[dailyTrend.length - 1].revenue - dailyTrend[0].revenue) / dailyTrend.length;

      for (let i = 1; i <= 7; i++) {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + i);
        forecast.push({
          date: futureDate.toLocaleDateString(),
          predicted: Math.max(0, avgRevenue + (trend * i)),
          type: 'forecast'
        });
      }
    }

    // Order type breakdown — from the canonical order_type, so counter and
    // kiosk sales count as pickup instead of falling out of every bucket.
    const orderTypes = {
      delivery: orders.filter(o => orderFulfilment(o) === 'delivery').length,
      pickup: orders.filter(o => orderFulfilment(o) === 'pickup').length,
      dine_in: orders.filter(o => orderFulfilment(o) === 'dine_in').length
    };

    // Payment method breakdown
    const paymentMethods = {};
    orders.forEach(order => {
      const method = order.payment_method || 'cash';
      paymentMethods[method] = (paymentMethods[method] || 0) + 1;
    });

    // Summary stats — canonical net revenue (excludes cancelled, deducts refunds).
    // Tips are NOT revenue; the un-refunded tip is surfaced as its own line.
    const rev = computeRevenue(orders);
    const totalRevenue = rev.net;
    const totalOrders = orders.length;
    const avgOrderValue = totalRevenue / totalOrders || 0;
    const completedOrders = orders.filter(o => o.status === 'delivered' || o.status === 'ready').length;
    const cancelledOrders = orders.filter(o => o.status === 'cancelled').length;

    return {
      currency,
      dailyTrend,
      topItems,
      categoryData,
      hourSales,
      peakHours,
      popularCombos,
      customerInsights: {
        total: Object.keys(customerPhones).length,
        repeat: repeatCustomers,
        topCustomers
      },
      forecast,
      orderTypes,
      paymentMethods,
      summary: {
        totalRevenue,
        tipsCollected: rev.tipsCollected,
        totalOrders,
        avgOrderValue,
        completedOrders,
        cancelledOrders,
        completionRate: totalOrders > 0 ? (completedOrders / totalOrders * 100) : 0
      }
    };
  }, [orders, menuItems, categories, user]);

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if ((user?.subscription_package || 'starter') === 'starter') {
    return (
      <div className="p-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl('VendorDashboard'))}
          className="flex items-center gap-2 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
        <Card className="max-w-2xl mx-auto mt-20">
          <CardHeader>
            <CardTitle className="text-2xl">Advanced Analytics - Standard Feature</CardTitle>
            <CardDescription>
              Upgrade to the Standard or All-in-One package to access detailed analytics and insights
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-gray-600">With the Standard package and above, you get:</p>
              <ul className="list-disc list-inside space-y-2 text-gray-700">
                <li>📊 Detailed sales reports by item, category, and time</li>
                <li>👥 Customer behavior insights and repeat customer tracking</li>
                <li>🔥 Popular item combinations analysis</li>
                <li>📈 Revenue forecasting based on historical data</li>
                <li>⏰ Peak hours and time-of-day analysis</li>
                <li>💳 Payment method and order type breakdowns</li>
                <li>🎯 Performance metrics and KPIs</li>
              </ul>
              <Button className="bg-gradient-to-r from-blue-600 to-purple-600 mt-4" onClick={() => navigate(createPageUrl('VendorPayment'))}>
                <Crown className="w-4 h-4 mr-2" />
                Upgrade to Standard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="p-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl('VendorDashboard'))}
          className="flex items-center gap-2 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
        <Card className="max-w-2xl mx-auto mt-20">
          <CardHeader>
            <AlertCircle className="w-16 h-16 text-orange-500 mx-auto mb-4" />
            <CardTitle className="text-center">No Data Available</CardTitle>
            <CardDescription className="text-center">
              You need orders to view analytics. Start receiving orders to see insights!
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const { currency, summary } = analytics;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <BarChart3 className="w-8 h-8 text-blue-600" />
              Advanced Analytics
              <Badge className="bg-blue-500">PRIME</Badge>
            </h1>
            <p className="text-gray-600">Data-driven insights for your business</p>
          </div>
        </div>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-48">
            <Calendar className="w-4 h-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 Days</SelectItem>
            <SelectItem value="30">Last 30 Days</SelectItem>
            <SelectItem value="90">Last 90 Days</SelectItem>
            <SelectItem value="180">Last 6 Months</SelectItem>
            <SelectItem value="365">Last Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-5 gap-4">
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency} {summary.totalRevenue.toFixed(0)}</div>
            <p className="text-xs text-blue-600">Last {dateRange} days · tips excluded</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tips Collected</CardTitle>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency} {summary.tipsCollected.toFixed(2)}</div>
            <p className="text-xs text-emerald-600">Staff payout — not revenue</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalOrders}</div>
            <p className="text-xs text-green-600">{summary.completionRate.toFixed(1)}% completion rate</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Avg Order Value</CardTitle>
            <TrendingUp className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency} {summary.avgOrderValue.toFixed(0)}</div>
            <p className="text-xs text-purple-600">Per transaction</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Customers</CardTitle>
            <Users className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.customerInsights.total}</div>
            <p className="text-xs text-orange-600">{analytics.customerInsights.repeat} repeat customers</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="revenue" className="space-y-6">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="time">Time Analysis</TabsTrigger>
          <TabsTrigger value="forecast">Forecast</TabsTrigger>
        </TabsList>

        {/* Revenue Tab */}
        <TabsContent value="revenue" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Revenue Trend</CardTitle>
              <CardDescription>Daily revenue over the last {dateRange} days</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={analytics.dailyTrend}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Area type="monotone" dataKey="revenue" stroke="#3B82F6" fillOpacity={1} fill="url(#colorRevenue)" />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Order Type Breakdown</CardTitle>
                <CardDescription>Distribution by delivery method</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Delivery', value: analytics.orderTypes.delivery },
                        { name: 'Pickup', value: analytics.orderTypes.pickup },
                        { name: 'Dine-in', value: analytics.orderTypes.dine_in }
                      ].filter(d => d.value > 0)}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {COLORS.map((color, index) => (
                        <Cell key={`cell-${index}`} fill={color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment Methods</CardTitle>
                <CardDescription>How customers prefer to pay</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(analytics.paymentMethods).map(([method, count]) => (
                    <div key={method} className="flex items-center justify-between">
                      <span className="font-medium capitalize">{method.replace('_', ' ')}</span>
                      <div className="flex items-center gap-3">
                        <div className="w-32 bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-blue-600 h-2 rounded-full"
                            style={{ width: `${(count / summary.totalOrders) * 100}%` }}
                          />
                        </div>
                        <span className="text-sm font-bold w-12 text-right">{count}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Products Tab */}
        <TabsContent value="products" className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Top Selling Items</CardTitle>
                <CardDescription>Best performers by revenue</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={analytics.topItems} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" fontSize={12} />
                    <YAxis dataKey="name" type="category" width={100} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sales by Category</CardTitle>
                <CardDescription>Revenue distribution across menu categories</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={analytics.categoryData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {analytics.categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Popular Combos</CardTitle>
              <CardDescription>Items frequently ordered together</CardDescription>
            </CardHeader>
            <CardContent>
              {analytics.popularCombos.length === 0 ? (
                <p className="text-gray-500 text-center py-8">No combo data available yet</p>
              ) : (
                <div className="space-y-3">
                  {analytics.popularCombos.map((combo, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Badge className="bg-purple-500">{idx + 1}</Badge>
                        <span className="text-sm font-medium">{combo.combo}</span>
                      </div>
                      <Badge variant="outline">{combo.count} times</Badge>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900">
                  <strong>💡 Pro Tip:</strong> Create combo meal deals for frequently ordered combinations to increase average order value!
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Customers Tab */}
        <TabsContent value="customers" className="space-y-6">
          <div className="grid md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-blue-600">{analytics.customerInsights.total}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Repeat Customers</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-green-600">{analytics.customerInsights.repeat}</div>
                <p className="text-xs text-gray-500">
                  {((analytics.customerInsights.repeat / analytics.customerInsights.total) * 100).toFixed(1)}% retention
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">New Customers</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-purple-600">
                  {analytics.customerInsights.total - analytics.customerInsights.repeat}
                </div>
                <p className="text-xs text-gray-500">First-time orders</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Top Customers</CardTitle>
              <CardDescription>Your most valuable customers by total spend</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {analytics.customerInsights.topCustomers.map((customer, idx) => (
                  <div key={idx} className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-200">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full flex items-center justify-center text-white font-bold">
                        {idx + 1}
                      </div>
                      <div>
                        <p className="font-semibold">{customer.name || 'Customer'}</p>
                        <p className="text-xs text-gray-600">{customer.phone}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-blue-600">{currency} {customer.totalSpent.toFixed(0)}</p>
                      <p className="text-xs text-gray-600">{customer.orders} orders</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Time Analysis Tab */}
        <TabsContent value="time" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Sales by Hour</CardTitle>
              <CardDescription>Revenue distribution throughout the day</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={analytics.hourSales.map(h => ({ ...h, hourLabel: `${h.hour}:00` }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="hourLabel" fontSize={11} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="revenue" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Peak Hours</CardTitle>
              <CardDescription>Your busiest times for orders</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {analytics.peakHours.map((hour, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-gradient-to-r from-orange-50 to-red-50 rounded-lg border border-orange-200">
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-orange-600" />
                      <div>
                        <p className="font-semibold">{hour.hourLabel}</p>
                        <p className="text-xs text-gray-600">{hour.orders} orders</p>
                      </div>
                    </div>
                    <p className="text-lg font-bold text-orange-600">{currency} {hour.revenue.toFixed(0)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 bg-orange-50 border border-orange-200 rounded-lg p-4">
                <p className="text-sm text-orange-900">
                  <strong>💡 Staffing Tip:</strong> Schedule more staff during peak hours ({analytics.peakHours[0]?.hourLabel} - {analytics.peakHours[2]?.hourLabel}) to handle high demand efficiently!
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Orders by Day of Week</CardTitle>
              <CardDescription>Weekly pattern analysis</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={(() => {
                  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                  const dayData = dayNames.map((name, idx) => ({ day: name, revenue: 0, orders: 0 }));
                  orders.forEach(order => {
                    const dayIndex = new Date(order.created_date).getDay();
                    dayData[dayIndex].revenue += orderNetContribution(order);
                    dayData[dayIndex].orders += 1;
                  });
                  return dayData;
                })()}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" fontSize={11} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="revenue" fill="#10B981" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Forecast Tab */}
        <TabsContent value="forecast" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>7-Day Revenue Forecast</CardTitle>
              <CardDescription>Predicted revenue based on historical trends</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={[
                  ...analytics.dailyTrend.slice(-14).map(d => ({ ...d, type: 'actual' })),
                  ...analytics.forecast
                ]}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="revenue" 
                    stroke="#3B82F6" 
                    strokeWidth={2} 
                    name="Actual Revenue"
                    connectNulls
                  />
                  <Line 
                    type="monotone" 
                    dataKey="predicted" 
                    stroke="#F59E0B" 
                    strokeWidth={2} 
                    strokeDasharray="5 5"
                    name="Predicted Revenue"
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Next 7 Days Prediction</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {analytics.forecast.map((day, idx) => (
                    <div key={idx} className="flex justify-between items-center p-2 border-b">
                      <span className="text-sm">{day.date}</span>
                      <span className="font-bold text-orange-600">{currency} {day.predicted.toFixed(0)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between items-center p-3 bg-orange-50 rounded-lg mt-3">
                    <span className="font-semibold">Total Forecast:</span>
                    <span className="text-xl font-bold text-orange-600">
                      {currency} {analytics.forecast.reduce((sum, d) => sum + d.predicted, 0).toFixed(0)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Growth Indicators</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {(() => {
                  const last7 = analytics.dailyTrend.slice(-7);
                  const prev7 = analytics.dailyTrend.slice(-14, -7);
                  const last7Revenue = last7.reduce((sum, d) => sum + d.revenue, 0);
                  const prev7Revenue = prev7.reduce((sum, d) => sum + d.revenue, 0);
                  const growthRate = prev7Revenue > 0 ? ((last7Revenue - prev7Revenue) / prev7Revenue) * 100 : 0;

                  return (
                    <>
                      <div className="p-4 bg-gradient-to-r from-green-50 to-teal-50 rounded-lg border border-green-200">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-gray-600">Week-over-Week Growth</p>
                            <p className="text-2xl font-bold text-green-600 flex items-center gap-2">
                              {growthRate > 0 ? <ArrowUp className="w-6 h-6" /> : <ArrowDown className="w-6 h-6 text-red-600" />}
                              {Math.abs(growthRate).toFixed(1)}%
                            </p>
                          </div>
                          {growthRate > 0 ? <TrendingUp className="w-8 h-8 text-green-600" /> : <TrendingDown className="w-8 h-8 text-red-600" />}
                        </div>
                      </div>

                      <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                        <p className="text-sm text-gray-600">Last 7 Days Revenue</p>
                        <p className="text-2xl font-bold text-blue-600">{currency} {last7Revenue.toFixed(0)}</p>
                      </div>

                      <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                        <p className="text-sm text-gray-600">Previous 7 Days Revenue</p>
                        <p className="text-2xl font-bold text-purple-600">{currency} {prev7Revenue.toFixed(0)}</p>
                      </div>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          </div>

          <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-2 border-yellow-300">
            <CardHeader>
              <CardTitle className="text-yellow-900">📈 Forecasting Insights</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-yellow-800 mb-3">
                Our AI-powered forecasting analyzes your sales patterns to predict future revenue. Use these insights to:
              </p>
              <ul className="space-y-2 text-sm text-yellow-900">
                <li className="flex items-start gap-2">
                  <span className="font-bold">•</span>
                  <span><strong>Plan inventory:</strong> Stock up before predicted busy periods</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold">•</span>
                  <span><strong>Schedule staff:</strong> Ensure adequate staffing for high-demand days</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold">•</span>
                  <span><strong>Run promotions:</strong> Boost sales on slower predicted days</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold">•</span>
                  <span><strong>Cash flow planning:</strong> Anticipate revenue for better financial planning</span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}