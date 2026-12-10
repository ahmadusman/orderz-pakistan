import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  ArrowLeft, Tag, TrendingUp, Users, DollarSign,
  Search, Plus, Edit2, Trash2, Copy, Calendar,
  ToggleLeft, ToggleRight, AlertCircle
} from 'lucide-react';
import { format } from 'date-fns';
import CouponDialog from '../components/menu/CouponDialog';

export default function CouponManagement() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: coupons = [] } = useQuery({
    queryKey: ['coupons', user?.id],
    queryFn: () => base44.entities.Coupon.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id
  });

  const { data: orders = [] } = useQuery({
    queryKey: ['coupon-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Coupon.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-coupons'] });
    }
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }) => base44.entities.Coupon.update(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-coupons'] });
    }
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';

  // Filter coupons
  const filteredCoupons = coupons.filter(coupon => {
    const matchesSearch = coupon.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          coupon.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || 
                          (statusFilter === 'active' && coupon.is_active) ||
                          (statusFilter === 'inactive' && !coupon.is_active);
    return matchesSearch && matchesStatus;
  });

  // Calculate stats
  const activeCoupons = coupons.filter(c => c.is_active).length;
  const totalUsage = coupons.reduce((sum, c) => sum + (c.usage_count || 0), 0);
  const totalDiscountsGiven = orders
    .filter(o => o.coupon_code && o.discount_amount)
    .reduce((sum, o) => sum + o.discount_amount, 0);

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Coupon code copied!');
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('VendorDashboard'))}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Tag className="w-8 h-8 text-orange-600" />
              Coupon Management
            </h1>
            <p className="text-gray-600">Create and manage discount coupons</p>
          </div>
        </div>
        <CouponDialog vendorId={user.id}>
          <Button className="bg-orange-600 hover:bg-orange-700">
            <Plus className="w-4 h-4 mr-2" />
            Create Coupon
          </Button>
        </CouponDialog>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Coupons</CardTitle>
            <Tag className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{coupons.length}</div>
            <p className="text-xs text-blue-600">{activeCoupons} active</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Coupons</CardTitle>
            <ToggleRight className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeCoupons}</div>
            <p className="text-xs text-green-600">Ready to use</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Usage</CardTitle>
            <Users className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalUsage}</div>
            <p className="text-xs text-purple-600">Times redeemed</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Discounts Given</CardTitle>
            <DollarSign className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency} {totalDiscountsGiven.toFixed(0)}</div>
            <p className="text-xs text-orange-600">Total savings</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>All Coupons</CardTitle>
          <CardDescription>Manage your discount codes and promotions</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search coupons..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant={statusFilter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('all')}
              >
                All
              </Button>
              <Button
                variant={statusFilter === 'active' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('active')}
              >
                Active
              </Button>
              <Button
                variant={statusFilter === 'inactive' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('inactive')}
              >
                Inactive
              </Button>
            </div>
          </div>

          {/* Coupons List */}
          {filteredCoupons.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Tag className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="text-lg font-semibold mb-2">No coupons found</p>
              <p className="text-sm mb-4">Create your first coupon to start offering discounts</p>
              <CouponDialog vendorId={user.id}>
                <Button className="bg-orange-600 hover:bg-orange-700">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Coupon
                </Button>
              </CouponDialog>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCoupons.map(coupon => {
                const isExpired = coupon.valid_until && new Date(coupon.valid_until) < new Date();
                const isLimitReached = coupon.usage_limit && coupon.usage_count >= coupon.usage_limit;
                const isActive = coupon.is_active && !isExpired && !isLimitReached;

                return (
                  <div
                    key={coupon.id}
                    className={`border-2 rounded-lg p-4 transition ${
                      isActive ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-start gap-4 flex-1">
                        <div className={`p-3 rounded-lg ${isActive ? 'bg-green-600' : 'bg-gray-400'}`}>
                          <Tag className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-xl font-bold font-mono">{coupon.code}</h3>
                            <Badge className={isActive ? 'bg-green-600' : 'bg-gray-500'}>
                              {isActive ? 'ACTIVE' : isExpired ? 'EXPIRED' : isLimitReached ? 'LIMIT REACHED' : 'INACTIVE'}
                            </Badge>
                            <Badge variant="outline">
                              {coupon.discount_type === 'percentage' 
                                ? `${coupon.discount_value}% OFF` 
                                : `${currency} ${coupon.discount_value} OFF`}
                            </Badge>
                            {coupon.applicable_to !== 'all' && (
                              <Badge variant="secondary">
                                {coupon.applicable_to.replace('_', ' ').toUpperCase()}
                              </Badge>
                            )}
                          </div>
                          
                          {coupon.description && (
                            <p className="text-sm text-gray-700 mb-2">{coupon.description}</p>
                          )}

                          <div className="grid md:grid-cols-2 gap-x-6 gap-y-1 text-sm text-gray-600">
                            {coupon.minimum_order > 0 && (
                              <p>📦 Min Order: {currency} {coupon.minimum_order}</p>
                            )}
                            {coupon.maximum_discount && (
                              <p>💰 Max Discount: {currency} {coupon.maximum_discount}</p>
                            )}
                            {coupon.usage_limit && (
                              <p>🎯 Usage: {coupon.usage_count || 0} / {coupon.usage_limit}</p>
                            )}
                            {!coupon.usage_limit && (
                              <p>🎯 Usage: {coupon.usage_count || 0} (Unlimited)</p>
                            )}
                            {coupon.valid_from && (
                              <p>📅 Start: {format(new Date(coupon.valid_from), 'MMM dd, yyyy')}</p>
                            )}
                            {coupon.valid_until && (
                              <p>⏰ Expires: {format(new Date(coupon.valid_until), 'MMM dd, yyyy')}</p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => copyToClipboard(coupon.code)}
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleActiveMutation.mutate({ 
                            id: coupon.id, 
                            is_active: !coupon.is_active 
                          })}
                        >
                          {coupon.is_active ? (
                            <ToggleRight className="w-4 h-4 text-green-600" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-gray-400" />
                          )}
                        </Button>
                        <CouponDialog vendorId={user.id} coupon={coupon}>
                          <Button size="sm" variant="outline">
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        </CouponDialog>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: `Delete coupon ${coupon.code}?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                              deleteMutation.mutate(coupon.id);
                            }
                          }}
                          className="text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Progress Bar for Usage */}
                    {coupon.usage_limit && (
                      <div className="mt-3">
                        <div className="flex justify-between text-xs text-gray-600 mb-1">
                          <span>Usage Progress</span>
                          <span>{Math.round((coupon.usage_count / coupon.usage_limit) * 100)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full transition-all ${
                              (coupon.usage_count / coupon.usage_limit) >= 0.9 ? 'bg-red-600' :
                              (coupon.usage_count / coupon.usage_limit) >= 0.7 ? 'bg-yellow-600' :
                              'bg-green-600'
                            }`}
                            style={{ width: `${Math.min((coupon.usage_count / coupon.usage_limit) * 100, 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Warnings */}
                    {(isExpired || isLimitReached || !coupon.is_active) && (
                      <div className="mt-3 flex items-center gap-2 text-sm">
                        <AlertCircle className="w-4 h-4 text-orange-600" />
                        <span className="text-orange-700">
                          {isExpired && 'This coupon has expired'}
                          {isLimitReached && !isExpired && 'Usage limit reached'}
                          {!coupon.is_active && !isExpired && !isLimitReached && 'This coupon is currently inactive'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}