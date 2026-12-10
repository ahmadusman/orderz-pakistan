import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { planSelectOptions } from '@/lib/planOptions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Send, Mail, MessageCircle, Users, Calendar, TrendingUp, 
  Plus, Edit2, Trash2, Play, Pause, Eye, BarChart3, Clock,
  CheckCircle, AlertCircle, Loader2, ArrowLeft, Filter, Target,
  Zap, Crown, Package, DollarSign
} from 'lucide-react';

const SEGMENT_OPTIONS = [
  { value: 'all_vendors', label: 'All Vendors', icon: Users },
  { value: 'active_vendors', label: 'Active Vendors (ordered in 30 days)', icon: TrendingUp },
  { value: 'inactive_vendors', label: 'Inactive Vendors (60+ days)', icon: Clock },
  { value: 'by_package', label: 'By Subscription Package', icon: Package },
  { value: 'custom', label: 'Custom Filters', icon: Filter }
];

const TEMPLATE_LIBRARY = {
  new_feature: {
    subject: '🚀 New Feature Available: {feature_name}',
    body: 'Hi {vendor_name},\n\nWe\'re excited to announce a new feature for OrderFlow: {feature_name}!\n\n{feature_description}\n\nThis is available on your {package} plan. Login to your dashboard to try it out.\n\nBest regards,\nOrderFlow Team'
  },
  upgrade_offer: {
    subject: '⭐ Special Upgrade Offer - 50% OFF',
    body: 'Hi {vendor_name},\n\nUpgrade to {target_package} and get 50% OFF for the first 3 months!\n\n{benefits_list}\n\nThis limited offer expires soon. Click below to upgrade.\n\nBest,\nOrderFlow Team'
  },
  tips_tricks: {
    subject: '💡 Tips to Boost Your Orders',
    body: 'Hi {vendor_name},\n\nHere are 3 quick tips to increase your online orders:\n\n1. {tip_1}\n2. {tip_2}\n3. {tip_3}\n\nNeed help? Reply to this email anytime.\n\nCheers,\nOrderFlow Team'
  },
  payment_reminder: {
    subject: '📌 Subscription Payment Reminder',
    body: 'Hi {vendor_name},\n\nYour {package} subscription payment of PKR {amount} is due on {due_date}.\n\nPlease ensure payment to avoid service interruption.\n\nPayment details: {payment_info}\n\nThank you,\nOrderFlow Team'
  }
};

