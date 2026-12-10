import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { isAllInOneTier, normalizePackage } from '@/lib/packageTier';
import { packageDisplayName } from '@/lib/planOptions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Users, Plus, Edit, Trash2, ArrowLeft, Shield, CheckCircle,
  User, Key, Clock, Award, TrendingUp, UserCheck, UserX, Settings, Star, CalendarDays, Timer,
  Table2
} from 'lucide-react';
import AttendanceTracker from '../components/staff/AttendanceTracker';
import ShiftScheduler from '../components/staff/ShiftScheduler';
import TableAssignmentDialog from '../components/staff/TableAssignmentDialog';

const ROLE_PRESETS = {
  manager: {
    name: 'Manager',
    description: 'Full access except billing',
    permissions: {
      view_orders: true,
      create_orders: true,
      edit_orders: true,
      cancel_orders: true,
      access_pos: true,
      access_kitchen_display: true,
      access_delivery: true,
      manage_menu: true,
      manage_tables: true,
      manage_staff: true,
      view_reports: true,
      manage_settings: false
    }
  },
  cashier: {
    name: 'Cashier',
    description: 'POS and payment handling',
    permissions: {
      view_orders: true,
      create_orders: true,
      edit_orders: false,
      cancel_orders: false,
      access_pos: true,
      access_kitchen_display: false,
      access_delivery: false,
      manage_menu: false,
      manage_tables: false,
      manage_staff: false,
      view_reports: true,
      manage_settings: false
    }
  },
  waiter: {
    name: 'Waiter',
    description: 'Take orders and manage tables',
    permissions: {
      view_orders: true,
      create_orders: true,
      edit_orders: false,
      cancel_orders: false,
      access_pos: false,
      access_kitchen_display: false,
      access_delivery: false,
      manage_menu: false,
      manage_tables: true,
      manage_staff: false,
      view_reports: false,
      manage_settings: false
    }
  },
  kitchen_staff: {
    name: 'Kitchen Staff',
    description: 'View and manage kitchen orders',
    permissions: {
      view_orders: true,
      create_orders: false,
      edit_orders: false,
      cancel_orders: false,
      access_pos: false,
      access_kitchen_display: true,
      access_delivery: false,
      manage_menu: false,
      manage_tables: false,
      manage_staff: false,
      view_reports: false,
      manage_settings: false
    }
  },
  delivery_staff: {
    name: 'Delivery Staff',
    description: 'View and manage deliveries',
    permissions: {
      view_orders: true,
      create_orders: false,
      edit_orders: false,
      cancel_orders: false,
      access_pos: false,
      access_kitchen_display: false,
      access_delivery: true,
      manage_menu: false,
      manage_tables: false,
      manage_staff: false,
      view_reports: false,
      manage_settings: false
    }
  }
};

