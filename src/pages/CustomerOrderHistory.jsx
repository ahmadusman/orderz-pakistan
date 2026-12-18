import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { orderNetContribution } from '@/lib/revenue';
import { orderFulfilment } from '@/lib/fulfilment';
import { useQuery, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/dialogs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import CustomerFailedPaymentPanel from '@/components/orders/CustomerFailedPaymentPanel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { 
  ShoppingBag, ArrowLeft, Package, Clock, 
  CheckCircle, XCircle, Search, Loader2, ChevronsDown, MapPin, Phone
} from 'lucide-react';

const ORDERS_PER_PAGE = 15;

export default function CustomerOrderHistory() {
  const [user, setUser] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const queryClient = useQueryClient();

  const vendorId = searchParams.get('vendor');

  // The customer's end of the failed-payment loop: one press resolves the
  // order server-side (updateOrderStatus 'customer_cancel', gated to the
  // customer's OWN unpaid failed order) and the red card disappears when the
  // history refetches. The gate also proves ownership — a stale tab replaying
  // someone else's order id is refused, not revealed.
  const cancelFailedOrder = async (order) => {
    if (cancellingId) return;
    setCancellingId(order.id);
    try {
      const res = await base44.functions.invoke('updateOrderStatus', {
        action: 'customer_cancel',
        order_id: order.id,
      });
      if (res.data?.error) {
        toast.error(res.data.error);
      } else {
        toast.success('Order cancelled');
        await queryClient.invalidateQueries({ queryKey: ['customer-order-history'] });
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Could not cancel the order');
    } finally {
      setCancellingId(null);
    }
  };

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin(window.location.href);
      }
    };
    loadUser();
  }, []);

  // OPTIMIZED: Infinite scroll pagination for order history
  const {
    data: ordersData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading
  } = useInfiniteQuery({
    queryKey: ['customer-order-history', user?.id, vendorId],
    queryFn: async ({ pageParam = 0 }) => {
      // Customer order reads route through getCustomerOrders (authenticated,
      // scoped to the caller's own orders, vendor-internal fields stripped
      // server-side). Order RLS no longer grants customers a raw entity read.
      const res = await base44.functions.invoke('getCustomerOrders', {
        vendor_id: vendorId || null,
        limit: ORDERS_PER_PAGE,
        skip: pageParam,
      });
      return res.data?.orders || [];
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < ORDERS_PER_PAGE) {
        return undefined;
      }
      return allPages.length * ORDERS_PER_PAGE;
    },
    enabled: !!user?.id,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  });

  const orders = ordersData?.pages.flat() || [];

  // Fetch vendor info if vendorId is provided
  const { data: vendor } = useQuery({
    queryKey: ['vendor-info', vendorId],
    queryFn: async () => {
      // PublicVendorProfile is public-read and carries the store-name display
      // fields; reading the User entity for another vendor is blocked by User
      // RLS (self/admin only).
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      return profiles[0];
    },
    enabled: !!vendorId,
    staleTime: 10 * 60 * 1000
  });

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Filter orders by search query
  const filteredOrders = searchQuery
    ? orders.filter(order =>
        order?.order_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order?.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (order?.items ?? []).some(item => item?.name?.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : orders;

  const totalOrders = filteredOrders.length;
  const completedOrders = filteredOrders.filter(o => o?.status === 'delivered').length;
  const cancelledOrders = filteredOrders.filter(o => o?.status === 'cancelled').length;
  const totalSpent = filteredOrders
    .filter(o => o?.status === 'delivered')
    .reduce((sum, o) => sum + orderNetContribution(o), 0);
  // Currency follows the vendor when viewing a single store; falls back to PKR
  // for the cross-vendor view (orders don't carry a currency field).
  const currency = vendor?.vendor_currency || 'PKR';

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6">
        <div className="max-w-6xl mx-auto">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.history.back()}
            className="text-white hover:bg-white/20 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div className="flex items-center gap-4">
            <ShoppingBag className="w-12 h-12" />
            <div>
              <h1 className="text-3xl font-bold">Order History</h1>
              <p className="text-blue-100">
                {vendorId && vendor 
                  ? `Your orders from ${vendor.vendor_store_name}` 
                  : 'All your orders across all vendors'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Orders</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-blue-600">{totalOrders}{hasNextPage && '+'}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Completed</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600">{completedOrders}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Cancelled</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-red-600">{cancelledOrders}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Spent</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-purple-600">
                {currency} {totalSpent.toFixed(0)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <Input
            placeholder="Search orders by number, item name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Orders List */}
        <Card>
          <CardHeader>
            <CardTitle>Your Orders</CardTitle>
            <CardDescription>
              {filteredOrders.length > 0 
                ? `${filteredOrders.length}${hasNextPage ? '+' : ''} orders found` 
                : 'No orders found'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <ShoppingBag className="w-16 h-16 mx-auto mb-4 opacity-20" />
                <p className="text-lg font-semibold mb-2">No orders yet</p>
                <p className="text-sm">Start ordering from your favorite vendors!</p>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const statusConfig = {
                      pending: { color: 'bg-yellow-600', icon: Clock, label: 'Pending' },
                      confirmed: { color: 'bg-blue-600', icon: Package, label: 'Confirmed' },
                      preparing: { color: 'bg-purple-600', icon: Package, label: 'Preparing' },
                      ready: { color: 'bg-green-600', icon: CheckCircle, label: 'Ready' },
                      out_for_delivery: { color: 'bg-indigo-600', icon: Package, label: 'On the Way' },
                      delivered: { color: 'bg-green-600', icon: CheckCircle, label: 'Delivered' },
                      cancelled: { color: 'bg-red-600', icon: XCircle, label: 'Cancelled' }
                    }[order?.status] || { color: 'bg-gray-600', icon: Package, label: order?.status };

                    const StatusIcon = statusConfig.icon;

                    return (
                      <div key={order?.id} className="border rounded-lg p-4 hover:bg-gray-50 transition">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <span className="font-semibold text-lg">#{order?.order_number}</span>
                              <Badge className={statusConfig.color}>
                                <StatusIcon className="w-3 h-3 mr-1" />
                                {statusConfig.label}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-600 mb-2">
                              <span>{new Date(order?.created_date).toLocaleString()}</span>
                              <span>•</span>
                              <span>{(order?.items ?? []).length} items</span>
                              {orderFulfilment(order) && (
                                <>
                                  <span>•</span>
                                  <span className="capitalize">{orderFulfilment(order).replace('_', ' ')}</span>
                                </>
                              )}
                            </div>
                            
                            {/* Order Items */}
                            <div className="space-y-1 text-sm text-gray-700 mb-3">
                              {(order?.items ?? []).slice(0, 3).map((item, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span className="font-medium">{item?.quantity}x</span>
                                  <span>{item?.name}</span>
                                  {item?.variation && <span className="text-gray-500">({item.variation})</span>}
                                </div>
                              ))}
                              {(order?.items ?? []).length > 3 && (
                                <p className="text-gray-500 text-xs">
                                  +{(order?.items ?? []).length - 3} more items
                                </p>
                              )}
                            </div>

                            {/* Delivery Info */}
                            {orderFulfilment(order) === 'delivery' && order?.customer_address && (
                              <div className="flex items-start gap-2 text-xs text-gray-600 bg-gray-50 p-2 rounded mt-2">
                                <MapPin className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                <span>{order.customer_address}</span>
                              </div>
                            )}
                          </div>

                          {/* Price */}
                          <div className="text-right">
                            <p className="text-2xl font-bold text-blue-600">
                              PKR {(order?.total_amount ?? 0).toFixed(2)}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              {order?.payment_method || 'Cash'}
                            </p>
                          </div>
                        </div>

                        {/* A declined card charge is a failure, not a
                            confirmation: the red panel states the decline, and
                            one press cancels the order server-side. */}
                        {order?.payment_status === 'failed' && order?.status !== 'cancelled' && (
                          <CustomerFailedPaymentPanel
                            order={order}
                            onCancel={() => cancelFailedOrder(order)}
                            cancelling={cancellingId === order?.id}
                          />
                        )}

                        {/* Contact Info */}
                        {order?.customer_phone && (
                          <div className="flex items-center gap-2 text-xs text-gray-500 border-t pt-2">
                            <Phone className="w-3 h-3" />
                            <span>{order.customer_phone}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Load More Button */}
                {hasNextPage && (
                  <div className="flex justify-center py-6 border-t mt-6">
                    <Button
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      variant="outline"
                      size="lg"
                      className="gap-2"
                    >
                      {isFetchingNextPage ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>
                          <ChevronsDown className="w-4 h-4" />
                          Load More Orders ({ORDERS_PER_PAGE} per page)
                        </>
                      )}
                    </Button>
                  </div>
                )}

                {/* End of List Indicator */}
                {!hasNextPage && filteredOrders.length > 0 && (
                  <div className="text-center py-4 text-sm text-gray-500 border-t mt-6">
                    ✓ All orders loaded ({filteredOrders.length} total)
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}