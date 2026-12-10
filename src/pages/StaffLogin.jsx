import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock, User, LogIn, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';

export default function StaffLogin() {
  const { user: vendor, isAuthenticated, isLoadingAuth } = useAuth();
  const [pinCode, setPinCode] = useState('');
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Redirect to login only if auth check is done and user is not authenticated
  React.useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) {
      // Redirect to VendorDashboard after platform login, not back to StaffLogin
      // (returning to StaffLogin causes a loop if the token isn't picked up instantly)
      base44.auth.redirectToLogin(createPageUrl('VendorDashboard'));
    }
  }, [isLoadingAuth, isAuthenticated]);

  const { data: staff = [] } = useQuery({
    queryKey: ['staff-login', vendor?.id],
    queryFn: () => base44.entities.Staff.filter({ vendor_id: vendor?.id, is_active: true }),
    enabled: !!vendor?.id
  });

  const handlePinLogin = async () => {
    if (!selectedStaff || !pinCode) {
      setError('Please select a staff member and enter PIN');
      return;
    }

    if (pinCode !== selectedStaff.pin_code) {
      setError('Invalid PIN code');
      setPinCode('');
      return;
    }

    // Log the login activity
    await base44.entities.StaffActivityLog.create({
      vendor_id: vendor.id,
      staff_id: selectedStaff.id,
      staff_name: selectedStaff.name,
      action_type: 'login',
      action_description: `${selectedStaff.name} logged in via PIN`,
      device_info: navigator.userAgent
    });

    // Store staff session
    sessionStorage.setItem('staff_session', JSON.stringify({
      staff_id: selectedStaff.id,
      staff_name: selectedStaff.name,
      role: selectedStaff.role,
      permissions: selectedStaff.permissions,
      login_time: new Date().toISOString()
    }));

    // Redirect based on role
    if (selectedStaff.permissions?.access_pos) {
      navigate(createPageUrl('StandardPOS'));
    } else if (selectedStaff.permissions?.access_kitchen_display) {
      navigate(createPageUrl('KitchenDisplay'));
    } else {
      navigate(createPageUrl('VendorDashboard'));
    }
  };

  const handleStaffLogout = async () => {
    const staffSession = sessionStorage.getItem('staff_session');
    if (staffSession) {
      const session = JSON.parse(staffSession);
      await base44.entities.StaffActivityLog.create({
        vendor_id: vendor.id,
        staff_id: session.staff_id,
        staff_name: session.staff_name,
        action_type: 'logout',
        action_description: `${session.staff_name} logged out`
      });
      sessionStorage.removeItem('staff_session');
    }
  };

  if (isLoadingAuth || !vendor) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center justify-between mb-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(createPageUrl('VendorDashboard'))}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
          </div>
          <CardTitle className="text-2xl flex items-center gap-2">
            <Lock className="w-6 h-6 text-blue-600" />
            Staff Login
          </CardTitle>
          <CardDescription>
            {vendor.vendor_store_name || 'Restaurant'} - {staff.length} active staff members
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
              {error}
            </div>
          )}

          {/* Staff Selection */}
          <div className="space-y-3">
            <Label>Select Staff Member</Label>
            <div className="grid grid-cols-2 gap-3">
              {staff.map(member => (
                <button
                  key={member.id}
                  onClick={() => {
                    setSelectedStaff(member);
                    setError('');
                    setPinCode('');
                  }}
                  className={`p-4 rounded-lg border-2 transition ${
                    selectedStaff?.id === member.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex flex-col items-center gap-2">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      selectedStaff?.id === member.id ? 'bg-blue-500' : 'bg-gray-200'
                    }`}>
                      <User className={`w-6 h-6 ${
                        selectedStaff?.id === member.id ? 'text-white' : 'text-gray-600'
                      }`} />
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-sm">{member.name}</p>
                      <p className="text-xs text-gray-500 capitalize">{member.role.replace('_', ' ')}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* PIN Entry */}
          {selectedStaff && (
            <div className="space-y-3">
              <Label htmlFor="pin">Enter 4-Digit PIN</Label>
              <Input
                id="pin"
                type="password"
                maxLength={4}
                value={pinCode}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  setPinCode(value);
                  setError('');
                }}
                placeholder="••••"
                className="text-center text-2xl tracking-widest"
                autoFocus
              />
              <Button
                onClick={handlePinLogin}
                className="w-full bg-blue-600 hover:bg-blue-700"
                size="lg"
              >
                <LogIn className="w-5 h-5 mr-2" />
                Login
              </Button>
            </div>
          )}

          {staff.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              <p className="mb-2">No active staff members found</p>
              <Button
                variant="outline"
                onClick={() => navigate(createPageUrl('StaffManagement'))}
              >
                Add Staff Members
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}