function StaffDialog({ vendorId, staff, onClose, children, open: controlledOpen, onOpenChange: controlledOnOpenChange }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const handleOpenChange = controlledOnOpenChange !== undefined ? controlledOnOpenChange : setInternalOpen;

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'waiter',
    custom_role_name: '',
    pin_code: '',
    permissions: ROLE_PRESETS.waiter.permissions,
    assigned_tables: [],
    is_active: true,
    notes: ''
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    if (isOpen) { // Only reset form data when the dialog is actually open
      if (staff) {
        setFormData(staff);
      } else {
        setFormData({
          name: '',
          email: '',
          phone: '',
          role: 'waiter',
          custom_role_name: '',
          pin_code: '',
          permissions: ROLE_PRESETS.waiter.permissions,
          assigned_tables: [],
          is_active: true,
          notes: ''
        });
      }
    }
  }, [staff, isOpen]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (staff) {
        return await base44.entities.Staff.update(staff.id, data);
      } else {
        return await base44.entities.Staff.create({ ...data, vendor_id: vendorId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      handleOpenChange(false); // Close dialog using the determined setter
      if (onClose) onClose();
    }
  });

  const handleRoleChange = (role) => {
    setFormData({
      ...formData,
      role,
      permissions: ROLE_PRESETS[role]?.permissions || formData.permissions
    });
  };

  const generatePIN = () => {
    const pin = Math.floor(1000 + Math.random() * 9000).toString();
    setFormData({ ...formData, pin_code: pin });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name || !formData.role) {
      toast.error('Please fill in required fields');
      return;
    }
    saveMutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {controlledOpen === undefined && children ? ( // Only render DialogTrigger if not externally controlled AND children are provided
        <DialogTrigger asChild>
          {children}
        </DialogTrigger>
      ) : null}
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{staff ? 'Edit Staff Member' : 'Add Staff Member'}</DialogTitle>
          <DialogDescription>
            Manage staff access and permissions
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Tabs defaultValue="basic" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="basic">Basic Info</TabsTrigger>
              <TabsTrigger value="permissions">Permissions</TabsTrigger>
              <TabsTrigger value="schedule">Schedule</TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    placeholder="John Doe"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="role">Role *</Label>
                  <Select value={formData.role} onValueChange={handleRoleChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
                        <SelectItem key={key} value={key}>
                          {preset.name}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">Custom Role</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.role === 'delivery_staff' && (
                  <div className="col-span-2 bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-900">
                    <p>
                      <strong>Drivers also need a rider record.</strong> Delivery staff added here only
                      control this person's access to delivery screens. To assign them orders, track
                      live deliveries and reconcile their cash, add them as a rider under Delivery.
                    </p>
                    <Link
                      to="/DeliveryManagement"
                      className="inline-flex items-center gap-1 mt-1 font-medium underline underline-offset-2"
                    >
                      Go to Delivery →
                    </Link>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="staff@example.com"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+92 300 1234567"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pin">PIN Code (4 digits)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="pin"
                      value={formData.pin_code}
                      onChange={(e) => setFormData({ ...formData, pin_code: e.target.value })}
                      maxLength={4}
                      placeholder="1234"
                    />
                    <Button type="button" variant="outline" onClick={generatePIN}>
                      Generate
                    </Button>
                  </div>
                  <p className="text-xs text-gray-500">For quick tablet login</p>
                </div>

                <div className="space-y-2 flex items-center justify-between">
                  <Label htmlFor="active">Active Status</Label>
                  <Switch
                    id="active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Additional information"
                />
              </div>
            </TabsContent>

            <TabsContent value="permissions" className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900">
                  <strong>Role:</strong> {ROLE_PRESETS[formData.role]?.name || 'Custom'}
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  {ROLE_PRESETS[formData.role]?.description || 'Custom permissions'}
                </p>
              </div>

              <div className="space-y-3">
                {Object.entries(formData.permissions || {}).map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <Label htmlFor={key} className="capitalize">
                      {key.replace(/_/g, ' ')}
                    </Label>
                    <Switch
                      id={key}
                      checked={value}
                      onCheckedChange={(checked) =>
                        setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, [key]: checked }
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="schedule" className="space-y-4">
              <p className="text-sm text-gray-500">Use the <strong>Shifts</strong> tab on the main staff page to configure weekly schedules.</p>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : staff ? 'Update' : 'Add Staff'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function StaffManagement() {
  const [user, setUser] = useState(null);
  const [selectedStaff, setSelectedStaff] = useState(null); // Keep this for potential future edit functionality via state
  const [showAddStaffDialog, setShowAddStaffDialog] = useState(false); // State to control the add staff dialog
  const [assignStaff, setAssignStaff] = useState(null); // Waiter whose table assignment is being edited
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['staff', user?.id],
    queryFn: () => base44.entities.Staff.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Staff.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    }
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }) => base44.entities.Staff.update(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    }
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const isAllInOne = isAllInOneTier(user.subscription_package);

  if (!isAllInOne) {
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
            <CardTitle className="text-2xl flex items-center gap-2">
              <Users className="w-6 h-6" />
              Staff Management — All-in-One Feature
            </CardTitle>
            <CardDescription>
              Upgrade to All-in-One to manage your restaurant staff
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-gray-600">With staff management, you can:</p>
              <ul className="list-disc list-inside space-y-2 text-gray-700">
                <li>Add managers, cashiers, waiters, and kitchen staff</li>
                <li>Set role-based permissions</li>
                <li>Allow waiters to take orders on tablets</li>
                <li>Track staff performance and sales</li>
                <li>Manage schedules and shifts</li>
              </ul>
              <Button className="bg-gradient-to-r from-green-600 to-emerald-600 mt-4">
                Upgrade to All-in-One
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeStaff = staff.filter(s => s.is_active).length;
  const totalOrders = staff.reduce((sum, s) => sum + (s.total_orders_taken || 0), 0);
  const totalSales = staff.reduce((sum, s) => sum + (s.total_sales || 0), 0);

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
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold">Staff Management</h1>
              <Badge className={isAllInOne ? 'bg-purple-500' : 'bg-gray-500'}>
                {packageDisplayName(user.subscription_package)}
              </Badge>
            </div>
            <p className="text-gray-600">Manage your team members and their access</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => navigate(createPageUrl('StaffActivityLog'))}
          >
            <Shield className="w-4 h-4 mr-2" />
            Activity Log
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate(createPageUrl('StaffLogin'))}
          >
            <Key className="w-4 h-4 mr-2" />
            Staff Login
          </Button>
          <Button
            onClick={() => setShowAddStaffDialog(true)}
            className="bg-blue-600 hover:bg-blue-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Staff Member
          </Button>
        </div>
      </div>

      {/* Controlled StaffDialog for adding new staff */}
      <StaffDialog
        vendorId={user.id}
        open={showAddStaffDialog}
        onOpenChange={setShowAddStaffDialog}
        onClose={() => setSelectedStaff(null)}
      />

      {/* Manager-side table assignment for waiters (source of truth) */}
      <TableAssignmentDialog
        staff={assignStaff}
        open={!!assignStaff}
        onOpenChange={(o) => !o && setAssignStaff(null)}
      />

      <Tabs defaultValue="team">
        <TabsList className="grid w-full grid-cols-3 mb-6">
          <TabsTrigger value="team" className="flex items-center gap-2">
            <Users className="w-4 h-4" /> Team
          </TabsTrigger>
          <TabsTrigger value="shifts" className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4" /> Shifts
          </TabsTrigger>
          <TabsTrigger value="attendance" className="flex items-center gap-2">
            <Timer className="w-4 h-4" /> Attendance
          </TabsTrigger>
        </TabsList>

        <TabsContent value="team">

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Staff</CardTitle>
            <Users className="w-5 h-5 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{staff.length}</div>
            <p className="text-xs text-gray-500">{activeStaff} active</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <TrendingUp className="w-5 h-5 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalOrders}</div>
            <p className="text-xs text-gray-500">By staff</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
            <Award className="w-5 h-5 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{user.vendor_currency} {totalSales.toFixed(2)}</div>
            <p className="text-xs text-gray-500">From staff orders</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Avg Performance</CardTitle>
            <Star className="w-5 h-5 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {staff.length > 0 ? (staff.reduce((sum, s) => sum + (s.rating || 5), 0) / staff.length).toFixed(1) : '5.0'}
            </div>
            <p className="text-xs text-gray-500">Average rating</p>
          </CardContent>
        </Card>
      </div>

      {/* Staff List */}
      <Card>
        <CardHeader>
          <CardTitle>Your Team</CardTitle>
          <CardDescription>Manage staff members and their permissions</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            </div>
          ) : staff.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
              <p className="text-gray-600 mb-4">No staff members yet</p>
              <StaffDialog vendorId={user.id}>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Add First Staff Member
                </Button>
              </StaffDialog>
            </div>
          ) : (
            <div className="space-y-4">
              {staff.map((member) => (
                <div
                  key={member.id}
                  className={`border rounded-lg p-4 ${
                    member.is_active ? 'bg-white' : 'bg-gray-50 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        member.is_active ? 'bg-blue-100' : 'bg-gray-200'
                      }`}>
                        <User className={`w-6 h-6 ${member.is_active ? 'text-blue-600' : 'text-gray-400'}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-lg">{member.name}</h3>
                          <Badge className={
                            member.role === 'manager' ? 'bg-purple-500' :
                            member.role === 'cashier' ? 'bg-green-500' :
                            member.role === 'waiter' ? 'bg-blue-500' :
                            member.role === 'kitchen_staff' ? 'bg-orange-500' :
                            'bg-gray-500'
                          }>
                            {ROLE_PRESETS[member.role]?.name || member.role}
                          </Badge>
                          {member.is_active ? (
                            <Badge className="bg-green-100 text-green-800">
                              <UserCheck className="w-3 h-3 mr-1" />
                              Active
                            </Badge>
                          ) : (
                            <Badge className="bg-gray-100 text-gray-800">
                              <UserX className="w-3 h-3 mr-1" />
                              Inactive
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-4 mt-1 text-sm text-gray-600">
                          {member.email && <span>📧 {member.email}</span>}
                          {member.phone && <span>📞 {member.phone}</span>}
                          {member.pin_code && (
                            <span className="flex items-center gap-1">
                              <Key className="w-3 h-3" />
                              PIN: {member.pin_code}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                          <span>Orders: {member.total_orders_taken || 0}</span>
                          <span>Sales: {user.vendor_currency} {(member.total_sales || 0).toFixed(2)}</span>
                          <span className="flex items-center gap-1">
                            <Award className="w-3 h-3" />
                            {member.rating || 5.0}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <StaffDialog
                        vendorId={user.id}
                        staff={member}
                        onClose={() => setSelectedStaff(null)}
                      >
                        <Button variant="outline" size="sm">
                          <Edit className="w-4 h-4 mr-2" />
                          Edit
                        </Button>
                      </StaffDialog>
                      {member.role === 'waiter' && (
                        <Button variant="outline" size="sm" onClick={() => setAssignStaff(member)}>
                          <Table2 className="w-4 h-4 mr-2" />
                          Tables
                          {(member.assigned_tables?.length || 0) > 0 && ` (${member.assigned_tables.length})`}
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleActiveMutation.mutate({ id: member.id, is_active: !member.is_active })}
                      >
                        {member.is_active ? (
                          <>
                            <UserX className="w-4 h-4 mr-2" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-4 h-4 mr-2" />
                            Activate
                          </>
                        )}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={async () => {
                          if (await confirmDialog({ title: 'Delete?', body: `Delete ${member.name}?`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                            deleteMutation.mutate(member.id);
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  {member.notes && (
                    <div className="mt-3 text-sm text-gray-600 pl-16">
                      <strong>Notes:</strong> {member.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Access Links */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200 cursor-pointer hover:shadow-lg transition"
              onClick={() => navigate(createPageUrl('WaiterInterface'))}>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-blue-600 rounded-xl flex items-center justify-center">
                <User className="w-7 h-7 text-white" />
              </div>
              <div>
                <CardTitle className="text-blue-900">Waiter Tablet</CardTitle>
                <p className="text-sm text-blue-700 mt-1">Signs in with a terminal token + staff PIN (create one under POS settings)</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-purple-600 rounded-xl flex items-center justify-center">
                <Settings className="w-7 h-7 text-white" />
              </div>
              <div>
                <CardTitle className="text-purple-900">Role Templates</CardTitle>
                <p className="text-sm text-purple-700 mt-1">5 pre-configured roles available</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

        </TabsContent>

        <TabsContent value="shifts">
          <ShiftScheduler staff={staff} vendorId={user.id} />
        </TabsContent>

        <TabsContent value="attendance">
          <AttendanceTracker vendorId={user.id} staff={staff} />
        </TabsContent>

      </Tabs>
    </div>
  );
}