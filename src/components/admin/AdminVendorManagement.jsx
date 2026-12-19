import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue } from '@/lib/revenue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { createPageUrl } from '@/utils';
import { planSelectOptions, packageDisplayName } from '@/lib/planOptions';
import { normalizePackage } from '@/lib/packageTier';
import { getPlanByTier } from '@/lib/vendorNav';
import { formatPKR } from '@/lib/plans';
import {
  Store, Search, Eye, EyeOff, MessageCircle, Mail, Phone,
  CheckCircle, XCircle, Loader2, Filter, DollarSign, ShoppingBag, AlertCircle, Clock, Plus, BarChart3, Trash2,
  Pencil, ExternalLink, Hand, MapPin, LayoutDashboard, Copy, Package as PackageIcon
} from 'lucide-react';
import { toast } from 'sonner';
import LinkVisitAnalytics from '@/components/admin/LinkVisitAnalytics';
import ListingHoursEditor from '@/components/admin/ListingHoursEditor';
import CloneVendorDialog from '@/components/admin/CloneVendorDialog';
import VendorPackageDialog from '@/components/admin/VendorPackageDialog';

export default function AdminVendorManagement() {
  const [searchQuery, setSearchQuery] = useState('');
  const [packageFilter, setPackageFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [editingVendor, setEditingVendor] = useState(null);
  const [showPackageDialog, setShowPackageDialog] = useState(false);
  const [packageVendor, setPackageVendor] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    payment_status: 'pending',
    payment_method: 'bank_transfer',
    payment_reference: '',
    payment_amount: 0,
    payment_notes: ''
  });
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deletingVendor, setDeletingVendor] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDisclosureDialog, setShowDisclosureDialog] = useState(false);
  const [disclosureVendor, setDisclosureVendor] = useState(null);
  const [disclosurePercent, setDisclosurePercent] = useState(100);
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const aioPlan = getPlanByTier('all_in_one');
  const [templates, setTemplates] = useState([
    {
      id: 'payment_request',
      name: 'Payment Request (Trial)',
      message: `Hello {vendor_name}! 👋\n\nWe noticed you're on our trial period for the *{package_name}* package.\n\nTo continue enjoying our services, please make your payment:\n\n📋 *Package:* {package_name}\n💰 *Amount:* Please confirm with us\n\n*Payment Methods:*\n🏦 *Interac e-Transfer*\n💳 *SadaPay*\n💳 *NayaPay*\n\nPlease share payment proof after transfer.\n\nThank you for choosing us! 🙏`
    },
    {
      id: 'upgrade_successful',
      name: 'Upgrade Successful',
      message: `Hi {vendor_name}! 🎉\n\n*Congratulations!* Your upgrade to *{package_name}* package has been completed successfully!\n\n✅ Your new features are now active\n✅ Subscription valid until: {expiry_date}\n\nEnjoy your enhanced features and thank you for choosing us! 🚀`
    },
    {
      id: 'upgrade_to_all_in_one',
      name: 'Upgrade to All-in-One',
      message: `Hi {vendor_name}! ⭐\n\nUpgrade to *All-in-One* and unlock:\n\n✨ Design Studio - Customize your menu\n📦 Unlimited Products\n🚀 Order Management System\n📱 PWA Mobile App\n🍽️ POS, Kitchen Display & Delivery Management\n\nSpecial Offer: *Save on yearly billing!*\n\n💰 Billed monthly: ${formatPKR(aioPlan?.monthlyBillingPrice ?? aioPlan?.priceMonthly)}/mo\n💰 Billed yearly: ${formatPKR(aioPlan?.annualTotal)}/yr (≈ ${formatPKR(aioPlan?.annualTotal ? aioPlan.annualTotal / 12 : null)}/mo)\n\nUpgrade now and take your business to the next level! 🎯`
    },
    {
      id: 'renewal',
      name: 'Renewal Reminder',
      message: `Hi {vendor_name},\n\nThis is a reminder that your subscription is due for renewal.\n\nPlease make the payment to continue enjoying our services.\n\nThank you!`
    },
    {
      id: 'cancellation',
      name: 'Cancellation Notice',
      message: `Hi {vendor_name},\n\nWe noticed your subscription has been cancelled.\n\nIf you'd like to reactivate, please contact us.\n\nThank you!`
    },
    {
      id: 'upgrade',
      name: 'Upgrade Offer',
      message: `Hi {vendor_name},\n\nWe have exciting All-in-One features that could help grow your business!\n\nWould you like to learn more about upgrading?\n\nThank you!`
    },
    {
      id: 'disabled',
      name: 'Account Disabled',
      message: `Hi {vendor_name},\n\nYour account has been temporarily disabled.\n\nPlease contact support for more information.\n\nThank you!`
    },
    {
      id: 'enabled',
      name: 'Account Enabled',
      message: `Hi {vendor_name},\n\nGreat news! Your account has been re-enabled.\n\nYou can now access all features again.\n\nThank you!`
    },
    {
      id: 'payment_approved',
      name: 'Payment Approved',
      message: `Hi {vendor_name}! ✅\n\n*Great news!* Your payment has been approved and verified.\n\n✅ Amount: Rs {amount}\n✅ Package: {package_name}\n✅ Valid until: {expiry_date}\n\nYour subscription is now active. Thank you for your payment! 🙏`
    },
    {
      id: 'welcome',
      name: 'Welcome New Vendor',
      message: `Welcome to our platform, {vendor_name}! 🎉\n\nThank you for joining us. We're excited to have you on board!\n\nYour trial period has started. Explore all features and let us know if you need any help.\n\nHappy selling! 🚀`
    }
  ]);
  const [newTemplate, setNewTemplate] = useState({ name: '', message: '' });
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [showListingDialog, setShowListingDialog] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [listingForm, setListingForm] = useState({
    vendor_store_name: '', vendor_phone: '', vendor_whatsapp: '', vendor_email: '',
    vendor_currency: 'USD', vendor_description: '', vendor_slug: '', address: '',
    subscription_package: 'standard'
  });
  const [deletingListing, setDeletingListing] = useState(null);
  // { vendor_id, name } of the restaurant being duplicated.
  const [cloningSource, setCloningSource] = useState(null);

  const queryClient = useQueryClient();

  // Fetch all vendors (non-admin users)
  const { data: vendors = [], isLoading } = useQuery({
    queryKey: ['admin-all-vendors', paymentFilter, packageFilter],
    queryFn: async () => {
      const query = { role: 'user' };
      if (packageFilter !== 'all' && packageFilter !== 'standard') {
        query.subscription_package = packageFilter;
      }
      const users = await base44.entities.User.filter(query, '-created_date', 500);
      return users;
    },
  });

  // Fetch orders for revenue calculation
  const { data: orders = [] } = useQuery({
    queryKey: ['admin-vendor-orders'],
    queryFn: () => base44.entities.Order.list('-created_date', 1000),
  });

  // Fetch unclaimed admin-created listings
  const { data: unclaimedListings = [], isLoading: loadingUnclaimed } = useQuery({
    queryKey: ['admin-unclaimed-listings'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ claim_status: 'unclaimed' }, '-created_date', 200),
  });

  // Toggle vendor active status
  const toggleVendorMutation = useMutation({
    mutationFn: async ({ vendorId, isActive }) => {
      await base44.entities.User.update(vendorId, {
        is_disabled: !isActive
      });
      // Also update public profile
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
      if (profiles.length > 0) {
        await base44.entities.PublicVendorProfile.update(profiles[0].id, {
          is_disabled: !isActive
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] });
    }
  });

  // Helper functions for trial period
  const isInTrialPeriod = (vendor) => {
    if (!vendor.created_date) return false;
    const createdDate = new Date(vendor.created_date);
    const trialEndDate = new Date(createdDate);
    trialEndDate.setDate(trialEndDate.getDate() + 10); // 7 days trial + 3 days grace
    return new Date() <= trialEndDate;
  };

  const getTrialDaysRemaining = (vendor) => {
    if (!vendor.created_date) return 0;
    const createdDate = new Date(vendor.created_date);
    const trialEndDate = new Date(createdDate);
    trialEndDate.setDate(trialEndDate.getDate() + 10);
    const daysRemaining = Math.ceil((trialEndDate - new Date()) / (1000 * 60 * 60 * 24));
    return Math.max(0, daysRemaining);
  };

  // Filter vendors
  const filteredVendors = vendors.filter(vendor => {
    const matchesSearch = 
      vendor.vendor_store_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      vendor.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      vendor.full_name?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesPackage = packageFilter === 'all' ||
      (packageFilter === 'standard' ? (!vendor.subscription_package || vendor.subscription_package === 'standard') : vendor.subscription_package === packageFilter);
    
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'active' && !vendor.is_disabled) ||
      (statusFilter === 'disabled' && vendor.is_disabled);

    const matchesPayment = paymentFilter === 'all' ||
      (paymentFilter === 'trial' && isInTrialPeriod(vendor) && vendor.subscription_package !== 'standard') ||
      (paymentFilter === 'pending_payment' && vendor.payment_status === 'pending' && vendor.subscription_package !== 'standard') ||
      (paymentFilter === 'verified' && vendor.payment_status === 'verified');

    return matchesSearch && matchesPackage && matchesStatus && matchesPayment;
  });

  // Calculate vendor stats
  const getVendorStats = (vendorId) => {
    const vendorOrders = (orders ?? []).filter(o => o?.vendor_id === vendorId);
    const totalRevenue = computeRevenue(vendorOrders).net;
    const totalOrders = vendorOrders.length;
    return { totalRevenue, totalOrders };
  };

  // WhatsApp message templates
  const sendWhatsAppMessage = (phone, templateId, vendorName, packageName, vendor) => {
    const template = templates.find(t => t.id === templateId);
    if (!template) return;

    const expiryDate = vendor?.subscription_expires 
      ? new Date(vendor.subscription_expires).toLocaleDateString()
      : 'N/A';
    const amount = vendor?.payment_amount || 'N/A';

    let message = template.message
      .replace(/{vendor_name}/g, vendorName || 'Vendor')
      .replace(/{package_name}/g, packageName?.toUpperCase() || 'STANDARD')
      .replace(/{expiry_date}/g, expiryDate)
      .replace(/{amount}/g, amount);
    
    const cleanPhone = phone?.replace(/[^0-9]/g, '');
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleSaveTemplate = () => {
    if (editingTemplate) {
      setTemplates(templates.map(t => 
        t.id === editingTemplate.id ? { ...editingTemplate } : t
      ));
      setEditingTemplate(null);
    } else if (newTemplate.name && newTemplate.message) {
      const newId = `custom_${Date.now()}`;
      setTemplates([...templates, { id: newId, ...newTemplate }]);
      setNewTemplate({ name: '', message: '' });
    }
    toast.success('Template saved successfully!');
  };

  const handleDeleteTemplate = (templateId) => {
    if (templateId.startsWith('custom_')) {
      setTemplates(templates.filter(t => t.id !== templateId));
      toast.success('Template deleted!');
    } else {
      toast.error('Cannot delete built-in templates');
    }
  };

  const handleDeleteVendor = async () => {
    if (!deletingVendor) return;
    setIsDeleting(true);
    try {
      // Delete related data
      const [profiles, orders, categories, menuItems] = await Promise.all([
        base44.entities.PublicVendorProfile.filter({ vendor_id: deletingVendor.id }),
        base44.entities.Order.filter({ vendor_id: deletingVendor.id }),
        base44.entities.Category.filter({ vendor_id: deletingVendor.id }),
        base44.entities.MenuItem.filter({ vendor_id: deletingVendor.id }),
      ]);

      await Promise.all([
        ...profiles.map(p => base44.entities.PublicVendorProfile.delete(p.id)),
        ...orders.map(o => base44.entities.Order.delete(o.id)),
        ...categories.map(c => base44.entities.Category.delete(c.id)),
        ...menuItems.map(m => base44.entities.MenuItem.delete(m.id)),
      ]);

      // Finally delete the user account
      await base44.entities.User.delete(deletingVendor.id);

      queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] });
      setShowDeleteDialog(false);
      setDeletingVendor(null);
      setDeleteConfirmText('');
      toast.success(`✅ ${deletingVendor.vendor_store_name || deletingVendor.full_name} has been permanently deleted.`);
    } catch (error) {
      toast.error('Failed to delete vendor: ' + error.message);
    }
    setIsDeleting(false);
  };

  const handleOpenDisclosureDialog = (vendor) => {
    setDisclosureVendor(vendor);
    setDisclosurePercent(vendor.sale_disclosure_percent ?? 100);
    setShowDisclosureDialog(true);
  };

  const handleSaveDisclosure = async () => {
    if (!disclosureVendor) return;
    const enabled = disclosurePercent < 100;
    await base44.entities.User.update(disclosureVendor.id, {
      sale_disclosure_enabled: enabled,
      sale_disclosure_percent: parseFloat(disclosurePercent)
    });
    queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] });
    setShowDisclosureDialog(false);
    toast.success(enabled ? `Sale disclosure set to ${disclosurePercent}% for ${disclosureVendor.vendor_store_name}` : 'Sale disclosure disabled');
  };

  const handleOpenPaymentDialog = (vendor) => {
    setEditingVendor(vendor);
    setPaymentForm({
      payment_status: vendor.payment_status || 'pending',
      payment_method: vendor.payment_method || 'bank_transfer',
      payment_reference: vendor.payment_reference || '',
      payment_amount: vendor.payment_amount || 0,
      payment_notes: vendor.payment_notes || ''
    });
    setShowPaymentDialog(true);
  };

  const handleVerifyPayment = async () => {
    if (!editingVendor) return;

    try {
      const subscriptionExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days from now

      await base44.entities.User.update(editingVendor.id, {
        payment_status: 'verified',
        payment_method: paymentForm.payment_method,
        payment_reference: paymentForm.payment_reference,
        payment_amount: paymentForm.payment_amount,
        payment_notes: paymentForm.payment_notes,
        payment_verified_date: new Date().toISOString(),
        subscription_expires: subscriptionExpires
      });

      queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] });
      setShowPaymentDialog(false);
      setEditingVendor(null);
      toast.success('✅ Payment verified and subscription activated for 30 days!');
    } catch (error) {
      toast.error('Failed to verify payment: ' + error.message);
    }
  };

  // ---- Unclaimed listing management ----
  const handleOpenListingEdit = (profile) => {
    setEditingListing(profile);
    setListingForm({
      vendor_store_name: profile.vendor_store_name || '',
      vendor_phone: profile.vendor_phone || '',
      vendor_whatsapp: profile.vendor_whatsapp || '',
      vendor_email: profile.vendor_email || '',
      vendor_currency: profile.vendor_currency || 'USD',
      vendor_description: profile.vendor_description || '',
      vendor_slug: profile.vendor_slug || '',
      address: profile.vendor_location?.address || '',
      vendor_timezone: profile.vendor_timezone || 'UTC',
      vendor_operating_hours: profile.vendor_operating_hours || {},
      subscription_package: profile.subscription_package || 'standard'
    });
    setShowListingDialog(true);
  };

  // After a clone: refresh both lists, then open the new listing's editor so the
  // admin can enter the address, timezone and hours right away.
  const handleVendorCloned = (result) => {
    queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] });
    queryClient.invalidateQueries({ queryKey: ['admin-unclaimed-listings'] });
    queryClient.invalidateQueries({ queryKey: ['admin-created-restaurants'] });
    setCloningSource(null);
    if (result?.profile) handleOpenListingEdit(result.profile);
  };

  const handleSaveListing = async () => {
    if (!editingListing) return;
    try {
      await base44.entities.PublicVendorProfile.update(editingListing.id, {
        vendor_store_name: listingForm.vendor_store_name,
        vendor_phone: listingForm.vendor_phone,
        vendor_whatsapp: listingForm.vendor_whatsapp,
        vendor_email: listingForm.vendor_email,
        vendor_currency: listingForm.vendor_currency,
        vendor_description: listingForm.vendor_description,
        vendor_slug: listingForm.vendor_slug || slugifyListing(listingForm.vendor_store_name),
        subscription_package: listingForm.subscription_package,
        vendor_timezone: listingForm.vendor_timezone,
        vendor_operating_hours: listingForm.vendor_operating_hours || {},
        vendor_location: { ...(editingListing.vendor_location || {}), address: listingForm.address }
      });
      queryClient.invalidateQueries({ queryKey: ['admin-unclaimed-listings'] });
      setShowListingDialog(false);
      setEditingListing(null);
      toast.success('✅ Listing updated');
    } catch (error) {
      toast.error('Failed to update listing: ' + error.message);
    }
  };

  const handleDeleteListing = async () => {
    if (!deletingListing) return;
    try {
      const vid = deletingListing.vendor_id || deletingListing.id;
      const [cats, items] = await Promise.all([
        base44.entities.Category.filter({ vendor_id: vid }),
        base44.entities.MenuItem.filter({ vendor_id: vid })
      ]);
      await Promise.all([
        ...cats.map(c => base44.entities.Category.delete(c.id)),
        ...items.map(m => base44.entities.MenuItem.delete(m.id))
      ]);
      await base44.entities.PublicVendorProfile.delete(deletingListing.id);
      queryClient.invalidateQueries({ queryKey: ['admin-unclaimed-listings'] });
      toast.success(`✅ ${deletingListing.vendor_store_name} listing deleted`);
      setDeletingListing(null);
    } catch (error) {
      toast.error('Failed to delete listing: ' + error.message);
    }
  };

  const slugifyListing = (name) =>
    (name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Access any vendor's dashboard as that vendor (admin view-as mode)
  const handleAccessDashboard = (vendor) => {
    localStorage.setItem('admin_viewing_as', vendor.id);
    localStorage.setItem('admin_viewing_as_name', vendor.vendor_store_name || vendor.full_name || 'Vendor');
    localStorage.removeItem('admin_viewing_unclaimed_profile');
    window.location.href = createPageUrl('VendorDashboard');
  };

  // Access an unclaimed listing's dashboard (no User record — uses the PublicVendorProfile)
  const handleAccessListingDashboard = (profile) => {
    localStorage.setItem('admin_viewing_as', profile.vendor_id);
    localStorage.setItem('admin_viewing_as_name', profile.vendor_store_name || 'Unclaimed Listing');
    localStorage.setItem('admin_viewing_unclaimed_profile', profile.id);
    window.location.href = createPageUrl('VendorDashboard');
  };

  // Stats
  const activeVendors = vendors.filter(v => !v.is_disabled).length;
  const disabledVendors = vendors.filter(v => v.is_disabled).length;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Template Management Button */}
      <Card className="bg-gradient-to-r from-green-50 to-blue-50 border-green-200">
        <CardContent className="pt-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-green-600" />
                WhatsApp Message Templates
              </h3>
              <p className="text-sm text-gray-600">
                {templates.length} templates available - Manage pre-built and custom messages
              </p>
            </div>
            <Button
              onClick={() => setShowTemplateDialog(true)}
              className="bg-green-600 hover:bg-green-700"
            >
              <MessageCircle className="w-4 h-4 mr-2" />
              Manage Templates
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-blue-50 border-blue-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Store className="w-8 h-8 text-blue-600" />
              <div>
                <p className="text-2xl font-bold text-blue-700">{vendors.length}</p>
                <p className="text-sm text-blue-600">Total Vendors</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-green-50 border-green-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-8 h-8 text-green-600" />
              <div>
                <p className="text-2xl font-bold text-green-700">{activeVendors}</p>
                <p className="text-sm text-green-600">Active</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-red-50 border-red-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <XCircle className="w-8 h-8 text-red-600" />
              <div>
                <p className="text-2xl font-bold text-red-700">{disabledVendors}</p>
                <p className="text-sm text-red-600">Disabled</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-purple-50 border-purple-200">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Store className="w-8 h-8 text-purple-600" />
              <div>
                <p className="text-2xl font-bold text-purple-700">{vendors.filter(v => normalizePackage(v.subscription_package) === 'all_in_one').length}</p>
                <p className="text-sm text-purple-600">All-in-One</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search vendors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={packageFilter} onValueChange={setPackageFilter}>
              <SelectTrigger className="w-full md:w-40">
                <SelectValue placeholder="Package" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Packages</SelectItem>
                {planSelectOptions().map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-40">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={paymentFilter} onValueChange={setPaymentFilter}>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Payment Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Payments</SelectItem>
                <SelectItem value="trial">🎁 On Trial</SelectItem>
                <SelectItem value="pending_payment">⏳ Pending Payment</SelectItem>
                <SelectItem value="verified">✓ Verified</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Vendors List */}
      <div className="space-y-4">
        {filteredVendors.map(vendor => {
          const stats = getVendorStats(vendor.id);
          
          return (
            <Card key={vendor.id} className={vendor.is_disabled ? 'opacity-60 bg-gray-50' : ''}>
              <CardContent className="pt-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {vendor.vendor_logo_url ? (
                      <img
                        src={vendor.vendor_logo_url}
                        alt={vendor.vendor_store_name}
                        className="w-14 h-14 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="w-14 h-14 bg-gray-200 rounded-lg flex items-center justify-center">
                        <Store className="w-7 h-7 text-gray-400" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-lg">{vendor.vendor_store_name || vendor.full_name}</h3>
                        <Badge className={
                          normalizePackage(vendor.subscription_package) === 'all_in_one' ? 'bg-purple-500' :
                          normalizePackage(vendor.subscription_package) === 'standard' ? 'bg-blue-500' :
                          'bg-gray-500'
                        }>
                          {packageDisplayName(vendor.subscription_package)}
                        </Badge>

                        {/* Payment Status Badge */}
                        {vendor.subscription_package !== 'standard' && (
                          <Badge className={
                            vendor.payment_status === 'verified' ? 'bg-green-500' :
                            vendor.payment_status === 'pending' ? 'bg-yellow-500' :
                            'bg-red-500'
                          }>
                            {vendor.payment_status === 'verified' ? '✓ Paid' :
                             vendor.payment_status === 'pending' ? '⏳ Payment Pending' :
                             '💳 Payment Required'}
                          </Badge>
                        )}

                        {/* Trial Badge */}
                        {isInTrialPeriod(vendor) && vendor.subscription_package !== 'standard' && (
                          <Badge variant="outline" className="border-orange-500 text-orange-600">
                            🎁 Trial: {getTrialDaysRemaining(vendor)} days left
                          </Badge>
                        )}
                        {vendor.is_disabled ? (
                          <Badge className="bg-red-500">Disabled</Badge>
                        ) : (
                          <Badge className="bg-green-500">Active</Badge>
                        )}
                      </div>
                      <p className="text-sm text-gray-600">{vendor.email}</p>
                      <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                        {vendor.vendor_phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {vendor.vendor_phone}
                          </span>
                        )}
                        {vendor.vendor_whatsapp && (
                          <span className="flex items-center gap-1">
                            <MessageCircle className="w-3 h-3" />
                            {vendor.vendor_whatsapp}
                          </span>
                        )}
                      </div>

                      {/* Payment Info */}
                      {vendor.payment_method && vendor.subscription_package !== 'standard' && (
                        <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-200">
                          <p className="text-xs font-semibold text-blue-900">💳 Payment Details:</p>
                          <p className="text-xs text-blue-700">Method: {vendor.payment_method}</p>
                          {vendor.payment_reference && <p className="text-xs text-blue-700">Ref: {vendor.payment_reference}</p>}
                          {vendor.payment_amount > 0 && <p className="text-xs text-blue-700">Amount: Rs {vendor.payment_amount}</p>}
                          {vendor.payment_verified_date && (
                            <p className="text-xs text-green-700">✓ Verified: {new Date(vendor.payment_verified_date).toLocaleDateString()}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-start gap-4">
                    {/* Stats */}
                    <div className="flex gap-4 text-center md:pt-2">
                      <div>
                        <p className="text-lg font-bold text-blue-600">{stats.totalOrders}</p>
                        <p className="text-xs text-gray-500">Orders</p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-green-600">
                          {vendor.vendor_currency || 'PKR'} {stats.totalRevenue.toLocaleString()}
                        </p>
                        <p className="text-xs text-gray-500">Revenue</p>
                      </div>
                    </div>

                    {/* Actions — stacked vertically (one column) */}
                    <div className="flex flex-col gap-2 w-full md:w-auto">
                      <Button
                        size="sm"
                        className="bg-indigo-600 hover:bg-indigo-700"
                        onClick={() => handleAccessDashboard(vendor)}
                      >
                        <LayoutDashboard className="w-4 h-4 mr-2" />
                        Access Dashboard
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCloningSource({
                          vendor_id: vendor.id,
                          name: vendor.vendor_store_name || vendor.full_name,
                        })}
                      >
                        <Copy className="w-4 h-4 mr-2" />
                        Clone
                      </Button>
                      {/* Contact for Payment - Trial vendors */}
                      {isInTrialPeriod(vendor) && vendor.subscription_package !== 'standard' && vendor.payment_status !== 'verified' && (
                        <Button
                          size="sm"
                          onClick={() => sendWhatsAppMessage(
                            vendor.vendor_whatsapp || vendor.vendor_phone,
                            'payment_request',
                            vendor.vendor_store_name || vendor.full_name,
                            vendor.subscription_package
                          )}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          <MessageCircle className="w-4 h-4 mr-2" />
                          Request Payment
                        </Button>
                      )}

                      {/* Payment Verification - for paid packages */}
                      {vendor.subscription_package !== 'standard' && (
                        <Button
                          size="sm"
                          variant={vendor.payment_status === 'verified' ? 'outline' : 'default'}
                          onClick={() => handleOpenPaymentDialog(vendor)}
                          className={vendor.payment_status === 'pending' || !vendor.payment_status ? 'bg-orange-600 hover:bg-orange-700' : ''}
                        >
                          <DollarSign className="w-4 h-4 mr-2" />
                          {vendor.payment_status === 'verified' ? 'View Payment' : 'Verify Payment'}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setPackageVendor(vendor); setShowPackageDialog(true); }}
                      >
                        <PackageIcon className="w-4 h-4 mr-2" />
                        Package
                      </Button>

                      <Button
                        size="sm"
                        variant={vendor.is_disabled ? 'default' : 'outline'}
                        onClick={() => toggleVendorMutation.mutate({
                          vendorId: vendor.id,
                          isActive: vendor.is_disabled
                        })}
                        className={vendor.is_disabled ? 'bg-green-600 hover:bg-green-700' : 'text-red-600 border-red-300'}
                        disabled={toggleVendorMutation.isPending}
                      >
                        {vendor.is_disabled ? (
                          <>
                            <Eye className="w-4 h-4 mr-1" />
                            Enable
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-4 h-4 mr-1" />
                            Disable
                          </>
                        )}
                      </Button>

                      {/* Sale Disclosure Button */}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenDisclosureDialog(vendor)}
                        className={vendor.sale_disclosure_enabled ? 'border-red-400 text-red-600' : 'border-gray-300'}
                        title="Sale Disclosure Settings"
                      >
                        <BarChart3 className="w-4 h-4 mr-1" />
                        {vendor.sale_disclosure_enabled ? `${vendor.sale_disclosure_percent}%` : 'Disclosure'}
                      </Button>

                      {/* Delete Vendor Button */}
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600 border-red-300 hover:bg-red-50"
                        onClick={() => {
                          setDeletingVendor(vendor);
                          setDeleteConfirmText('');
                          setShowDeleteDialog(true);
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>

                      {/* WhatsApp Dropdown */}
                      <Select
                        onValueChange={(templateId) => sendWhatsAppMessage(
                          vendor.vendor_whatsapp || vendor.vendor_phone,
                          templateId,
                          vendor.vendor_store_name || vendor.full_name,
                          vendor.subscription_package,
                          vendor
                        )}
                      >
                        <SelectTrigger className="w-[140px]">
                          <MessageCircle className="w-4 h-4 mr-2 text-green-600" />
                          <span>Message</span>
                        </SelectTrigger>
                        <SelectContent>
                          {templates.map(template => (
                            <SelectItem key={template.id} value={template.id}>
                              {template.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {filteredVendors.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Store className="w-16 h-16 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-600">No vendors found</p>
          </CardContent>
        </Card>
      )}

      {/* Link Visit Analytics */}
      <div className="pt-2">
        <LinkVisitAnalytics />
      </div>

      {/* Unclaimed Admin-Created Listings */}
      <div className="pt-2">
        <div className="flex items-center gap-2 mb-3">
          <Hand className="w-5 h-5 text-amber-500" />
          <h3 className="font-semibold text-lg">Unclaimed Listings ({unclaimedListings.length})</h3>
          <p className="text-sm text-gray-500 hidden sm:block">— admin-created restaurants awaiting owner claim</p>
        </div>

        {loadingUnclaimed ? (
          <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
        ) : unclaimedListings.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-gray-400 text-sm">No unclaimed listings</CardContent></Card>
        ) : (
          <div className="space-y-3">
            {unclaimedListings.map(profile => (
              <Card key={profile.id} className="bg-amber-50/40 border-amber-200">
                <CardContent className="pt-4">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {profile.vendor_logo_url ? (
                        <img src={profile.vendor_logo_url} alt={profile.vendor_store_name} className="w-12 h-12 rounded-lg object-cover" />
                      ) : (
                        <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                          <Store className="w-6 h-6 text-amber-500" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="font-semibold">{profile.vendor_store_name || 'Unnamed'}</h3>
                          <Badge className="bg-amber-500">Unclaimed</Badge>
                          <Badge variant="outline" className="border-amber-400 text-amber-600">
                            {(profile.subscription_package || 'standard').replace('_', ' ').toUpperCase()}
                          </Badge>
                          {profile.is_preview_mode && <Badge variant="outline" className="border-indigo-400 text-indigo-600">Preview</Badge>}
                        </div>
                        <p className="text-sm text-gray-600">{profile.vendor_description?.substring(0, 90) || 'No description'}</p>
                        <div className="flex items-center gap-4 mt-1 text-sm text-gray-500 flex-wrap">
                          {profile.vendor_phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{profile.vendor_phone}</span>}
                          {profile.vendor_whatsapp && <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3" />{profile.vendor_whatsapp}</span>}
                          {profile.vendor_location?.address && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{profile.vendor_location.address}</span>}
                        </div>
                      </div>
                    </div>

                    {/* Actions — stacked vertically */}
                    <div className="flex flex-col gap-2 w-full md:w-44">
                      <Button size="sm" className="w-full bg-indigo-600 hover:bg-indigo-700" onClick={() => handleAccessListingDashboard(profile)}>
                        <LayoutDashboard className="w-4 h-4 mr-2" /> Access Dashboard
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleOpenListingEdit(profile)} className="w-full">
                        <Pencil className="w-4 h-4 mr-2" /> Edit Details
                      </Button>
                      <Button size="sm" variant="outline" className="w-full" onClick={() => setCloningSource({
                        vendor_id: profile.vendor_id,
                        name: profile.vendor_store_name,
                      })}>
                        <Copy className="w-4 h-4 mr-2" /> Clone
                      </Button>
                      <a href={`${window.location.origin}/WebMenu?slug=${profile.vendor_slug}`} target="_blank" rel="noopener noreferrer" className="w-full">
                        <Button size="sm" variant="outline" className="w-full">
                          <ExternalLink className="w-4 h-4 mr-2" /> Preview Menu
                        </Button>
                      </a>
                      <Button size="sm" variant="outline" className="w-full" onClick={async () => {
                        try {
                          const creds = await base44.entities.VendorPaymentCredentials.filter({ vendor_id: profile.vendor_id });
                          const tk = creds[0]?.claim_token;
                          if (!tk) { alert('No claim token found for this listing.'); return; }
                          window.open(`${window.location.origin}/ClaimRestaurant?token=${tk}`, '_blank', 'noopener');
                        } catch (e) { alert('Could not load claim link: ' + (e.message || e)); }
                      }}>
                        <Hand className="w-4 h-4 mr-2" /> Claim Link
                      </Button>
                      <Button size="sm" variant="outline" className="w-full text-red-600 border-red-300 hover:bg-red-50" onClick={() => setDeletingListing(profile)}>
                        <Trash2 className="w-4 h-4 mr-2" /> Delete Listing
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Delete Vendor Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="w-5 h-5" />
              Delete Restaurant
            </DialogTitle>
            <DialogDescription>
              This will permanently delete <strong>{deletingVendor?.vendor_store_name || deletingVendor?.full_name}</strong> and all associated data (orders, menu items, categories, profile). This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-800 font-semibold">⚠️ This will delete:</p>
              <ul className="text-xs text-red-700 mt-1 list-disc list-inside space-y-1">
                <li>Vendor account & profile</li>
                <li>All menu categories & items</li>
                <li>All orders</li>
                <li>Public vendor profile</li>
              </ul>
            </div>
            <div className="space-y-2">
              <Label>Type <strong>DELETE</strong> to confirm</Label>
              <Input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE to confirm"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowDeleteDialog(false)}>
                Cancel
              </Button>
              <Button
                className="flex-1 bg-red-600 hover:bg-red-700"
                disabled={deleteConfirmText !== 'DELETE' || isDeleting}
                onClick={handleDeleteVendor}
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Trash2 className="w-4 h-4 mr-2" />}
                Permanently Delete
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sale Disclosure Dialog */}
      <Dialog open={showDisclosureDialog} onOpenChange={setShowDisclosureDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-red-600" />
              Sale Disclosure Settings
            </DialogTitle>
            <DialogDescription>
              Configure how much of {disclosureVendor?.vendor_store_name}'s actual sales are disclosed during Day End.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-900 font-semibold">⚠️ Sensitive Feature</p>
              <p className="text-xs text-red-700 mt-1">This reduces the reported sales and deletes transactions proportionally when vendor runs Day End. Set to 100% to disable.</p>
            </div>
            <div className="space-y-2">
              <Label>Disclosed Sale Percentage (%)</Label>
              <Input
                type="number"
                min="10"
                max="100"
                value={disclosurePercent}
                onChange={(e) => setDisclosurePercent(Math.min(100, Math.max(10, parseFloat(e.target.value) || 100)))}
              />
              <p className="text-xs text-gray-500">
                {disclosurePercent < 100
                  ? `Only ${disclosurePercent}% of today's orders will be kept during Day End. The rest will be deleted.`
                  : 'Set below 100% to enable sale disclosure.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowDisclosureDialog(false)}>Cancel</Button>
              <Button
                className="flex-1 bg-red-600 hover:bg-red-700"
                onClick={handleSaveDisclosure}
              >
                Save Disclosure Settings
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Template Management Dialog */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="w-6 h-6 text-green-600" />
              WhatsApp Message Templates
            </DialogTitle>
            <DialogDescription>
              Manage pre-built templates and create custom messages. Use placeholders: {'{vendor_name}'}, {'{package_name}'}, {'{expiry_date}'}, {'{amount}'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Existing Templates */}
            <div className="space-y-3">
              <h4 className="font-semibold text-lg">Existing Templates</h4>
              {templates.map(template => (
                <Card key={template.id} className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <h5 className="font-semibold mb-2">{template.name}</h5>
                      <pre className="text-xs bg-gray-50 p-3 rounded border whitespace-pre-wrap font-mono">
                        {template.message}
                      </pre>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingTemplate(template)}
                      >
                        Edit
                      </Button>
                      {template.id.startsWith('custom_') && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          onClick={() => handleDeleteTemplate(template.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            {/* Edit Template Form */}
            {editingTemplate && (
              <Card className="p-4 bg-blue-50 border-blue-300">
                <h4 className="font-semibold mb-3">Edit Template: {editingTemplate.name}</h4>
                <div className="space-y-3">
                  <div>
                    <Label>Template Name</Label>
                    <Input
                      value={editingTemplate.name}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                      placeholder="e.g., Payment Reminder"
                    />
                  </div>
                  <div>
                    <Label>Message</Label>
                    <Textarea
                      value={editingTemplate.message}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, message: e.target.value })}
                      placeholder="Use {vendor_name}, {package_name}, {expiry_date}, {amount}"
                      rows={6}
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleSaveTemplate}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      Save Changes
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setEditingTemplate(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            {/* Create New Template */}
            {!editingTemplate && (
              <Card className="p-4 bg-green-50 border-green-300">
                <h4 className="font-semibold mb-3">Create New Template</h4>
                <div className="space-y-3">
                  <div>
                    <Label>Template Name</Label>
                    <Input
                      value={newTemplate.name}
                      onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                      placeholder="e.g., Special Promotion"
                    />
                  </div>
                  <div>
                    <Label>Message</Label>
                    <Textarea
                      value={newTemplate.message}
                      onChange={(e) => setNewTemplate({ ...newTemplate, message: e.target.value })}
                      placeholder="Use {vendor_name}, {package_name}, {expiry_date}, {amount}"
                      rows={6}
                      className="font-mono text-xs"
                    />
                  </div>
                  <Button
                    onClick={handleSaveTemplate}
                    disabled={!newTemplate.name || !newTemplate.message}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Template
                  </Button>
                </div>
              </Card>
            )}

            {/* Placeholders Info */}
            <Card className="p-4 bg-gray-50">
              <h5 className="font-semibold mb-2">Available Placeholders:</h5>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <code className="bg-white px-2 py-1 rounded">{'{vendor_name}'}</code>
                  <span className="ml-2 text-gray-600">- Vendor's store name</span>
                </div>
                <div>
                  <code className="bg-white px-2 py-1 rounded">{'{package_name}'}</code>
                  <span className="ml-2 text-gray-600">- Subscription package</span>
                </div>
                <div>
                  <code className="bg-white px-2 py-1 rounded">{'{expiry_date}'}</code>
                  <span className="ml-2 text-gray-600">- Subscription expiry date</span>
                </div>
                <div>
                  <code className="bg-white px-2 py-1 rounded">{'{amount}'}</code>
                  <span className="ml-2 text-gray-600">- Payment amount</span>
                </div>
              </div>
            </Card>
          </div>

          <div className="flex justify-end pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => {
                setShowTemplateDialog(false);
                setEditingTemplate(null);
                setNewTemplate({ name: '', message: '' });
              }}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Package control — set any package, up or down, for one vendor */}
      <VendorPackageDialog
        vendor={packageVendor}
        open={showPackageDialog}
        onOpenChange={setShowPackageDialog}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['admin-all-vendors'] })}
      />

      {/* Payment Verification Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DollarSign className="w-6 h-6 text-green-600" />
              Payment Management
            </DialogTitle>
            <DialogDescription>
              Verify payment and activate subscription for {editingVendor?.vendor_store_name || editingVendor?.full_name}
            </DialogDescription>
          </DialogHeader>

          {editingVendor && (
            <div className="space-y-4 py-4">
              {/* Vendor Info */}
              <div className="p-4 bg-gray-50 rounded-lg space-y-2">
                <h4 className="font-semibold">Vendor Information</h4>
                <p className="text-sm">🏪 Store: {editingVendor.vendor_store_name}</p>
                <p className="text-sm">📧 Email: {editingVendor.email}</p>
                <p className="text-sm">📦 Package: <Badge className="ml-2">{editingVendor.subscription_package?.toUpperCase()}</Badge></p>
                {isInTrialPeriod(editingVendor) && editingVendor.subscription_package !== 'standard' && (
                  <div className="mt-2 p-3 bg-orange-100 border border-orange-300 rounded">
                    <p className="text-sm text-orange-900 font-semibold flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Trial Period: {getTrialDaysRemaining(editingVendor)} days remaining (including 3-day grace)
                    </p>
                  </div>
                )}
              </div>

              {/* Current Payment Status */}
              <div className="p-4 rounded-lg border-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold">Current Payment Status:</span>
                  <Badge className={
                    editingVendor.payment_status === 'verified' ? 'bg-green-500' :
                    editingVendor.payment_status === 'pending' ? 'bg-yellow-500' : 'bg-red-500'
                  }>
                    {editingVendor.payment_status === 'verified' ? '✓ Verified' :
                     editingVendor.payment_status === 'pending' ? '⏳ Pending' : '💳 Not Paid'}
                  </Badge>
                </div>
                {editingVendor.payment_verified_date && (
                  <p className="text-xs text-gray-600">
                    Last verified: {new Date(editingVendor.payment_verified_date).toLocaleString()}
                  </p>
                )}
                {editingVendor.subscription_expires && (
                  <p className="text-xs text-gray-600">
                    Subscription expires: {new Date(editingVendor.subscription_expires).toLocaleDateString()}
                  </p>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <Label>Payment Method</Label>
                <Select
                  value={paymentForm.payment_method}
                  onValueChange={(value) => setPaymentForm({ ...paymentForm, payment_method: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">🏦 Interac e-Transfer</SelectItem>
                    <SelectItem value="sadapay">💳 SadaPay</SelectItem>
                    <SelectItem value="nayapay">💳 NayaPay</SelectItem>
                    <SelectItem value="cash">💵 Cash</SelectItem>
                    <SelectItem value="other">📝 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Payment Amount */}
              <div className="space-y-2">
                <Label>Payment Amount Received (PKR)</Label>
                <Input
                  type="number"
                  placeholder="Enter amount received"
                  value={paymentForm.payment_amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, payment_amount: parseFloat(e.target.value) || 0 })}
                />
              </div>

              {/* Payment Reference */}
              <div className="space-y-2">
                <Label>Payment Reference / Transaction ID</Label>
                <Input
                  placeholder="e.g., TXN123456 or Receipt No."
                  value={paymentForm.payment_reference}
                  onChange={(e) => setPaymentForm({ ...paymentForm, payment_reference: e.target.value })}
                />
                <p className="text-xs text-gray-500">Enter transaction ID, receipt number, or reference from payment proof</p>
              </div>

              {/* Payment Notes */}
              <div className="space-y-2">
                <Label>Internal Notes (Optional)</Label>
                <Textarea
                  placeholder="Any additional notes about this payment..."
                  value={paymentForm.payment_notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, payment_notes: e.target.value })}
                  rows={3}
                />
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-900">
                    <p className="font-semibold mb-2">💡 Payment Verification Process</p>
                    <ul className="list-disc list-inside space-y-1 text-xs">
                      <li>Verify payment details received from vendor via screenshot/receipt</li>
                      <li>Enter transaction reference and amount for record keeping</li>
                      <li>Click "Verify & Activate" to confirm payment</li>
                      <li>Subscription will be activated for 30 days from today</li>
                      <li>Vendor will see updated package status immediately</li>
                      <li>Trial period: 7 days + 3 days grace = 10 days total</li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => setShowPaymentDialog(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleVerifyPayment}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                  disabled={!paymentForm.payment_reference || paymentForm.payment_amount <= 0}
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Verify & Activate Subscription (30 Days)
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Unclaimed Listing Dialog */}
      <Dialog open={showListingDialog} onOpenChange={setShowListingDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="w-5 h-5 text-amber-600" />
              Edit Listing Details
            </DialogTitle>
            <DialogDescription>
              Update the store information for {editingListing?.vendor_store_name}. These details show on the public menu and claim page.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label>Store Name</Label><Input value={listingForm.vendor_store_name} onChange={e => setListingForm({ ...listingForm, vendor_store_name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Phone</Label><Input value={listingForm.vendor_phone} onChange={e => setListingForm({ ...listingForm, vendor_phone: e.target.value })} /></div>
              <div><Label>WhatsApp</Label><Input value={listingForm.vendor_whatsapp} onChange={e => setListingForm({ ...listingForm, vendor_whatsapp: e.target.value })} /></div>
            </div>
            <div><Label>Email</Label><Input value={listingForm.vendor_email} onChange={e => setListingForm({ ...listingForm, vendor_email: e.target.value })} /></div>
            <div><Label>Address</Label><Input value={listingForm.address} onChange={e => setListingForm({ ...listingForm, address: e.target.value })} placeholder="123 Main St, City" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Currency</Label>
                <Select value={listingForm.vendor_currency} onValueChange={v => setListingForm({ ...listingForm, vendor_currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD</SelectItem><SelectItem value="CAD">CAD</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem><SelectItem value="GBP">GBP</SelectItem>
                    <SelectItem value="PKR">PKR</SelectItem><SelectItem value="AED">AED</SelectItem>
                    <SelectItem value="INR">INR</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Package</Label>
                <Select value={listingForm.subscription_package} onValueChange={v => setListingForm({ ...listingForm, subscription_package: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {planSelectOptions().map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Timezone</Label>
              <Select value={listingForm.vendor_timezone} onValueChange={v => setListingForm({ ...listingForm, vendor_timezone: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-64">
                  {['UTC','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Anchorage','America/Toronto','America/Vancouver','America/Halifax','America/Sao_Paulo','America/Mexico_City','Europe/London','Europe/Paris','Europe/Berlin','Europe/Madrid','Europe/Istanbul','Europe/Moscow','Africa/Cairo','Africa/Lagos','Africa/Nairobi','Africa/Johannesburg','Asia/Dubai','Asia/Karachi','Asia/Kolkata','Asia/Dhaka','Asia/Bangkok','Asia/Singapore','Asia/Shanghai','Asia/Hong_Kong','Asia/Tokyo','Asia/Seoul','Asia/Manila','Australia/Sydney','Australia/Melbourne','Pacific/Auckland'].map(tz => (
                    <SelectItem key={tz} value={tz}>{tz.replace(/_/g, ' ')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <ListingHoursEditor
              value={listingForm.vendor_operating_hours}
              onChange={(vendor_operating_hours) => setListingForm({ ...listingForm, vendor_operating_hours })}
              timezone={listingForm.vendor_timezone}
            />
            <div><Label>Slug (URL)</Label><Input value={listingForm.vendor_slug} onChange={e => setListingForm({ ...listingForm, vendor_slug: e.target.value })} placeholder="pizza-palace" /></div>
            <div><Label>Description</Label><Textarea rows={3} value={listingForm.vendor_description} onChange={e => setListingForm({ ...listingForm, vendor_description: e.target.value })} /></div>
            <div className="flex gap-2 pt-2 border-t">
              <Button variant="outline" className="flex-1" onClick={() => setShowListingDialog(false)}>Cancel</Button>
              <Button className="flex-1 bg-amber-600 hover:bg-amber-700" disabled={!listingForm.vendor_store_name} onClick={handleSaveListing}>
                <CheckCircle className="w-4 h-4 mr-2" /> Save Changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Clone Restaurant Confirmation */}
      <CloneVendorDialog
        open={!!cloningSource}
        source={cloningSource}
        onClose={() => setCloningSource(null)}
        onCloned={handleVendorCloned}
      />

      {/* Delete Unclaimed Listing Confirmation */}
      <Dialog open={!!deletingListing} onOpenChange={(o) => !o && setDeletingListing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="w-5 h-5" /> Delete Unclaimed Listing
            </DialogTitle>
            <DialogDescription>
              Permanently delete <strong>{deletingListing?.vendor_store_name}</strong> and its categories, menu items, and public profile. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setDeletingListing(null)}>Cancel</Button>
            <Button className="flex-1 bg-red-600 hover:bg-red-700" onClick={handleDeleteListing}>
              <Trash2 className="w-4 h-4 mr-2" /> Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}