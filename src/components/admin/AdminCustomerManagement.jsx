import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue } from '@/lib/revenue';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Users, Search, ShoppingBag, Mail, Phone, MapPin,
  Calendar, DollarSign, Package, Clock, Eye, User
} from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

export default function AdminCustomerManagement() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [showOrderHistory, setShowOrderHistory] = useState(false);

  // Fetch all users
  const { data: allUsers = [], isLoading: isLoadingUsers } = useQuery({
    queryKey: ['admin-all-users-customers'],
    queryFn: () => base44.entities.User.filter({}, '-created_date', 500),
    staleTime: 30 * 1000
  });

  // Fetch all orders for customer stats
  const { data: allOrders = [] } = useQuery({
    queryKey: ['admin-all-orders-customers'],
    queryFn: () => base44.entities.Order.filter({}, '-created_date', 1000),
    staleTime: 30 * 1000
  });

  // Filter to get only customers (users without vendor fields and not admins)
  const customers = allUsers.filter(u => 
    !u.vendor_store_name && 
    !u.subscription_package && 
    u.role !== 'admin'
  );

  // Apply search filter
  const filteredCustomers = customers.filter(customer =>
    (customer.full_name?.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (customer.email?.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (customer.customer_phone?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Get orders for a specific customer
  const getCustomerOrders = (customerEmail) => {
    return allOrders.filter(order => 
      order.created_by === customerEmail ||
      order.customer_email === customerEmail
    );
  };

  // Calculate customer stats
  const getCustomerStats = (customerEmail) => {
    const orders = getCustomerOrders(customerEmail);
    const totalSpent = computeRevenue(orders).net;
    const completedOrders = orders.filter(o => o.status === 'delivered').length;
    return {
      totalOrders: orders.length,
      totalSpent,
      completedOrders,
      lastOrder: orders[0]?.created_date
    };
  };

  // Overall stats
  const totalCustomers = customers.length;
  const activeCustomers = customers.filter(c => {
    const orders = getCustomerOrders(c.email);
    return orders.length > 0;
  }).length;
  const totalCustomerOrders = allOrders.filter(o => 
    customers.some(c => c.email === o.created_by || c.email === o.customer_email)
  ).length;

  const handleViewOrderHistory = (customer) => {
    setSelectedCustomer(customer);
    setShowOrderHistory(true);
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="border-2 border-cyan-200 bg-gradient-to-br from-cyan-50 to-cyan-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
            <Users className="w-4 h-4 text-cyan-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCustomers}</div>
            <p className="text-xs text-cyan-600">Registered accounts</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Customers</CardTitle>
            <ShoppingBag className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeCustomers}</div>
            <p className="text-xs text-green-600">Have placed orders</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Customer Orders</CardTitle>
            <Package className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCustomerOrders}</div>
            <p className="text-xs text-purple-600">Total orders placed</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Conversion Rate</CardTitle>
            <DollarSign className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {totalCustomers > 0 ? Math.round((activeCustomers / totalCustomers) * 100) : 0}%
            </div>
            <p className="text-xs text-orange-600">Customers who ordered</p>
          </CardContent>
        </Card>
      </div>

      {/* Customer List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5" />
            Customer Accounts
          </CardTitle>
          <CardDescription>
            Manage all customer accounts and view their order history
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="flex gap-4 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by name, email, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {isLoadingUsers ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-600"></div>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="text-lg font-semibold mb-2">No customers found</p>
              <p className="text-sm">
                {searchQuery ? 'Try adjusting your search' : 'No customer accounts registered yet'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCustomers.map((customer) => {
                const stats = getCustomerStats(customer.email);
                
                return (
                  <div
                    key={customer.id}
                    className="border rounded-lg p-4 hover:bg-gray-50 transition"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-cyan-500 to-blue-500 rounded-full flex items-center justify-center text-white font-bold text-lg">
                          {customer.full_name?.charAt(0)?.toUpperCase() || 'C'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold text-lg">
                              {customer.full_name || 'Unnamed Customer'}
                            </h3>
                            {stats.totalOrders > 0 && (
                              <Badge className="bg-green-500">Active</Badge>
                            )}
                            {stats.totalOrders === 0 && (
                              <Badge variant="secondary">New</Badge>
                            )}
                          </div>
                          <div className="space-y-1 text-sm text-gray-600">
                            <p className="flex items-center gap-2">
                              <Mail className="w-3 h-3" />
                              {customer.email}
                            </p>
                            {customer.customer_phone && (
                              <p className="flex items-center gap-2">
                                <Phone className="w-3 h-3" />
                                {customer.customer_phone}
                              </p>
                            )}
                            {customer.customer_whatsapp && (
                              <p className="flex items-center gap-2">
                                <Phone className="w-3 h-3 text-green-600" />
                                WhatsApp: {customer.customer_whatsapp}
                              </p>
                            )}
                            <p className="flex items-center gap-2 text-xs text-gray-500">
                              <Calendar className="w-3 h-3" />
                              Joined: {new Date(customer.created_date).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-6">
                        {/* Stats */}
                        <div className="text-right space-y-1">
                          <div className="flex items-center gap-2 justify-end">
                            <Package className="w-4 h-4 text-blue-600" />
                            <span className="font-semibold">{stats.totalOrders} orders</span>
                          </div>
                          <div className="flex items-center gap-2 justify-end">
                            <DollarSign className="w-4 h-4 text-green-600" />
                            <span className="font-semibold">PKR {stats.totalSpent.toFixed(0)}</span>
                          </div>
                          {stats.lastOrder && (
                            <p className="text-xs text-gray-500">
                              Last order: {new Date(stats.lastOrder).toLocaleDateString()}
                            </p>
                          )}
                        </div>

                        {/* Actions */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewOrderHistory(customer)}
                          disabled={stats.totalOrders === 0}
                        >
                          <Eye className="w-4 h-4 mr-2" />
                          View Orders
                        </Button>
                      </div>
                    </div>

                    {/* Delivery Addresses */}
                    {customer.customer_delivery_addresses?.length > 0 && (
                      <Accordion type="single" collapsible className="mt-3">
                        <AccordionItem value="addresses" className="border-none">
                          <AccordionTrigger className="py-2 text-sm text-gray-600 hover:no-underline">
                            <div className="flex items-center gap-2">
                              <MapPin className="w-4 h-4" />
                              {customer.customer_delivery_addresses.length} saved address(es)
                            </div>
                          </AccordionTrigger>
                          <AccordionContent>
                            <div className="space-y-2 pl-6">
                              {customer.customer_delivery_addresses.map((addr, idx) => (
                                <div key={idx} className="text-sm p-2 bg-gray-50 rounded">
                                  <p className="font-medium">{addr.label || `Address ${idx + 1}`}</p>
                                  <p className="text-gray-600">{addr.address}</p>
                                </div>
                              ))}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      </Accordion>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order History Dialog */}
      <Dialog open={showOrderHistory} onOpenChange={setShowOrderHistory}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" />
              Order History - {selectedCustomer?.full_name || 'Customer'}
            </DialogTitle>
            <DialogDescription>
              {selectedCustomer?.email}
            </DialogDescription>
          </DialogHeader>

          {selectedCustomer && (
            <div className="space-y-4 mt-4">
              {getCustomerOrders(selectedCustomer.email).length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Package className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No orders found for this customer</p>
                </div>
              ) : (
                getCustomerOrders(selectedCustomer.email).map((order) => (
                  <div key={order.id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">#{order.order_number}</span>
                          <Badge className={
                            order.status === 'delivered' ? 'bg-green-500' :
                            order.status === 'cancelled' ? 'bg-red-500' :
                            order.status === 'preparing' ? 'bg-purple-500' :
                            'bg-yellow-500'
                          }>
                            {order.status?.toUpperCase()}
                          </Badge>
                          <Badge variant="outline">
                            {order.delivery_type || order.order_type || 'N/A'}
                          </Badge>
                        </div>
                        <p className="text-sm text-gray-500 flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" />
                          {new Date(order.created_date).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg text-green-600">
                          PKR {order.total_amount?.toFixed(2)}
                        </p>
                        <p className="text-xs text-gray-500">
                          {order.items?.length || 0} items
                        </p>
                      </div>
                    </div>

                    {/* Order Items */}
                    <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                      {order.items?.slice(0, 5).map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span>
                            {item.quantity}x {item.name}
                            {item.variation && <span className="text-gray-500"> ({item.variation})</span>}
                          </span>
                          <span className="font-medium">PKR {item.subtotal?.toFixed(2)}</span>
                        </div>
                      ))}
                      {order.items?.length > 5 && (
                        <p className="text-xs text-gray-500">
                          +{order.items.length - 5} more items
                        </p>
                      )}
                    </div>

                    {/* Delivery Address */}
                    {order.customer_address && (
                      <div className="mt-3 text-sm">
                        <span className="text-gray-500">Delivery: </span>
                        {order.customer_address}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}