import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import {
  User, MapPin, Phone, Mail, Edit2, Trash2, Plus, ShoppingBag,
  Home as HomeIcon, Briefcase, Heart, Navigation, Check, AlertCircle, ArrowLeft
} from 'lucide-react';

export default function CustomerAccount() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showAddressDialog, setShowAddressDialog] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [addressForm, setAddressForm] = useState({
    label: '',
    address: '',
    lat: null,
    lng: null,
    is_default: false
  });
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    customer_whatsapp: '',
    customer_phone: ''
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setProfileForm({
        full_name: currentUser.full_name || '',
        customer_whatsapp: currentUser.customer_whatsapp || '',
        customer_phone: currentUser.customer_phone || ''
      });
      setLoading(false);
    } catch (error) {
      console.error('Failed to load user:', error);
      base44.auth.redirectToLogin();
    }
  };

  const updateProfileMutation = useMutation({
    mutationFn: async (data) => {
      // Update our OWN User record directly. auth.updateMe silently drops
      // full_name (it "saves" then reverts), but a scoped self-update on the
      // User entity persists the name.
      await base44.entities.User.update(user.id, data);
    },
    onSuccess: (_result, variables) => {
      // Reflect the saved values immediately. Do NOT re-read auth.me() here:
      // right after updateMe it can return a cached/stale user, which would
      // clobber the field straight back to the old name — exactly the "it saves
      // then reverts" bug. invalidateQueries refreshes the rest in the
      // background; a later natural load picks up the server copy.
      setUser((u) => ({ ...(u || {}), ...variables }));
      setProfileForm((f) => ({ ...f, ...variables }));
      queryClient.invalidateQueries();
      toast.success('Profile updated successfully!');
    },
    onError: (error) => {
      toast.error('Failed to update profile: ' + error.message);
    }
  });

  const addAddressMutation = useMutation({
    mutationFn: async (newAddress) => {
      const addresses = user.customer_delivery_addresses || [];
      
      // If this is set as default, remove default from others
      let updatedAddresses = addresses;
      if (newAddress.is_default) {
        updatedAddresses = addresses.map(addr => ({ ...addr, is_default: false }));
      }
      
      // Add new address with unique ID
      const addressWithId = {
        ...newAddress,
        id: `addr_${Date.now()}`
      };
      
      updatedAddresses.push(addressWithId);
      
      await base44.auth.updateMe({
        customer_delivery_addresses: updatedAddresses
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      loadUser();
      setShowAddressDialog(false);
      setAddressForm({
        label: '',
        address: '',
        lat: null,
        lng: null,
        is_default: false
      });
      toast.success('Address added successfully!');
    },
    onError: (error) => {
      toast.error('Failed to add address: ' + error.message);
    }
  });

  const updateAddressMutation = useMutation({
    mutationFn: async ({ addressId, updatedData }) => {
      const addresses = user.customer_delivery_addresses || [];
      
      let updatedAddresses = addresses.map(addr => {
        if (addr.id === addressId) {
          return { ...addr, ...updatedData };
        }
        // If we're setting a new default, remove default from others
        if (updatedData.is_default && addr.is_default) {
          return { ...addr, is_default: false };
        }
        return addr;
      });
      
      await base44.auth.updateMe({
        customer_delivery_addresses: updatedAddresses
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      loadUser();
      setShowAddressDialog(false);
      setEditingAddress(null);
      setAddressForm({
        label: '',
        address: '',
        lat: null,
        lng: null,
        is_default: false
      });
      toast.success('Address updated successfully!');
    },
    onError: (error) => {
      toast.error('Failed to update address: ' + error.message);
    }
  });

  const deleteAddressMutation = useMutation({
    mutationFn: async (addressId) => {
      const addresses = user.customer_delivery_addresses || [];
      const updatedAddresses = addresses.filter(addr => addr.id !== addressId);
      
      await base44.auth.updateMe({
        customer_delivery_addresses: updatedAddresses
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      loadUser();
      toast.success('Address deleted successfully!');
    },
    onError: (error) => {
      toast.error('Failed to delete address: ' + error.message);
    }
  });

  const handleSaveProfile = () => {
    if (!profileForm.full_name) {
      toast.error('Please enter your name');
      return;
    }
    updateProfileMutation.mutate(profileForm);
  };

  const handleSaveAddress = () => {
    if (!addressForm.label || !addressForm.address) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (editingAddress) {
      updateAddressMutation.mutate({
        addressId: editingAddress.id,
        updatedData: addressForm
      });
    } else {
      addAddressMutation.mutate(addressForm);
    }
  };

  const handleEditAddress = (address) => {
    setEditingAddress(address);
    setAddressForm({
      label: address.label,
      address: address.address,
      lat: address.lat || null,
      lng: address.lng || null,
      is_default: address.is_default || false
    });
    setShowAddressDialog(true);
  };

  const handleDeleteAddress = async (addressId) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Are you sure you want to delete this address?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      deleteAddressMutation.mutate(addressId);
    }
  };

  const handleGetCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setAddressForm({
            ...addressForm,
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
          toast.success('Location captured! You can now save this address.');
        },
        (error) => {
          toast.error('Could not get your location. Please try again or enter manually.');
        }
      );
    } else {
      toast.error('Geolocation is not supported by your browser');
    }
  };

  const getLabelIcon = (label) => {
    const lowerLabel = label.toLowerCase();
    if (lowerLabel.includes('home')) return <HomeIcon className="w-4 h-4" />;
    if (lowerLabel.includes('work') || lowerLabel.includes('office')) return <Briefcase className="w-4 h-4" />;
    if (lowerLabel.includes('favorite') || lowerLabel.includes('favourite')) return <Heart className="w-4 h-4" />;
    return <MapPin className="w-4 h-4" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(-1)}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">My Account</h1>
              <p className="text-gray-600">Manage your profile and delivery addresses</p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => navigate(createPageUrl('CustomerOrderHistory'))}
            className="flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" />
            My Orders
          </Button>
        </div>

        {/* User Info Card */}
        <Card className="border-2 border-blue-200">
          <CardHeader>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                <span className="text-white font-bold text-2xl">
                  {user.full_name?.charAt(0).toUpperCase() || 'U'}
                </span>
              </div>
              <div>
                <CardTitle className="text-2xl">{user.full_name || 'User'}</CardTitle>
                <CardDescription className="text-base">{user.email}</CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="profile" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="profile">Profile Information</TabsTrigger>
            <TabsTrigger value="addresses">Delivery Addresses</TabsTrigger>
          </TabsList>

          {/* Profile Tab */}
          <TabsContent value="profile" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Update your personal details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="full_name">Full Name *</Label>
                  <Input
                    id="full_name"
                    value={profileForm.full_name}
                    onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    placeholder="John Doe"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    value={user.email}
                    disabled
                    className="bg-gray-100"
                  />
                  <p className="text-xs text-gray-500">Email cannot be changed</p>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="customer_whatsapp">
                      WhatsApp Number
                      <span className="text-xs text-gray-500 ml-2">(with country code)</span>
                    </Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                      <Input
                        id="customer_whatsapp"
                        value={profileForm.customer_whatsapp}
                        onChange={(e) => setProfileForm({ ...profileForm, customer_whatsapp: e.target.value })}
                        placeholder="+92 300 1234567"
                        className="pl-10"
                      />
                    </div>
                    <p className="text-xs text-gray-500">
                      This will be used for order confirmations
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="customer_phone">Phone Number</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                      <Input
                        id="customer_phone"
                        value={profileForm.customer_phone}
                        onChange={(e) => setProfileForm({ ...profileForm, customer_phone: e.target.value })}
                        placeholder="+92 300 1234567"
                        className="pl-10"
                      />
                    </div>
                  </div>
                </div>

                <Button 
                  onClick={handleSaveProfile}
                  disabled={updateProfileMutation.isPending}
                  className="w-full"
                >
                  {updateProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Addresses Tab */}
          <TabsContent value="addresses" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Saved Addresses</CardTitle>
                    <CardDescription>
                      Manage your delivery addresses for faster checkout
                    </CardDescription>
                  </div>
                  <Button
                    onClick={() => {
                      setEditingAddress(null);
                      setAddressForm({
                        label: '',
                        address: '',
                        lat: null,
                        lng: null,
                        is_default: false
                      });
                      setShowAddressDialog(true);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add Address
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {!user.customer_delivery_addresses || user.customer_delivery_addresses.length === 0 ? (
                  <div className="text-center py-12">
                    <MapPin className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                    <p className="text-gray-500 mb-4">No saved addresses yet</p>
                    <Button
                      onClick={() => {
                        setEditingAddress(null);
                        setAddressForm({
                          label: '',
                          address: '',
                          lat: null,
                          lng: null,
                          is_default: false
                        });
                        setShowAddressDialog(true);
                      }}
                      variant="outline"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Your First Address
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {user.customer_delivery_addresses.map((address) => (
                      <Card key={address.id} className={address.is_default ? 'border-2 border-blue-500' : ''}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                {getLabelIcon(address.label)}
                                <h3 className="font-semibold text-lg">{address.label}</h3>
                                {address.is_default && (
                                  <Badge className="bg-blue-500">Default</Badge>
                                )}
                              </div>
                              <p className="text-gray-600 text-sm mb-2">{address.address}</p>
                              {address.lat && address.lng && (
                                <div className="flex items-center gap-2 text-xs text-gray-500">
                                  <Navigation className="w-3 h-3" />
                                  <span>GPS: {address.lat.toFixed(6)}, {address.lng.toFixed(6)}</span>
                                </div>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleEditAddress(address)}
                              >
                                <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteAddress(address.id)}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Info Cards */}
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="bg-blue-50 border-blue-200">
            <CardHeader>
              <CardTitle className="text-blue-900 text-base">💡 Quick Tip</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-blue-800">
                Save your WhatsApp number and delivery addresses to skip entering them every time you order!
              </p>
            </CardContent>
          </Card>

          <Card className="bg-green-50 border-green-200">
            <CardHeader>
              <CardTitle className="text-green-900 text-base">🗺️ Location Tips</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-green-800">
                Enable GPS location when adding addresses for more accurate deliveries and better route tracking.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add/Edit Address Dialog */}
      <Dialog open={showAddressDialog} onOpenChange={setShowAddressDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingAddress ? 'Edit Address' : 'Add New Address'}
            </DialogTitle>
            <DialogDescription>
              {editingAddress ? 'Update your delivery address' : 'Add a new delivery address'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="address_label">
                Address Label *
                <span className="text-xs text-gray-500 ml-2">(e.g., Home, Office, Work)</span>
              </Label>
              <Input
                id="address_label"
                value={addressForm.label}
                onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                placeholder="Home"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="address_text">Complete Address *</Label>
              <Textarea
                id="address_text"
                value={addressForm.address}
                onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                placeholder="Enter complete address with building/apartment number, street name, and landmarks"
                rows={4}
              />
            </div>

            <div className="space-y-2">
              <Label>GPS Location (Optional)</Label>
              <Button
                variant="outline"
                className="w-full"
                onClick={handleGetCurrentLocation}
                type="button"
              >
                <Navigation className="w-4 h-4 mr-2" />
                {addressForm.lat && addressForm.lng ? 'Update Location' : 'Get Current Location'}
              </Button>
              {addressForm.lat && addressForm.lng && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" />
                  <span className="text-sm text-green-800">
                    Location captured: {addressForm.lat.toFixed(6)}, {addressForm.lng.toFixed(6)}
                  </span>
                </div>
              )}
              <p className="text-xs text-gray-500">
                GPS location helps restaurants find you more accurately
              </p>
            </div>

            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <Label htmlFor="is_default" className="text-base font-semibold">
                  Set as Default Address
                </Label>
                <p className="text-xs text-gray-600">
                  This address will be pre-selected during checkout
                </p>
              </div>
              <Switch
                id="is_default"
                checked={addressForm.is_default}
                onCheckedChange={(checked) => setAddressForm({ ...addressForm, is_default: checked })}
              />
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowAddressDialog(false);
                  setEditingAddress(null);
                  setAddressForm({
                    label: '',
                    address: '',
                    lat: null,
                    lng: null,
                    is_default: false
                  });
                }}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={handleSaveAddress}
                disabled={addAddressMutation.isPending || updateAddressMutation.isPending}
              >
                {addAddressMutation.isPending || updateAddressMutation.isPending
                  ? 'Saving...'
                  : editingAddress
                  ? 'Update Address'
                  : 'Add Address'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}