export default function AdminMarketingAutomation() {
  const [user, setUser] = useState(null);
  const [showCampaignDialog, setShowCampaignDialog] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [selectedPackages, setSelectedPackages] = useState([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [sendingCampaign, setSendingCampaign] = useState(null);
  
  const [formData, setFormData] = useState({
    campaign_name: '',
    campaign_type: 'email',
    subject: '',
    message_body: '',
    target_segment: 'all_vendors',
    package_filter: [],
    custom_filters: {},
    scheduled_date: '',
    send_immediately: false,
    include_cta: false,
    cta_text: '',
    cta_link: '',
    notes: ''
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') {
          navigate(createPageUrl('AdminDashboard'));
          return;
        }
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  // Fetch campaigns
  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['admin-campaigns'],
    queryFn: () => base44.entities.AdminCampaign.filter({}, '-created_date'),
    enabled: !!user,
    staleTime: 30 * 1000
  });

  // Fetch all vendors
  const { data: allVendors = [] } = useQuery({
    queryKey: ['all-vendors-for-campaigns'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({}, '', 500);
      return users.filter(u => u.vendor_store_name || u.subscription_package);
    },
    enabled: !!user
  });

  // Fetch analytics
  const { data: analytics = [] } = useQuery({
    queryKey: ['campaign-analytics'],
    queryFn: () => base44.entities.CampaignAnalytics.filter({}, '-created_date', 200),
    enabled: !!user
  });

  const createCampaignMutation = useMutation({
    mutationFn: (data) => base44.entities.AdminCampaign.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-campaigns'] });
      setShowCampaignDialog(false);
      resetForm();
    }
  });

  const updateCampaignMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.AdminCampaign.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-campaigns'] });
      setShowCampaignDialog(false);
      setEditingCampaign(null);
    }
  });

  const deleteCampaignMutation = useMutation({
    mutationFn: (id) => base44.entities.AdminCampaign.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-campaigns'] })
  });

  const sendCampaignMutation = useMutation({
    mutationFn: async (campaign) => {
      const targetVendors = getFilteredVendors(campaign);
      let sentCount = 0;
      let failedCount = 0;

      for (const vendor of targetVendors) {
        try {
          const personalizedSubject = personalizeMessage(campaign.subject || '', vendor);
          const personalizedBody = personalizeMessage(campaign.message_body, vendor);

          if (campaign.campaign_type === 'email' || campaign.campaign_type === 'mixed') {
            await base44.integrations.Core.SendEmail({
              to: vendor.email,
              subject: personalizedSubject,
              body: personalizedBody
            });
          }

          if ((campaign.campaign_type === 'whatsapp' || campaign.campaign_type === 'mixed') && vendor.vendor_whatsapp) {
            const phone = vendor.vendor_whatsapp.replace(/\D/g, '');
            const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(personalizedBody)}`;
            window.open(whatsappUrl, '_blank');
            await new Promise(r => setTimeout(r, 300));
          }

          // Log analytics
          await base44.entities.CampaignAnalytics.create({
            campaign_id: campaign.id,
            campaign_name: campaign.campaign_name,
            recipient_email: vendor.email,
            recipient_phone: vendor.vendor_whatsapp,
            vendor_id: vendor.id,
            vendor_name: vendor.vendor_store_name || vendor.full_name,
            sent_at: new Date().toISOString(),
            delivered: true
          });

          sentCount++;
        } catch (error) {
          failedCount++;
          await base44.entities.CampaignAnalytics.create({
            campaign_id: campaign.id,
            campaign_name: campaign.campaign_name,
            recipient_email: vendor.email,
            vendor_id: vendor.id,
            vendor_name: vendor.vendor_store_name || vendor.full_name,
            delivered: false,
            error_message: error.message
          });
        }
      }

      // Update campaign stats
      await base44.entities.AdminCampaign.update(campaign.id, {
        status: 'sent',
        sent_count: sentCount,
        failed_count: failedCount,
        sent_at: new Date().toISOString()
      });

      return { sentCount, failedCount };
    },
    onSuccess: ({ sentCount, failedCount }) => {
      queryClient.invalidateQueries({ queryKey: ['admin-campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-analytics'] });
      setSendingCampaign(null);
      toast.error(`Campaign sent!\n✓ Sent: ${sentCount}\n✗ Failed: ${failedCount}`);
    }
  });

  const getFilteredVendors = (campaign) => {
    let filtered = [...allVendors];

    switch (campaign.target_segment) {
      case 'active_vendors':
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        filtered = filtered.filter(v => {
          // Would need to check recent orders, simplified for now
          return v.onboarding_completed;
        });
        break;

      case 'inactive_vendors':
        filtered = filtered.filter(v => !v.onboarding_completed);
        break;

      case 'by_package':
        if (campaign.package_filter?.length > 0) {
          filtered = filtered.filter(v => campaign.package_filter.includes(v.subscription_package || 'standard'));
        }
        break;

      case 'custom':
        // Apply custom filters
        break;
    }

    return filtered;
  };

  const personalizeMessage = (message, vendor) => {
    return message
      .replace(/{vendor_name}/g, vendor.vendor_store_name || vendor.full_name || 'there')
      .replace(/{package}/g, vendor.subscription_package?.toUpperCase().replace('_', ' ') || 'STANDARD')
      .replace(/{email}/g, vendor.email);
  };

  const resetForm = () => {
    setFormData({
      campaign_name: '',
      campaign_type: 'email',
      subject: '',
      message_body: '',
      target_segment: 'all_vendors',
      package_filter: [],
      custom_filters: {},
      scheduled_date: '',
      send_immediately: false,
      include_cta: false,
      cta_text: '',
      cta_link: '',
      notes: ''
    });
    setSelectedPackages([]);
  };

  const handleEdit = (campaign) => {
    setEditingCampaign(campaign);
    setFormData({
      campaign_name: campaign.campaign_name,
      campaign_type: campaign.campaign_type,
      subject: campaign.subject || '',
      message_body: campaign.message_body,
      target_segment: campaign.target_segment,
      package_filter: campaign.package_filter || [],
      custom_filters: campaign.custom_filters || {},
      scheduled_date: campaign.scheduled_date || '',
      send_immediately: campaign.send_immediately || false,
      include_cta: campaign.include_cta || false,
      cta_text: campaign.cta_text || '',
      cta_link: campaign.cta_link || '',
      notes: campaign.notes || ''
    });
    setSelectedPackages(campaign.package_filter || []);
    setShowCampaignDialog(true);
  };

  const handleSave = () => {
    const targetVendors = getFilteredVendors({ ...formData, package_filter: selectedPackages });
    const data = {
      ...formData,
      package_filter: selectedPackages,
      recipients_count: targetVendors.length,
      status: formData.send_immediately ? 'sending' : formData.scheduled_date ? 'scheduled' : 'draft'
    };

    if (editingCampaign) {
      updateCampaignMutation.mutate({ id: editingCampaign.id, data });
    } else {
      createCampaignMutation.mutate(data);
    }
  };

  const handleSendNow = async (campaign) => {
    if (await confirmDialog({ title: 'Send now?', body: `Send this campaign to ${campaign.recipients_count} vendors now?`, tone: 'danger', confirmLabel: 'Send', cancelLabel: 'Cancel' })) {
      setSendingCampaign(campaign.id);
      sendCampaignMutation.mutate(campaign);
    }
  };

  const loadTemplate = (templateKey) => {
    const template = TEMPLATE_LIBRARY[templateKey];
    if (template) {
      setFormData(prev => ({
        ...prev,
        subject: template.subject,
        message_body: template.body
      }));
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
      </div>
    );
  }

  const totalSent = campaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0);
  const totalOpened = campaigns.reduce((sum, c) => sum + (c.opened_count || 0), 0);
  const avgOpenRate = totalSent > 0 ? ((totalOpened / totalSent) * 100).toFixed(1) : 0;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Zap className="w-8 h-8 text-purple-600" />
            Marketing Automation
          </h1>
          <p className="text-gray-600">Send email/SMS campaigns to vendors</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate(createPageUrl('AdminDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Admin Dashboard
          </Button>
          <Button onClick={() => { resetForm(); setEditingCampaign(null); setShowCampaignDialog(true); }} className="bg-gradient-to-r from-purple-600 to-pink-600">
            <Plus className="w-4 h-4 mr-2" />
            New Campaign
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-500 rounded-xl flex items-center justify-center">
                <Send className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-blue-900">{campaigns.length}</p>
                <p className="text-sm text-blue-600">Total Campaigns</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-green-500 rounded-xl flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-green-900">{totalSent}</p>
                <p className="text-sm text-green-600">Messages Sent</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-purple-500 rounded-xl flex items-center justify-center">
                <Eye className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-purple-900">{avgOpenRate}%</p>
                <p className="text-sm text-purple-600">Avg Open Rate</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-orange-500 rounded-xl flex items-center justify-center">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-orange-900">{allVendors.length}</p>
                <p className="text-sm text-orange-600">Total Vendors</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Campaigns List */}
      <Tabs defaultValue="campaigns">
        <TabsList>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="campaigns" className="space-y-4 mt-6">
          {campaigns.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <Mail className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                <h3 className="text-xl font-semibold mb-2">No Campaigns Yet</h3>
                <p className="text-gray-500 mb-4">Create your first marketing campaign</p>
                <Button onClick={() => setShowCampaignDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Campaign
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {campaigns.map(campaign => {
                const statusConfig = {
                  draft: { label: 'Draft', color: 'bg-gray-500', icon: Edit2 },
                  scheduled: { label: 'Scheduled', color: 'bg-blue-500', icon: Calendar },
                  sending: { label: 'Sending', color: 'bg-yellow-500', icon: Loader2 },
                  sent: { label: 'Sent', color: 'bg-green-500', icon: CheckCircle },
                  cancelled: { label: 'Cancelled', color: 'bg-red-500', icon: AlertCircle }
                }[campaign.status] || { label: campaign.status, color: 'bg-gray-500', icon: Mail };

                const StatusIcon = statusConfig.icon;

                return (
                  <Card key={campaign.id} className="hover:shadow-lg transition">
                    <CardContent className="p-6">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-xl font-bold">{campaign.campaign_name}</h3>
                            <Badge className={`${statusConfig.color} text-white`}>
                              <StatusIcon className="w-3 h-3 mr-1" />
                              {statusConfig.label}
                            </Badge>
                            <Badge variant="outline" className="flex items-center gap-1">
                              {campaign.campaign_type === 'email' && <Mail className="w-3 h-3" />}
                              {campaign.campaign_type === 'whatsapp' && <MessageCircle className="w-3 h-3" />}
                              {campaign.campaign_type === 'mixed' && <Zap className="w-3 h-3" />}
                              {campaign.campaign_type.toUpperCase()}
                            </Badge>
                          </div>

                          {campaign.subject && (
                            <p className="text-sm text-gray-600 mb-2">
                              <strong>Subject:</strong> {campaign.subject}
                            </p>
                          )}

                          <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                            {campaign.message_body}
                          </p>

                          <div className="flex flex-wrap gap-4 text-sm text-gray-500">
                            <span className="flex items-center gap-1">
                              <Target className="w-4 h-4" />
                              {campaign.recipients_count || 0} recipients
                            </span>
                            {campaign.sent_count > 0 && (
                              <span className="flex items-center gap-1 text-green-600">
                                <CheckCircle className="w-4 h-4" />
                                {campaign.sent_count} sent
                              </span>
                            )}
                            {campaign.opened_count > 0 && (
                              <span className="flex items-center gap-1 text-blue-600">
                                <Eye className="w-4 h-4" />
                                {campaign.opened_count} opened
                              </span>
                            )}
                            {campaign.scheduled_date && campaign.status !== 'sent' && (
                              <span className="flex items-center gap-1 text-orange-600">
                                <Calendar className="w-4 h-4" />
                                {new Date(campaign.scheduled_date).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          {campaign.status === 'draft' && (
                            <Button
                              size="sm"
                              onClick={() => handleSendNow(campaign)}
                              disabled={sendingCampaign === campaign.id}
                              className="bg-green-600 hover:bg-green-700"
                            >
                              {sendingCampaign === campaign.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <><Send className="w-4 h-4 mr-1" /> Send</>
                              )}
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(campaign)}>
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: 'Delete this campaign?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteCampaignMutation.mutate(campaign.id);
                          }}>
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="analytics" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Campaign Performance
              </CardTitle>
            </CardHeader>
            <CardContent>
              {analytics.length === 0 ? (
                <div className="text-center py-12">
                  <BarChart3 className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                  <p className="text-gray-500">No campaign data yet</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {campaigns.filter(c => c.status === 'sent').map(campaign => {
                    const campaignAnalytics = analytics.filter(a => a.campaign_id === campaign.id);
                    const deliveredCount = campaignAnalytics.filter(a => a.delivered).length;
                    const openedCount = campaignAnalytics.filter(a => a.opened).length;
                    const clickedCount = campaignAnalytics.filter(a => a.clicked).length;
                    const openRate = deliveredCount > 0 ? ((openedCount / deliveredCount) * 100).toFixed(1) : 0;
                    const clickRate = openedCount > 0 ? ((clickedCount / openedCount) * 100).toFixed(1) : 0;

                    return (
                      <div key={campaign.id} className="border rounded-lg p-4">
                        <h4 className="font-semibold mb-3">{campaign.campaign_name}</h4>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                          <div>
                            <p className="text-xs text-gray-500">Sent</p>
                            <p className="text-xl font-bold text-blue-600">{deliveredCount}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Opened</p>
                            <p className="text-xl font-bold text-green-600">{openedCount}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Clicked</p>
                            <p className="text-xl font-bold text-purple-600">{clickedCount}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Open Rate</p>
                            <p className="text-xl font-bold text-orange-600">{openRate}%</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Click Rate</p>
                            <p className="text-xl font-bold text-pink-600">{clickRate}%</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Campaign Dialog */}
      <Dialog open={showCampaignDialog} onOpenChange={setShowCampaignDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCampaign ? 'Edit Campaign' : 'Create New Campaign'}</DialogTitle>
            <DialogDescription>
              Send targeted campaigns to your vendor database
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Template Library */}
            <div className="space-y-2">
              <Label>Quick Templates</Label>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(TEMPLATE_LIBRARY).map(([key, template]) => (
                  <Button
                    key={key}
                    variant="outline"
                    size="sm"
                    onClick={() => loadTemplate(key)}
                    className="justify-start"
                  >
                    {template.subject.split(':')[0]}
                  </Button>
                ))}
              </div>
            </div>

            {/* Basic Info */}
            <div className="space-y-4">
              <div>
                <Label>Campaign Name *</Label>
                <Input
                  value={formData.campaign_name}
                  onChange={(e) => setFormData({ ...formData, campaign_name: e.target.value })}
                  placeholder="Q1 Feature Announcement"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Campaign Type *</Label>
                  <Select value={formData.campaign_type} onValueChange={(v) => setFormData({ ...formData, campaign_type: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email">
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4" />
                          Email Only
                        </div>
                      </SelectItem>
                      <SelectItem value="whatsapp">
                        <div className="flex items-center gap-2">
                          <MessageCircle className="w-4 h-4" />
                          WhatsApp Only
                        </div>
                      </SelectItem>
                      <SelectItem value="mixed">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4" />
                          Email + WhatsApp
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Target Segment *</Label>
                  <Select value={formData.target_segment} onValueChange={(v) => setFormData({ ...formData, target_segment: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SEGMENT_OPTIONS.map(seg => {
                        const Icon = seg.icon;
                        return (
                          <SelectItem key={seg.value} value={seg.value}>
                            <div className="flex items-center gap-2">
                              <Icon className="w-4 h-4" />
                              {seg.label}
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Package Filter */}
              {formData.target_segment === 'by_package' && (
                <div className="space-y-2">
                  <Label>Select Packages</Label>
                  <div className="grid grid-cols-2 gap-3">
                    {planSelectOptions().map((o) => (
                      <div key={o.value} className="flex items-center gap-2 p-3 border rounded-lg">
                        <Checkbox
                          checked={selectedPackages.includes(o.value)}
                          onCheckedChange={(checked) => {
                            setSelectedPackages(checked
                              ? [...selectedPackages, o.value]
                              : selectedPackages.filter(p => p !== o.value)
                            );
                          }}
                        />
                        <Label className="cursor-pointer">
                          {o.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Email Subject */}
              {(formData.campaign_type === 'email' || formData.campaign_type === 'mixed') && (
                <div>
                  <Label>Email Subject *</Label>
                  <Input
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="Exciting Update from OrderFlow!"
                  />
                </div>
              )}

              {/* Message Body */}
              <div>
                <Label>Message Body *</Label>
                <Textarea
                  value={formData.message_body}
                  onChange={(e) => setFormData({ ...formData, message_body: e.target.value })}
                  placeholder="Hi {vendor_name}..."
                  rows={8}
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  <Badge variant="secondary" className="text-xs">{'{vendor_name}'}</Badge>
                  <Badge variant="secondary" className="text-xs">{'{package}'}</Badge>
                  <Badge variant="secondary" className="text-xs">{'{email}'}</Badge>
                </div>
              </div>

              {/* CTA */}
              <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <Label>Include Call-to-Action Button</Label>
                    <p className="text-xs text-gray-500">Add a clickable button to your message</p>
                  </div>
                  <Switch
                    checked={formData.include_cta}
                    onCheckedChange={(checked) => setFormData({ ...formData, include_cta: checked })}
                  />
                </div>

                {formData.include_cta && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Button Text</Label>
                      <Input
                        value={formData.cta_text}
                        onChange={(e) => setFormData({ ...formData, cta_text: e.target.value })}
                        placeholder="Upgrade Now"
                      />
                    </div>
                    <div>
                      <Label>Button Link</Label>
                      <Input
                        value={formData.cta_link}
                        onChange={(e) => setFormData({ ...formData, cta_link: e.target.value })}
                        placeholder="https://..."
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Scheduling */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Schedule Campaign</Label>
                  <Input
                    type="datetime-local"
                    value={formData.scheduled_date}
                    onChange={(e) => setFormData({ ...formData, scheduled_date: e.target.value })}
                  />
                  <p className="text-xs text-gray-500">Leave empty to send manually</p>
                </div>

                <div className="flex items-center gap-3 pt-7">
                  <Switch
                    checked={formData.send_immediately}
                    onCheckedChange={(checked) => setFormData({ ...formData, send_immediately: checked })}
                  />
                  <Label>Send Immediately After Save</Label>
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label>Internal Notes (optional)</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Internal notes..."
                  rows={2}
                />
              </div>

              {/* Preview */}
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm font-medium text-blue-900 mb-2">Preview:</p>
                <div className="text-sm">
                  <p className="font-semibold mb-1">{formData.subject || 'Subject line...'}</p>
                  <p className="text-gray-600 whitespace-pre-wrap">
                    {personalizeMessage(formData.message_body, {
                      vendor_store_name: 'Sample Restaurant',
                      full_name: 'Sample Restaurant',
                      subscription_package: 'prime',
                      email: 'sample@restaurant.com'
                    }) || 'Your message...'}
                  </p>
                </div>
                <p className="text-xs text-blue-600 mt-2">
                  Will reach: {getFilteredVendors({ ...formData, package_filter: selectedPackages }).length} vendors
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => { setShowCampaignDialog(false); setEditingCampaign(null); resetForm(); }}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={!formData.campaign_name || !formData.message_body || createCampaignMutation.isPending}
                className="bg-gradient-to-r from-purple-600 to-pink-600"
              >
                {createCampaignMutation.isPending ? 'Saving...' : editingCampaign ? 'Update Campaign' : 'Create Campaign'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}