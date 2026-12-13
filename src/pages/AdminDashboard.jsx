import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { planSelectOptions, packageDisplayName } from '@/lib/planOptions';
import { normalizePackage } from '@/lib/packageTier';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import BuildVersion from '@/components/dashboard/BuildVersion';
import {
  Users, Store, ShoppingBag, DollarSign, Crown, Edit2, Settings,
  Package, Eye, Search, Loader2, Filter,
  FileText, MessageCircle, Send, BarChart3, Database, Target,
  Globe, ChevronRight, Menu, X, Sparkles, Wrench, CreditCard, Bell,
  LayoutDashboard, ArrowLeft, GitBranch, Boxes, Activity, Palette, Wallet, Layout, FileCode
} from 'lucide-react';
import AdminTemplateManager from '../components/admin/AdminTemplateManager';
import AdminCustomPages from '../components/admin/AdminCustomPages';
import AdminVendorManagement from '../components/admin/AdminVendorManagement';
import AdminCustomerManagement from '../components/admin/AdminCustomerManagement';
import AdminSalesPanel from '../components/admin/AdminSalesPanel';
import GoogleDriveSettings from '../components/admin/GoogleDriveSettings';
import AdminFinancials from '../components/admin/AdminFinancials';
import AdminFbrInvoices from '../components/admin/AdminFbrInvoices';
import AdminBulkProducts from '../components/admin/AdminBulkProducts';
import CanadaWaitlistAdmin from '../components/admin/CanadaWaitlistAdmin';
import WhatsAppBulkCampaign from '../components/admin/WhatsAppBulkCampaign';
import BackupManagementPanel from '../components/admin/BackupManagementPanel';
import AdminAnalyticsPanel from '../components/admin/AdminAnalyticsPanel';
import FeatureControlPanel from '../components/admin/FeatureControlPanel';
import AdminBranchManagement from '../components/admin/AdminBranchManagement';
import AdminRestaurantGroups from '../components/admin/AdminRestaurantGroups';
import IntegrationManager from '../components/admin/IntegrationManager';
import BulkRestaurantCreator from '../components/admin/BulkRestaurantCreator';
import AdminPaymentMethods from '../components/admin/AdminPaymentMethods';
import CustomerPaymentGateways from '../components/admin/CustomerPaymentGateways';
import TrialHealthConsole from '../components/admin/TrialHealthConsole';
import AdminPackagesPricing from '../components/admin/AdminPackagesPricing';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    ]
  },
  {
    label: 'Users & Vendors',
    items: [
      { id: 'users', label: 'All Users', icon: Users },
      { id: 'vendors', label: 'Vendor Control', icon: Store },
      { id: 'customers', label: 'Customers', icon: ShoppingBag },
      { id: 'trial-health', label: 'Trial Health', icon: Activity },
    ]
  },
  {
    label: 'Finance',
    items: [
      { id: 'pending-payments', label: 'Pending Payments', icon: Bell, badge: true },
      { id: 'financials', label: 'Financials', icon: DollarSign },
      { id: 'fbr-invoices', label: 'Fiscal Invoices', icon: FileText },
      { id: 'sales', label: 'Sales CRM', icon: Target },
    ]
  },
  {
    label: 'Platform',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'packages-pricing', label: 'Packages & Pricing', icon: Crown },
      { id: 'features', label: 'Feature Control', icon: Wrench },
      { id: 'custom-pages', label: 'Custom Pages', icon: FileCode },
      { id: 'products', label: 'Product Library', icon: Package },
      { id: 'whatsapp', label: 'WhatsApp Campaigns', icon: MessageCircle },
      { id: 'canada', label: 'Canada Waitlist', icon: Globe },
      { id: 'branches', label: 'Branch Management', icon: GitBranch },
      { id: 'restaurant-groups', label: 'Restaurant Groups', icon: Boxes },
      { id: 'integrations', label: 'Integration Logos', icon: Boxes },
      { id: 'payment-methods', label: 'Payment Methods', icon: CreditCard },
      { id: 'customer-gateways', label: 'Payment Gateways', icon: Wallet },
      { id: 'bulk-restaurants', label: 'Bulk Restaurants', icon: Store },
      { id: 'backup', label: 'Backups', icon: Database },
      { id: 'templates', label: 'Design Templates', icon: Palette },
    ]
  },
];

