import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, Shield, Search, Filter, Calendar,
  ShoppingBag, Edit2, X, DollarSign, LogIn, LogOut,
  Menu, Eye, Settings
} from 'lucide-react';
import { format } from 'date-fns';

export default function StaffActivityLog() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStaff, setFilterStaff] = useState('all');
  const [filterAction, setFilterAction] = useState('all');
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: activities = [] } = useQuery({
    queryKey: ['staff-activities', user?.id],
    queryFn: () => base44.entities.StaffActivityLog.filter({ vendor_id: user?.id }, '-created_date', 200),
    enabled: !!user?.id,
    staleTime: 2 * 60 * 1000, // Add staleTime
    gcTime: 10 * 60 * 1000 // Add gcTime
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['staff-list', user?.id],
    queryFn: () => base44.entities.Staff.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000, // Add staleTime
    gcTime: 15 * 60 * 1000 // Add gcTime
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Filter activities
  const filteredActivities = activities.filter(activity => {
    const matchesSearch = 
      activity.staff_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      activity.action_description?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStaff = filterStaff === 'all' || activity.staff_id === filterStaff;
    const matchesAction = filterAction === 'all' || activity.action_type === filterAction;

    return matchesSearch && matchesStaff && matchesAction;
  });

  // Group by date
  const groupedActivities = filteredActivities.reduce((groups, activity) => {
    const date = format(new Date(activity.created_date), 'yyyy-MM-dd');
    if (!groups[date]) groups[date] = [];
    groups[date].push(activity);
    return groups;
  }, {});

  const actionIcons = {
    order_created: ShoppingBag,
    order_modified: Edit2,
    order_cancelled: X,
    discount_applied: DollarSign,
    login: LogIn,
    logout: LogOut,
    menu_modified: Menu,
    customer_viewed: Eye,
    settings_changed: Settings
  };

  const actionColors = {
    order_created: 'bg-green-100 text-green-700',
    order_modified: 'bg-blue-100 text-blue-700',
    order_cancelled: 'bg-red-100 text-red-700',
    discount_applied: 'bg-purple-100 text-purple-700',
    login: 'bg-gray-100 text-gray-700',
    logout: 'bg-gray-100 text-gray-700',
    menu_modified: 'bg-yellow-100 text-yellow-700',
    customer_viewed: 'bg-indigo-100 text-indigo-700',
    settings_changed: 'bg-orange-100 text-orange-700'
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('StaffManagement'))}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Shield className="w-8 h-8 text-blue-600" />
              Staff Activity Log
            </h1>
            <p className="text-gray-600">Monitor all staff actions for accountability</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Activity History ({filteredActivities.length} actions)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4 flex-wrap">
            <div className="flex-1 relative min-w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search activities..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            <Select value={filterStaff} onValueChange={setFilterStaff}>
              <SelectTrigger className="w-48">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Staff</SelectItem>
                {staff.map(member => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterAction} onValueChange={setFilterAction}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="order_created">Order Created</SelectItem>
                <SelectItem value="order_modified">Order Modified</SelectItem>
                <SelectItem value="order_cancelled">Order Cancelled</SelectItem>
                <SelectItem value="discount_applied">Discount Applied</SelectItem>
                <SelectItem value="login">Login</SelectItem>
                <SelectItem value="logout">Logout</SelectItem>
                <SelectItem value="menu_modified">Menu Modified</SelectItem>
                <SelectItem value="customer_viewed">Customer Viewed</SelectItem>
                <SelectItem value="settings_changed">Settings Changed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Activity Timeline */}
          {filteredActivities.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Shield className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="text-lg font-semibold mb-2">No activities found</p>
              <p className="text-sm">Staff actions will appear here</p>
            </div>
          ) : (
            <div className="space-y-6">
              {Object.keys(groupedActivities).sort((a, b) => b.localeCompare(a)).map(date => (
                <div key={date}>
                  <div className="flex items-center gap-2 mb-3">
                    <Calendar className="w-4 h-4 text-gray-500" />
                    <h3 className="font-semibold text-gray-700">
                      {format(new Date(date), 'EEEE, MMMM d, yyyy')}
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {groupedActivities[date].map(activity => {
                      const Icon = actionIcons[activity.action_type] || Shield;
                      return (
                        <div
                          key={activity.id}
                          className="border-2 rounded-lg p-4 hover:border-blue-300 transition"
                        >
                          <div className="flex items-start gap-4">
                            <div className={`p-2 rounded-lg ${actionColors[activity.action_type] || 'bg-gray-100'}`}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-start justify-between mb-2">
                                <div>
                                  <p className="font-semibold">{activity.staff_name}</p>
                                  <p className="text-sm text-gray-600">{activity.action_description}</p>
                                </div>
                                <Badge variant="outline" className="text-xs">
                                  {format(new Date(activity.created_date), 'HH:mm:ss')}
                                </Badge>
                              </div>

                              {activity.metadata && Object.keys(activity.metadata).length > 0 && (
                                <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 mt-2 p-2 bg-gray-50 rounded">
                                  {activity.metadata.order_number && (
                                    <p><strong>Order:</strong> #{activity.metadata.order_number}</p>
                                  )}
                                  {activity.metadata.amount && (
                                    <p><strong>Amount:</strong> {user.vendor_currency} {activity.metadata.amount}</p>
                                  )}
                                  {activity.metadata.discount_amount && (
                                    <p><strong>Discount:</strong> {user.vendor_currency} {activity.metadata.discount_amount}</p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}