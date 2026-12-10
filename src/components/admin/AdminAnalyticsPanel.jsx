import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue, orderNetContribution } from '@/lib/revenue';
import { useQuery } from '@tanstack/react-query';
import { normalizePackage } from '@/lib/packageTier';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  TrendingUp, DollarSign, ShoppingBag, Store, Loader2,
  Calendar, BarChart3, Award, Target, Activity
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

const COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#06B6D4', '#84CC16'];

export default function AdminAnalyticsPanel() {
  const [dateRange, setDateRange] = useState('30');

  const { data: allOrders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['admin-analytics-orders', dateRange],
    queryFn: async () => {
      const orders = await base44.entities.Order.filter({}, '-created_date', 10000);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - parseInt(dateRange));
      return orders.filter(o => new Date(o.created_date) >= cutoffDate);
    },
    staleTime: 2 * 60 * 1000
  });

  const { data: allVendors = [], isLoading: vendorsLoading } = useQuery({
    queryKey: ['admin-analytics-vendors'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({}, '', 500);
      return users.filter(u => u.vendor_store_name || u.subscription_package);
    },
    staleTime: 5 * 60 * 1000
  });

  const analytics = useMemo(() => {
    if (!allOrders.length || !allVendors.length) return null;

    const totalRevenue = computeRevenue(allOrders).net;
    const totalOrders = allOrders.length;
    const avgOrderValue = totalRevenue / totalOrders || 0;

    const vendorStats = {};
    allOrders.forEach(order => {
      if (!vendorStats[order.vendor_id]) {
        const vendor = allVendors.find(v => v.id === order.vendor_id);
        vendorStats[order.vendor_id] = {
          vendor_id: order.vendor_id,
          vendor_name: vendor?.vendor_store_name || vendor?.full_name || 'Unknown',
          package: vendor?.subscription_package || 'standard',
          orders: 0, revenue: 0, customers: new Set()
        };
      }
      vendorStats[order.vendor_id].orders += 1;
      vendorStats[order.vendor_id].revenue += orderNetContribution(order);
      if (order.customer_phone) vendorStats[order.vendor_id].customers.add(order.customer_phone);
    });

    const vendorPerformance = Object.values(vendorStats)
      .map(v => ({ ...v, customerCount: v.customers.size, avgOrderValue: v.revenue / v.orders }))
      .sort((a, b) => b.revenue - a.revenue);

    const packageStats = { starter: { count: 0, revenue: 0, orders: 0 }, standard: { count: 0, revenue: 0, orders: 0 }, all_in_one: { count: 0, revenue: 0, orders: 0 } };
    allVendors.forEach(vendor => { const pkg = normalizePackage(vendor.subscription_package); if (packageStats[pkg]) packageStats[pkg].count += 1; });
    Object.values(vendorStats).forEach(v => { const pkg = normalizePackage(v.package); if (packageStats[pkg]) { packageStats[pkg].revenue += v.revenue; packageStats[pkg].orders += v.orders; } });

    const packageData = Object.entries(packageStats).map(([name, data]) => ({
      name: name.replace('_', ' ').toUpperCase(), vendors: data.count, revenue: data.revenue, orders: data.orders,
      avgRevenuePerVendor: data.count > 0 ? data.revenue / data.count : 0
    }));

    const revenueByDay = {};
    allOrders.forEach(order => { const date = new Date(order.created_date).toLocaleDateString(); revenueByDay[date] = (revenueByDay[date] || 0) + orderNetContribution(order); });
    const dailyTrend = Object.keys(revenueByDay).sort().map(date => ({ date, revenue: revenueByDay[date] }));

    const benchmarks = {
      avgVendorRevenue: totalRevenue / allVendors.length || 0,
      avgVendorOrders: totalOrders / allVendors.length || 0,
      topVendorRevenue: vendorPerformance[0]?.revenue || 0,
      medianOrderValue: (() => { const values = allOrders.map(o => orderNetContribution(o)).sort((a, b) => a - b); return values[Math.floor(values.length / 2)] || 0; })()
    };

    return { totalRevenue, totalOrders, avgOrderValue, vendorPerformance, packageData, dailyTrend, benchmarks, totalVendors: allVendors.length, activeVendors: Object.keys(vendorStats).length };
  }, [allOrders, allVendors]);

  if (ordersLoading || vendorsLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-10 h-10 animate-spin text-blue-600" /></div>;
  }

  if (!analytics) {
    return <div className="text-center py-20 text-gray-500">Not enough data to generate analytics.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2 text-white">
          <BarChart3 className="w-6 h-6 text-red-400" /> Platform Analytics
        </h2>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-48">
            <Calendar className="w-4 h-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 Days</SelectItem>
            <SelectItem value="30">Last 30 Days</SelectItem>
            <SelectItem value="90">Last 90 Days</SelectItem>
            <SelectItem value="365">Last Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid md:grid-cols-4 gap-4">
        {[
          { label: 'Total Revenue', value: `CA$ ${analytics.totalRevenue.toFixed(0)}`, icon: DollarSign, color: 'blue' },
          { label: 'Total Orders', value: analytics.totalOrders, icon: ShoppingBag, color: 'green' },
          { label: 'Active Vendors', value: `${analytics.activeVendors} / ${analytics.totalVendors}`, icon: Store, color: 'purple' },
          { label: 'Avg Order Value', value: `CA$ ${analytics.avgOrderValue.toFixed(0)}`, icon: TrendingUp, color: 'orange' },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className={`border-2 border-${color}-200 bg-gradient-to-br from-${color}-50 to-${color}-100`}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
              <Icon className={`w-4 h-4 text-${color}-600`} />
            </CardHeader>
            <CardContent><div className="text-2xl font-bold">{value}</div></CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="vendors">Vendors</TabsTrigger>
          <TabsTrigger value="packages">Packages</TabsTrigger>
          <TabsTrigger value="benchmarks">Benchmarks</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader><CardTitle>Platform Revenue Trend</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={analytics.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Line type="monotone" dataKey="revenue" stroke="#3B82F6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vendors">
          <Card>
            <CardHeader><CardTitle>Top 10 Vendors by Revenue</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {analytics.vendorPerformance.slice(0, 10).map((vendor, idx) => (
                  <div key={vendor.vendor_id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm ${idx === 0 ? 'bg-yellow-500' : idx === 1 ? 'bg-gray-400' : idx === 2 ? 'bg-orange-400' : 'bg-blue-500'}`}>{idx + 1}</div>
                      <div>
                        <p className="font-semibold">{vendor.vendor_name}</p>
                        <p className="text-xs text-gray-500">{vendor.orders} orders · {vendor.customerCount} customers</p>
                      </div>
                    </div>
                    <p className="font-bold text-blue-600">CA$ {vendor.revenue.toFixed(0)}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="packages">
          <div className="grid md:grid-cols-4 gap-4">
            {analytics.packageData.map((pkg, idx) => (
              <Card key={idx}>
                <CardHeader className="pb-2"><CardTitle className="text-sm">{pkg.name}</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{pkg.vendors}</p>
                  <p className="text-xs text-gray-500">vendors</p>
                  <p className="text-lg font-bold mt-2">CA$ {pkg.revenue.toFixed(0)}</p>
                  <p className="text-xs text-gray-500">revenue</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="benchmarks">
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { label: 'Avg Revenue/Vendor', value: `CA$ ${analytics.benchmarks.avgVendorRevenue.toFixed(0)}` },
              { label: 'Avg Orders/Vendor', value: analytics.benchmarks.avgVendorOrders.toFixed(1) },
              { label: 'Median Order Value', value: `CA$ ${analytics.benchmarks.medianOrderValue.toFixed(0)}` },
              { label: 'Top Vendor Revenue', value: `CA$ ${analytics.benchmarks.topVendorRevenue.toFixed(0)}` },
            ].map(({ label, value }) => (
              <div key={label} className="p-4 bg-white border rounded-lg">
                <p className="text-sm text-gray-600">{label}</p>
                <p className="text-3xl font-bold text-blue-600">{value}</p>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}