export default function AdminDashboard() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [editingUser, setEditingUser] = useState(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showPlatformSettings, setShowPlatformSettings] = useState(false);
  const [editForm, setEditForm] = useState({ subscription_package: 'standard', subscription_expires: '' });
  const [platformForm, setPlatformForm] = useState({
    platform_name: 'OrderFlow', platform_logo_url: '', platform_tagline: '',
    platform_primary_color: '#3B82F6', platform_secondary_color: '#8B5CF6',
    platform_footer_text: '', platform_contact_email: '', platform_contact_phone: '',
    admin_whatsapp: '', whatsapp_api_phone_id: '', whatsapp_api_token: '',
    whatsapp_api_business_id: '', whatsapp_api_enabled: false
  });
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [packageFilter, setPackageFilter] = useState('all');
  const [userTypeFilter, setUserTypeFilter] = useState('vendors');
  const [processingPayment, setProcessingPayment] = useState(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [approvalAction, setApprovalAction] = useState(null);

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') { navigate(createPageUrl('VendorDashboard')); return; }
        setUser(currentUser);
        setPlatformForm({
          platform_name: currentUser.platform_name || 'OrderFlow',
          platform_logo_url: currentUser.platform_logo_url || '',
          platform_tagline: currentUser.platform_tagline || '',
          platform_primary_color: currentUser.platform_primary_color || '#3B82F6',
          platform_secondary_color: currentUser.platform_secondary_color || '#8B5CF6',
          platform_footer_text: currentUser.platform_footer_text || '',
          platform_contact_email: currentUser.platform_contact_email || '',
          platform_contact_phone: currentUser.platform_contact_phone || '',
          admin_whatsapp: currentUser.admin_whatsapp || '',
          whatsapp_api_phone_id: currentUser.whatsapp_api_phone_id || '',
          whatsapp_api_token: currentUser.whatsapp_api_token || '',
          whatsapp_api_business_id: currentUser.whatsapp_api_business_id || '',
          whatsapp_api_enabled: currentUser.whatsapp_api_enabled || false
        });
      } catch (error) { base44.auth.redirectToLogin(); }
    };
    loadUser();
  }, [navigate]);

  const { data: allFilteredUsers = [], isLoading: isLoadingUsers } = useQuery({
    queryKey: ['admin-users', packageFilter, userTypeFilter],
    queryFn: async () => {
      const query = { role: 'user' };
      if (packageFilter !== 'all' && userTypeFilter === 'vendors' && packageFilter !== 'standard') {
        query.subscription_package = packageFilter;
      }
      const allUsers = await base44.entities.User.filter(query, '-created_date', 500);
      let filtered = allUsers;
      if (userTypeFilter === 'vendors') filtered = allUsers.filter(u => u.vendor_store_name || u.subscription_package);
      else if (userTypeFilter === 'customers') filtered = allUsers.filter(u => !u.vendor_store_name && !u.subscription_package);
      if (packageFilter === 'standard' && userTypeFilter === 'vendors') filtered = filtered.filter(u => !u.subscription_package || u.subscription_package === 'standard');
      return filtered;
    },
    enabled: !!user, staleTime: 5 * 60 * 1000, gcTime: 15 * 60 * 1000
  });

  const displayedUsers = searchQuery
    ? allFilteredUsers.filter(u =>
        (u.vendor_store_name?.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (u.email?.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (u.full_name?.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : allFilteredUsers;

  const { data: allVendors = [] } = useQuery({
    queryKey: ['admin-all-vendors-stats'],
    queryFn: async () => { const u = await base44.entities.User.filter({}, '', 100); return u.filter(x => x.vendor_store_name || x.subscription_package); },
    enabled: !!user, staleTime: 2 * 60 * 1000
  });
  const { data: pendingPayments = [] } = useQuery({ queryKey: ['admin-pending-payments'], queryFn: () => base44.entities.PendingManualPayment.filter({ status: 'pending' }, '-initiated_date'), enabled: !!user, staleTime: 60 * 1000 });

  const updateUserMutation = useMutation({
    mutationFn: ({ userId, data }) => base44.entities.User.update(userId, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-users'] }); queryClient.invalidateQueries({ queryKey: ['admin-all-vendors-stats'] }); setShowEditDialog(false); setEditingUser(null); toast.success('User subscription updated successfully!'); }
  });

  const updatePlatformMutation = useMutation({
    mutationFn: (data) => base44.auth.updateMe(data),
    onSuccess: () => { queryClient.invalidateQueries(); setShowPlatformSettings(false); toast.success('Platform settings saved!'); setTimeout(() => window.location.reload(), 1000); }
  });

  const handleEditUser = (u) => { setEditingUser(u); setEditForm({ subscription_package: u.subscription_package || 'standard', subscription_expires: u.subscription_expires || '' }); setShowEditDialog(true); };
  const handleSaveUser = () => { if (!editingUser) return; updateUserMutation.mutate({ userId: editingUser.id, data: editForm }); };
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setPlatformForm(prev => ({ ...prev, platform_logo_url: file_url })); } catch (err) { toast.error('Upload failed: ' + err.message); }
    setUploading(false);
  };
  const handleApproveReject = (payment, action) => { setSelectedPayment(payment); setApprovalAction(action); setAdminNotes(''); setShowApprovalDialog(true); };
  const processPayment = async () => {
    if (!selectedPayment || !approvalAction) return;
    setProcessingPayment(selectedPayment.id);
    try {
      const response = await base44.functions.invoke('processManualPayment', { payment_id: selectedPayment.id, action: approvalAction, admin_notes: adminNotes });
      if (response.data.success) { toast.success(`Payment ${approvalAction === 'approve' ? 'approved' : 'rejected'}!`); queryClient.invalidateQueries({ queryKey: ['admin-pending-payments'] }); queryClient.invalidateQueries({ queryKey: ['admin-users'] }); setShowApprovalDialog(false); }
      else toast.error('Failed: ' + response.data.message);
    } catch (err) { toast.error('Error: ' + err.message); }
    setProcessingPayment(null);
  };
  const handleViewAsVendor = (vendor) => { localStorage.setItem('admin_viewing_as', vendor.id); localStorage.setItem('admin_viewing_as_name', vendor.vendor_store_name || vendor.full_name || 'Vendor'); navigate(createPageUrl('VendorDashboard')); };

  if (!user) {
    return <div className="flex items-center justify-center min-h-screen bg-[#F1F5F9]"><div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" /></div>;
  }

  const totalVendors = allVendors.length;
  const starterVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'starter').length;
  const standardVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'standard').length;
  const allInOneVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'all_in_one').length;
  const STATS = [
    { label: 'Total Vendors', value: totalVendors, icon: Users, bg: '#3B82F6', sub: `${starterVendors} Starter · ${standardVendors} Standard · ${allInOneVendors} All-in-One` },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'overview': return <OverviewTab stats={STATS} pendingPayments={pendingPayments} allVendors={allVendors} setActiveTab={setActiveTab} />;
      case 'users': return <UsersTab displayedUsers={displayedUsers} isLoadingUsers={isLoadingUsers} searchQuery={searchQuery} setSearchQuery={setSearchQuery} packageFilter={packageFilter} setPackageFilter={setPackageFilter} userTypeFilter={userTypeFilter} setUserTypeFilter={setUserTypeFilter} handleViewAsVendor={handleViewAsVendor} handleEditUser={handleEditUser} />;
      case 'vendors': return <AdminVendorManagement />;
      case 'customers': return <AdminCustomerManagement />;
      case 'pending-payments': return <PendingPaymentsTab pendingPayments={pendingPayments} processingPayment={processingPayment} handleApproveReject={handleApproveReject} />;
      case 'financials': return <AdminFinancials />;
      case 'fbr-invoices': return <AdminFbrInvoices />;
      case 'sales': return <AdminSalesPanel />;
      case 'analytics': return <AdminAnalyticsPanel />;
      case 'features': return <FeatureControlPanel />;
      case 'packages-pricing': return <AdminPackagesPricing />;
      case 'products': return <AdminBulkProducts />;
      case 'whatsapp': return <WhatsAppBulkCampaign />;
      case 'canada': return <CanadaWaitlistAdmin />;
      case 'branches': return <AdminBranchManagement />;
      case 'restaurant-groups': return <AdminRestaurantGroups />;
      case 'integrations': return <IntegrationManager />;
      case 'payment-methods': return <AdminPaymentMethods />;
      case 'customer-gateways': return <CustomerPaymentGateways />;
      case 'bulk-restaurants': return <BulkRestaurantCreator />;
      case 'backup': return <BackupManagementPanel />;
      case 'trial-health': return <TrialHealthConsole user={user} />;
      case 'templates': return <AdminTemplateManager />;
      case 'custom-pages': return <AdminCustomPages />;
      default: return null;
    }
  };

  const currentNavLabel = NAV_SECTIONS.flatMap(s => s.items).find(i => i.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-60' : 'w-0 overflow-hidden'} flex-shrink-0 bg-white border-r border-gray-100 flex flex-col h-screen sticky top-0 transition-all duration-300 shadow-sm`}>
        {/* Logo */}
        <div className="px-5 py-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center flex-shrink-0">
              <Crown className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-gray-900 text-sm truncate">Admin Panel</p>
              <p className="text-gray-400 text-xs truncate">{user.email}</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_SECTIONS.map(section => (
            <div key={section.label}>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-2 mb-2">{section.label}</p>
              <div className="space-y-0.5">
                {section.items.map(item => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const hasBadge = item.badge && pendingPayments.length > 0;
                  return (
                    <button
                      key={item.id}
                      onClick={() => (item.href ? navigate(item.href) : setActiveTab(item.id))}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {hasBadge && <Badge className="bg-orange-500 text-xs px-1.5 py-0">{pendingPayments.length}</Badge>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom actions */}
        <div className="px-3 py-4 border-t border-gray-100 space-y-0.5">
          <button onClick={() => setShowPlatformSettings(true)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors">
            <Settings className="w-4 h-4" /> Platform Settings
          </button>
          <button onClick={() => navigate(createPageUrl('VendorDashboard'))} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Vendor View
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-gray-100 shadow-sm sticky top-0 z-30 flex items-center justify-between px-6 py-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(v => !v)} className="text-gray-500 hover:text-gray-900 transition p-1 rounded-lg hover:bg-gray-100">
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{currentNavLabel}</h1>
              <p className="text-sm text-gray-500">Admin Dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(createPageUrl('AdminContentManagement'))} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl text-gray-600 hover:bg-gray-100 transition font-medium">
              <Edit2 className="w-4 h-4" /> Content
            </button>
            <button onClick={() => setActiveTab('custom-pages')} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl text-gray-600 hover:bg-gray-100 transition font-medium">
              <FileCode className="w-4 h-4" /> Custom Pages
            </button>
            <button onClick={() => navigate(createPageUrl('InvoiceManagement'))} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl text-gray-600 hover:bg-gray-100 transition font-medium">
              <FileText className="w-4 h-4" /> Invoices
            </button>
            <button onClick={() => navigate(createPageUrl('AdminMarketingAutomation'))} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl text-gray-600 hover:bg-gray-100 transition font-medium">
              <Send className="w-4 h-4" /> Campaigns
            </button>
            <button onClick={() => navigate('/DoctorHubCRM')} className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition font-medium">
              🏥 CRM
            </button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6 bg-[#F1F5F9]">
          {renderContent()}
        </main>
      </div>

      {/* Dialogs */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Vendor Subscription</DialogTitle>
            <DialogDescription>Update subscription for {editingUser?.full_name}</DialogDescription>
          </DialogHeader>
          {editingUser && (
            <div className="space-y-4 py-4">
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="font-medium">{editingUser.full_name}</p>
                <p className="text-sm text-gray-600">{editingUser.email}</p>
                {editingUser.vendor_store_name && <p className="text-sm text-gray-600">Store: {editingUser.vendor_store_name}</p>}
              </div>
              <div className="space-y-2">
                <Label>New Subscription Package</Label>
                <Select value={editForm.subscription_package} onValueChange={(v) => setEditForm({ ...editForm, subscription_package: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {planSelectOptions().map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Expiry Date (optional)</Label>
                <Input type="date" value={editForm.subscription_expires || ''} onChange={(e) => setEditForm({ ...editForm, subscription_expires: e.target.value })} />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={() => setShowEditDialog(false)}>Cancel</Button>
                <Button onClick={handleSaveUser} disabled={updateUserMutation.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600">
                  {updateUserMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{approvalAction === 'approve' ? '✅ Approve Payment' : '❌ Reject Payment'}</DialogTitle>
            <DialogDescription>{approvalAction === 'approve' ? "This will activate the vendor's subscription." : 'The vendor will be notified.'}</DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-4 py-4">
              <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">Vendor:</span><span className="font-semibold">{selectedPayment.vendor_name}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Package:</span><span className="font-semibold">{selectedPayment.package_type?.replace('_', ' ').toUpperCase()}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Amount:</span><span className="font-semibold text-green-600">Rs {selectedPayment.amount}</span></div>
              </div>
              <div className="space-y-2">
                <Label>{approvalAction === 'approve' ? 'Approval Notes (optional)' : 'Rejection Reason'}</Label>
                <Textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} rows={3} />
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setShowApprovalDialog(false)}>Cancel</Button>
                <Button onClick={processPayment} disabled={processingPayment === selectedPayment.id} className={approvalAction === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}>
                  {processingPayment === selectedPayment.id ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</> : approvalAction === 'approve' ? 'Approve' : 'Reject'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showPlatformSettings} onOpenChange={setShowPlatformSettings}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Settings className="w-5 h-5" />Platform Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Platform Name</Label>
                <Input value={platformForm.platform_name} onChange={(e) => setPlatformForm({ ...platformForm, platform_name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Tagline</Label>
                <Input value={platformForm.platform_tagline} onChange={(e) => setPlatformForm({ ...platformForm, platform_tagline: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Platform Logo</Label>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50 overflow-hidden">
                  {platformForm.platform_logo_url ? <img src={platformForm.platform_logo_url} alt="Logo" className="w-full h-full object-contain" /> : <span className="text-gray-400 text-xs text-center">No logo</span>}
                </div>
                <Input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Primary Color</Label>
                <div className="flex gap-2"><Input type="color" value={platformForm.platform_primary_color} onChange={(e) => setPlatformForm({ ...platformForm, platform_primary_color: e.target.value })} className="w-12 h-9 p-1" /><Input value={platformForm.platform_primary_color} onChange={(e) => setPlatformForm({ ...platformForm, platform_primary_color: e.target.value })} /></div>
              </div>
              <div className="space-y-2">
                <Label>Secondary Color</Label>
                <div className="flex gap-2"><Input type="color" value={platformForm.platform_secondary_color} onChange={(e) => setPlatformForm({ ...platformForm, platform_secondary_color: e.target.value })} className="w-12 h-9 p-1" /><Input value={platformForm.platform_secondary_color} onChange={(e) => setPlatformForm({ ...platformForm, platform_secondary_color: e.target.value })} /></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Contact Email</Label><Input type="email" value={platformForm.platform_contact_email} onChange={(e) => setPlatformForm({ ...platformForm, platform_contact_email: e.target.value })} /></div>
              <div className="space-y-2"><Label>Contact Phone</Label><Input value={platformForm.platform_contact_phone} onChange={(e) => setPlatformForm({ ...platformForm, platform_contact_phone: e.target.value })} /></div>
            </div>
            <div className="space-y-2"><Label>Admin WhatsApp</Label><Input value={platformForm.admin_whatsapp} onChange={(e) => setPlatformForm({ ...platformForm, admin_whatsapp: e.target.value })} placeholder="+923001234567" /></div>
            <GoogleDriveSettings user={user} onUpdate={(u) => setUser(u)} />
            <div className="space-y-3 bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="font-semibold text-green-900 flex items-center gap-2"><MessageCircle className="w-4 h-4" />WhatsApp Business API</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Phone Number ID</Label><Input value={platformForm.whatsapp_api_phone_id} onChange={(e) => setPlatformForm({ ...platformForm, whatsapp_api_phone_id: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Business Account ID</Label><Input value={platformForm.whatsapp_api_business_id} onChange={(e) => setPlatformForm({ ...platformForm, whatsapp_api_business_id: e.target.value })} /></div>
              </div>
              <div className="space-y-1"><Label className="text-xs">Access Token</Label><Input type="password" value={platformForm.whatsapp_api_token} onChange={(e) => setPlatformForm({ ...platformForm, whatsapp_api_token: e.target.value })} /></div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="wa_enabled" checked={platformForm.whatsapp_api_enabled} onChange={(e) => setPlatformForm({ ...platformForm, whatsapp_api_enabled: e.target.checked })} className="w-4 h-4" />
                <Label htmlFor="wa_enabled" className="cursor-pointer">Enable WhatsApp Business API</Label>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="outline" onClick={() => setShowPlatformSettings(false)}>Cancel</Button>
            <Button onClick={() => updatePlatformMutation.mutate(platformForm)} disabled={updatePlatformMutation.isPending || uploading} className="bg-gradient-to-r from-purple-600 to-pink-600">
              {updatePlatformMutation.isPending ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <BuildVersion />
    </div>
  );
}

// --- Sub-components ---

function OverviewTab({ stats, pendingPayments, allVendors, setActiveTab }) {
  const starterVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'starter').length;
  const standardVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'standard').length;
  const allInOneVendors = allVendors.filter(v => normalizePackage(v.subscription_package) === 'all_in_one').length;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-1">Welcome back 👋</h2>
        <p className="text-gray-500 text-sm">Here's what's happening across your platform.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <button key={stat.label} className="rounded-2xl p-5 flex flex-col gap-2 text-left w-full transition hover:opacity-90 active:scale-95 shadow-sm" style={{ background: `linear-gradient(135deg, var(--from), var(--to))`, background: stat.bg }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/20">
                <Icon className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-white">{stat.value}</p>
                <p className="text-sm text-white/80">{stat.label}</p>
                <p className="text-xs text-white/60 mt-0.5">{stat.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {pendingPayments.length > 0 && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-amber-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center">
              <Bell className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-gray-900 font-semibold">{pendingPayments.length} Pending Payment{pendingPayments.length > 1 ? 's' : ''}</p>
              <p className="text-orange-500 text-xs">Require your approval</p>
            </div>
          </div>
          <button onClick={() => setActiveTab('pending-payments')} className="text-sm px-4 py-2 rounded-xl bg-orange-500 text-white font-medium hover:bg-orange-600 transition">Review Now</button>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <p className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4">Subscription Breakdown</p>
          <div className="space-y-3">
            {[
              { label: 'Starter', count: starterVendors, color: 'bg-gray-400' },
              { label: 'Standard', count: standardVendors, color: 'bg-blue-500' },
              { label: 'All-in-One', count: allInOneVendors, color: 'bg-purple-500' },
            ].map(item => (
              <div key={item.label} className="flex items-center gap-3">
                <div className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                <span className="text-gray-600 text-sm flex-1">{item.label}</span>
                <span className="text-gray-900 font-bold text-sm">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <p className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4">Quick Actions</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Manage Users', tab: 'users', icon: Users, color: '#3B82F6' },
              { label: 'View Financials', tab: 'financials', icon: DollarSign, color: '#22C55E' },
              { label: 'Analytics', tab: 'analytics', icon: BarChart3, color: '#8B5CF6' },
              { label: 'Feature Control', tab: 'features', icon: Wrench, color: '#F59E0B' },
            ].map(action => {
              const Icon = action.icon;
              return (
                <button key={action.tab} onClick={() => setActiveTab(action.tab)} className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl text-sm text-gray-700 hover:bg-gray-100 transition font-medium">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: action.color }}><Icon className="w-3.5 h-3.5 text-white" /></div>
                  {action.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function UsersTab({ displayedUsers, isLoadingUsers, searchQuery, setSearchQuery, packageFilter, setPackageFilter, userTypeFilter, setUserTypeFilter, handleViewAsVendor, handleEditUser }) {
  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input placeholder="Search by name, email, store..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Select value={userTypeFilter} onValueChange={setUserTypeFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="vendors">Vendors</SelectItem>
            <SelectItem value="customers">Customers</SelectItem>
            <SelectItem value="all_users">All Users</SelectItem>
          </SelectContent>
        </Select>
        {userTypeFilter === 'vendors' && (
          <Select value={packageFilter} onValueChange={setPackageFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Packages</SelectItem>
            {planSelectOptions().map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
          </Select>
        )}
      </div>
      {isLoadingUsers && displayedUsers.length === 0 ? (
        <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
      ) : displayedUsers.length === 0 ? (
        <div className="text-center py-12 text-gray-400"><Users className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>No users found</p></div>
      ) : (
        <>
          <div className="space-y-2">
            {displayedUsers.map((u) => {
              const isVendor = !!(u.vendor_store_name || u.subscription_package);
              return (
                <div key={u.id} className="flex items-center gap-4 p-3 bg-gray-50 rounded-2xl border border-gray-100 hover:border-blue-200 transition">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center flex-shrink-0 text-white font-semibold text-sm">
                    {(u.vendor_store_name || u.full_name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-gray-900 font-semibold text-sm truncate">{u.vendor_store_name || u.full_name || 'Unnamed'}</span>
                      <Badge className={`text-xs ${u.role === 'admin' ? 'bg-red-500' : isVendor ? 'bg-indigo-500' : 'bg-gray-400'}`}>{u.role === 'admin' ? 'ADMIN' : isVendor ? 'VENDOR' : 'CUSTOMER'}</Badge>
                      {isVendor && <Badge className={`text-xs ${normalizePackage(u.subscription_package) === 'all_in_one' ? 'bg-purple-500' : normalizePackage(u.subscription_package) === 'standard' ? 'bg-blue-500' : 'bg-gray-400'}`}>{packageDisplayName(u.subscription_package)}</Badge>}
                    </div>
                    <p className="text-gray-400 text-xs mt-0.5">{u.email}</p>
                  </div>
                  {isVendor && (
                    <div className="flex gap-1.5">
                      <button className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 hover:bg-blue-100 transition" onClick={() => handleViewAsVendor(u)}><Eye className="w-4 h-4" /></button>
                      <button className="w-8 h-8 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition" onClick={() => handleEditUser(u)}><Settings className="w-4 h-4" /></button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {displayedUsers.length > 0 && <p className="text-center text-xs text-gray-400 pt-4 border-t border-gray-100 mt-4">Showing {displayedUsers.length} users</p>}
        </>
      )}
    </div>
  );
}

function PendingPaymentsTab({ pendingPayments, processingPayment, handleApproveReject }) {
  if (pendingPayments.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-16 shadow-sm border border-gray-100 text-center">
        <DollarSign className="w-14 h-14 mx-auto mb-4 text-gray-300" />
        <p className="text-gray-800 font-semibold text-lg">No pending payments</p>
        <p className="text-gray-400 text-sm mt-1">All caught up!</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <p className="text-sm font-bold text-gray-500 uppercase tracking-wide">Pending Payments</p>
        <Badge className="bg-orange-500">{pendingPayments.length}</Badge>
      </div>
      {pendingPayments.map((payment) => (
        <div key={payment.id} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-orange-200 transition">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-gray-900 font-bold">{payment.vendor_name || 'Unknown'}</h3>
                <Badge className="bg-orange-500">PENDING</Badge>
                <Badge variant="outline" className="border-blue-300 text-blue-600">{payment.payment_method?.toUpperCase()}</Badge>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div><p className="text-gray-400 text-xs">Package</p><p className="text-gray-800 font-semibold">{payment.package_type?.replace('_', ' ').toUpperCase()}</p></div>
                <div><p className="text-gray-400 text-xs">Cycle</p><p className="text-gray-800 font-semibold">{payment.billing_cycle?.toUpperCase()}</p></div>
                <div><p className="text-gray-400 text-xs">Amount</p><p className="text-green-600 font-bold text-lg">Rs {payment.amount}</p></div>
                <div><p className="text-gray-400 text-xs">Requested</p><p className="text-gray-800 font-semibold">{new Date(payment.initiated_date || payment.created_date).toLocaleDateString()}</p></div>
              </div>
              {payment.vendor_email && <p className="text-gray-400 text-xs">📧 {payment.vendor_email}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => handleApproveReject(payment, 'approve')} disabled={processingPayment === payment.id} className="text-sm px-4 py-2 rounded-xl bg-green-500 text-white font-medium hover:bg-green-600 transition disabled:opacity-50">✓ Approve</button>
              <button onClick={() => handleApproveReject(payment, 'reject')} disabled={processingPayment === payment.id} className="text-sm px-4 py-2 rounded-xl border border-red-300 text-red-500 font-medium hover:bg-red-50 transition disabled:opacity-50">✕ Reject</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}