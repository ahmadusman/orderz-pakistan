import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue, orderNetContribution } from '@/lib/revenue';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { packageDisplayName } from '@/lib/planOptions';
import { normalizePackage } from '@/lib/packageTier';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, Crown, TrendingUp, DollarSign, ShoppingBag,
  Store, Users, Package, Loader2, Calendar, BarChart3,
  Award, Target, Activity
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#06B6D4', '#84CC16'];

export default function AdminAnalytics() {
  const [user, setUser] = useState(null);
  const [dateRange, setDateRange] = useState('30');
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  const { data: allOrders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['admin-analytics-orders', dateRange],
    queryFn: async () => {
      const orders = await base44.entities.Order.filter({}, '-created_date', 10000);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - parseInt(dateRange));
      return orders.filter(o => new Date(o.created_date) >= cutoffDate);
    },
    enabled: !!user,
    staleTime: 2 * 60 * 1000
  });

  const { data: allVendors = [], isLoading: vendorsLoading } = useQuery({
    queryKey: ['admin-analytics-vendors'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({}, '', 500);
      return users.filter(u => u.vendor_store_name || u.subscription_package);
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000
  });

  const analytics = useMemo(() => {
    if (!allOrders.length || !allVendors.length) return null;

    // Platform-wide stats
    const totalRevenue = computeRevenue(allOrders).net;
    const totalOrders = allOrders.length;
    const avgOrderValue = totalRevenue / totalOrders || 0;

    // Vendor performance
    const vendorStats = {};
    allOrders.forEach(order => {
      if (!vendorStats[order.vendor_id]) {
        const vendor = allVendors.find(v => v.id === order.vendor_id);
        vendorStats[order.vendor_id] = {
          vendor_id: order.vendor_id,
          vendor_name: vendor?.vendor_store_name || vendor?.full_name || 'Unknown',
          package: vendor?.subscription_package || 'standard',
          orders: 0,
          revenue: 0,
          customers: new Set()
        };
      }
      vendorStats[order.vendor_id].orders += 1;
      vendorStats[order.vendor_id].revenue += orderNetContribution(order);
      if (order.customer_phone && order.customer_phone !== 'N/A') {
        vendorStats[order.vendor_id].customers.add(order.customer_phone);
      }
    });

    const vendorPerformance = Object.values(vendorStats)
      .map(v => ({
        ...v,
        customerCount: v.customers.size,
        avgOrderValue: v.revenue / v.orders,
        revenuePerCustomer: v.revenue / v.customers.size || 0
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // Package distribution
    const packageStats = {
      starter: { count: 0, revenue: 0, orders: 0 },
      standard: { count: 0, revenue: 0, orders: 0 },
      all_in_one: { count: 0, revenue: 0, orders: 0 }
    };

    allVendors.forEach(vendor => {
      const pkg = normalizePackage(vendor.subscription_package);
      if (packageStats[pkg]) {
        packageStats[pkg].count += 1;
      }
    });

    Object.values(vendorStats).forEach(v => {
      const pkg = v.package || 'standard';
      if (packageStats[pkg]) {
        packageStats[pkg].revenue += v.revenue;
        packageStats[pkg].orders += v.orders;
      }
    });

    const packageData = Object.entries(packageStats).map(([name, data]) => ({
      name: name.replace('_', ' ').toUpperCase(),
      vendors: data.count,
      revenue: data.revenue,
      orders: data.orders,
      avgRevenuePerVendor: data.count > 0 ? data.revenue / data.count : 0
    }));

    // Revenue trend
    const revenueByDay = {};
    allOrders.forEach(order => {
      const date = new Date(order.created_date).toLocaleDateString();
      revenueByDay[date] = (revenueByDay[date] || 0) + orderNetContribution(order);
    });

    const dailyTrend = Object.keys(revenueByDay).sort().map(date => ({
      date,
      revenue: revenueByDay[date]
    }));

    // Benchmarks
    const benchmarks = {
      avgVendorRevenue: totalRevenue / allVendors.length || 0,
      avgVendorOrders: totalOrders / allVendors.length || 0,
      topVendorRevenue: vendorPerformance[0]?.revenue || 0,
      medianOrderValue: (() => {
        const values = allOrders.map(o => orderNetContribution(o)).sort((a, b) => a - b);
        return values[Math.floor(values.length / 2)] || 0;
      })()
    };

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      vendorPerformance,
      packageData,
      dailyTrend,
      benchmarks,
      totalVendors: allVendors.length,
      activeVendors: Object.keys(vendorStats).length
    };
  }, [allOrders, allVendors]);

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (ordersLoading || vendorsLoading) {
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
          onClick={() => navigate(createPageUrl('AdminDashboard'))}
          className="flex items-center gap-2 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Admin Dashboard
        </Button>
        <Card className="max-w-2xl mx-auto mt-20 text-center">
          <CardHeader>
            <CardTitle>No Data Available</CardTitle>
            <CardDescription>Not enough data to generate analytics</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('AdminDashboard'))}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <BarChart3 className="w-8 h-8 text-red-600" />
              Admin Analytics
              <Badge className="bg-red-600">ADMIN</Badge>
            </h1>
            <p className="text-gray-600">Platform-wide performance insights</p>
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
            <SelectItem value="365">Last Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Platform Summary */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">PKR {analytics.totalRevenue.toFixed(0)}</div>
            <p className="text-xs text-blue-600">All vendors combined</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <ShoppingBag className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.totalOrders}</div>
            <p className="text-xs text-green-600">Platform-wide</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Vendors</CardTitle>
            <Store className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.activeVendors}</div>
            <p className="text-xs text-purple-600">of {analytics.totalVendors} total</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Avg Order Value</CardTitle>
            <TrendingUp className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">PKR {analytics.avgOrderValue.toFixed(0)}</div>
            <p className="text-xs text-orange-600">Platform average</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="vendors">Vendor Performance</TabsTrigger>
          <TabsTrigger value="packages">Package Analysis</TabsTrigger>
          <TabsTrigger value="benchmarks">Benchmarks</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Platform Revenue Trend</CardTitle>
              <CardDescription>Total revenue across all vendors over time</CardDescription>
            </CardHeader>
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

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Revenue by Package Tier</CardTitle>
                <CardDescription>Revenue contribution by subscription level</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={analytics.packageData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="revenue"
                    >
                      {analytics.packageData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Vendor Distribution</CardTitle>
                <CardDescription>Vendors by subscription package</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={analytics.packageData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="vendors" fill="#8B5CF6" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Vendor Performance Tab */}
        <TabsContent value="vendors" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Top Performing Vendors</CardTitle>
              <CardDescription>Ranked by total revenue in selected period</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {analytics.vendorPerformance.slice(0, 10).map((vendor, idx) => (
                  <div key={vendor.vendor_id} className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-200">
                    <div className="flex items-center gap-4 flex-1">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${
                        idx === 0 ? 'bg-gradient-to-r from-yellow-400 to-orange-500' :
                        idx === 1 ? 'bg-gradient-to-r from-gray-300 to-gray-400' :
                        idx === 2 ? 'bg-gradient-to-r from-orange-300 to-orange-400' :
                        'bg-gradient-to-r from-blue-500 to-purple-500'
                      }`}>
                        {idx + 1}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">{vendor.vendor_name}</p>
                          <Badge className={
                            normalizePackage(vendor.package) === 'all_in_one' ? 'bg-purple-500' :
                            normalizePackage(vendor.package) === 'standard' ? 'bg-blue-500' :
                            'bg-gray-500'
                          }>
                            {packageDisplayName(vendor.package)}
                          </Badge>
                        </div>
                        <div className="flex gap-4 mt-1 text-xs text-gray-600">
                          <span>{vendor.orders} orders</span>
                          <span>{vendor.customerCount} customers</span>
                          <span>PKR {vendor.avgOrderValue.toFixed(0)} avg</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-blue-600">PKR {vendor.revenue.toFixed(0)}</p>
                      <p className="text-xs text-gray-600">Total revenue</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Vendor Performance Comparison</CardTitle>
              <CardDescription>Top 10 vendors by revenue</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={analytics.vendorPerformance.slice(0, 10)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" fontSize={12} />
                  <YAxis dataKey="vendor_name" type="category" width={120} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="revenue" fill="#3B82F6" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Package Analysis Tab */}
        <TabsContent value="packages" className="space-y-6">
          <div className="grid md:grid-cols-4 gap-4">
            {analytics.packageData.map((pkg, idx) => (
              <Card key={idx} className={`border-2 ${
                pkg.name.includes('PRIME PLUS') ? 'border-purple-300 bg-purple-50' :
                pkg.name.includes('PRIME') ? 'border-blue-300 bg-blue-50' :
                pkg.name.includes('STANDARD PLUS') ? 'border-green-300 bg-green-50' :
                'border-gray-300 bg-gray-50'
              }`}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">{pkg.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs text-gray-600">Vendors</p>
                      <p className="text-2xl font-bold">{pkg.vendors}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Revenue</p>
                      <p className="text-lg font-bold">PKR {pkg.revenue.toFixed(0)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Orders</p>
                      <p className="text-base font-semibold">{pkg.orders}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Revenue per Vendor by Package</CardTitle>
              <CardDescription>Average revenue generated per vendor in each tier</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={analytics.packageData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="avgRevenuePerVendor" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-r from-purple-50 to-pink-50 border-2 border-purple-200">
            <CardHeader>
              <CardTitle className="text-purple-900">Package Performance Insights</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-4">
                {analytics.packageData.map((pkg, idx) => (
                  <div key={idx} className="bg-white rounded-lg p-4">
                    <h4 className="font-bold text-lg mb-2">{pkg.name}</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Avg Revenue/Vendor:</span>
                        <span className="font-bold">PKR {pkg.avgRevenuePerVendor.toFixed(0)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Avg Orders/Vendor:</span>
                        <span className="font-bold">{pkg.vendors > 0 ? (pkg.orders / pkg.vendors).toFixed(1) : 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Revenue Share:</span>
                        <span className="font-bold">
                          {((pkg.revenue / analytics.totalRevenue) * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Benchmarks Tab */}
        <TabsContent value="benchmarks" className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-teal-50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="w-6 h-6 text-green-600" />
                  Platform Benchmarks
                </CardTitle>
                <CardDescription>Average performance across all vendors</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-white rounded-lg border border-green-200">
                  <p className="text-sm text-gray-600">Avg Revenue per Vendor</p>
                  <p className="text-3xl font-bold text-green-600">PKR {analytics.benchmarks.avgVendorRevenue.toFixed(0)}</p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-green-200">
                  <p className="text-sm text-gray-600">Avg Orders per Vendor</p>
                  <p className="text-3xl font-bold text-green-600">{analytics.benchmarks.avgVendorOrders.toFixed(1)}</p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-green-200">
                  <p className="text-sm text-gray-600">Median Order Value</p>
                  <p className="text-3xl font-bold text-green-600">PKR {analytics.benchmarks.medianOrderValue.toFixed(0)}</p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-green-200">
                  <p className="text-sm text-gray-600">Top Vendor Revenue</p>
                  <p className="text-3xl font-bold text-green-600">PKR {analytics.benchmarks.topVendorRevenue.toFixed(0)}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-6 h-6 text-blue-600" />
                  Performance Metrics
                </CardTitle>
                <CardDescription>Key performance indicators</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-white rounded-lg border border-blue-200">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm text-gray-600">Vendor Activation Rate</p>
                    <Activity className="w-5 h-5 text-blue-600" />
                  </div>
                  <p className="text-3xl font-bold text-blue-600">
                    {((analytics.activeVendors / analytics.totalVendors) * 100).toFixed(1)}%
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {analytics.activeVendors} of {analytics.totalVendors} vendors have orders
                  </p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-blue-200">
                  <p className="text-sm text-gray-600">Orders per Active Vendor</p>
                  <p className="text-3xl font-bold text-blue-600">
                    {(analytics.totalOrders / analytics.activeVendors).toFixed(1)}
                  </p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-blue-200">
                  <p className="text-sm text-gray-600">Revenue Concentration</p>
                  <p className="text-3xl font-bold text-blue-600">
                    {analytics.vendorPerformance.length > 0
                      ? ((analytics.vendorPerformance[0].revenue / analytics.totalRevenue) * 100).toFixed(1)
                      : 0}%
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Top vendor's revenue share</p>
                </div>

                <div className="p-4 bg-white rounded-lg border border-blue-200">
                  <p className="text-sm text-gray-600">Platform Health Score</p>
                  <p className="text-3xl font-bold text-blue-600">
                    {(() => {
                      const activationScore = (analytics.activeVendors / analytics.totalVendors) * 30;
                      const growthScore = analytics.totalOrders > 100 ? 30 : (analytics.totalOrders / 100) * 30;
                      const diversityScore = (1 - (analytics.vendorPerformance[0]?.revenue || 0) / analytics.totalRevenue) * 40;
                      return (activationScore + growthScore + diversityScore).toFixed(0);
                    })()}
                    /100
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Based on activation, growth & diversity</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}