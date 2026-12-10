import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Megaphone, Tag, Gift, Percent, MessageCircle, Users, Send,
  Plus, Edit2, Trash2, Copy, Calendar, TrendingUp, Target,
  ShoppingBag, Clock, CheckCircle, Pause, Play, Eye, Zap
} from 'lucide-react';

const CAMPAIGN_TYPES = {
  discount: { label: 'Discount', icon: Percent, color: 'bg-blue-500' },
  bogo: { label: 'Buy One Get One', icon: Gift, color: 'bg-purple-500' },
  free_item: { label: 'Free Item', icon: ShoppingBag, color: 'bg-green-500' },
  free_delivery: { label: 'Free Delivery', icon: Zap, color: 'bg-orange-500' },
  bundle: { label: 'Bundle Deal', icon: Tag, color: 'bg-pink-500' },
  flash_sale: { label: 'Flash Sale', icon: Clock, color: 'bg-red-500' }
};

const STATUS_CONFIG = {
  draft: { label: 'Draft', color: 'bg-gray-500' },
  scheduled: { label: 'Scheduled', color: 'bg-blue-500' },
  active: { label: 'Active', color: 'bg-green-500' },
  paused: { label: 'Paused', color: 'bg-yellow-500' },
  ended: { label: 'Ended', color: 'bg-gray-400' }
};

export default function VendorMarketing() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('campaigns');
  const [showCampaignDialog, setShowCampaignDialog] = useState(false);
  const [showMessageDialog, setShowMessageDialog] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [previewMessage, setPreviewMessage] = useState('');

  const [campaignForm, setCampaignForm] = useState({
    name: '',
    type: 'discount',
    discount_type: 'percentage',
    discount_value: 10,
    minimum_order: 0,
    start_date: '',
    end_date: '',
    description: '',
    coupon_code: '',
    status: 'draft',
    target_segment: 'all',
    applicable_items: [],
    applicable_categories: [],
    per_customer_limit: 1,
    usage_limit: null
  });

  const [messageForm, setMessageForm] = useState({
    name: '',
    message_template: '',
    target_audience: 'all'
  });

  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: campaigns = [] } = useQuery({
    queryKey: ['promo-campaigns', user?.id],
    queryFn: () => base44.entities.PromoCampaign.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id,
    staleTime: 30 * 1000
  });

  const { data: messages = [] } = useQuery({
    queryKey: ['marketing-messages', user?.id],
    queryFn: () => base44.entities.MarketingMessage.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id,
    staleTime: 30 * 1000
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['vendor-customers', user?.id],
    queryFn: () => base44.entities.Customer.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 60 * 1000
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['vendor-menu', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000
  });

  // Campaign mutations
  const createCampaignMutation = useMutation({
    mutationFn: (data) => base44.entities.PromoCampaign.create({ ...data, vendor_id: user.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promo-campaigns'] });
      setShowCampaignDialog(false);
      resetCampaignForm();
    }
  });

  const updateCampaignMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.PromoCampaign.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promo-campaigns'] });
      setShowCampaignDialog(false);
      setEditingCampaign(null);
    }
  });

  const deleteCampaignMutation = useMutation({
    mutationFn: (id) => base44.entities.PromoCampaign.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['promo-campaigns'] })
  });

  // Message mutations
  const createMessageMutation = useMutation({
    mutationFn: (data) => base44.entities.MarketingMessage.create({ ...data, vendor_id: user.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-messages'] });
      setShowMessageDialog(false);
      resetMessageForm();
    }
  });

  const updateMessageMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.MarketingMessage.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-messages'] });
      setShowMessageDialog(false);
      setEditingMessage(null);
    }
  });

  const deleteMessageMutation = useMutation({
    mutationFn: (id) => base44.entities.MarketingMessage.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['marketing-messages'] })
  });

  const resetCampaignForm = () => {
    setCampaignForm({
      name: '',
      type: 'discount',
      discount_type: 'percentage',
      discount_value: 10,
      minimum_order: 0,
      start_date: '',
      end_date: '',
      description: '',
      coupon_code: '',
      status: 'draft',
      target_segment: 'all',
      applicable_items: [],
      applicable_categories: [],
      per_customer_limit: 1,
      usage_limit: null
    });
  };

  const resetMessageForm = () => {
    setMessageForm({ name: '', message_template: '', target_audience: 'all' });
    setSelectedCustomers([]);
  };

  const handleEditCampaign = (campaign) => {
    setEditingCampaign(campaign);
    setCampaignForm({
      name: campaign.name || '',
      type: campaign.type || 'discount',
      discount_type: campaign.discount_type || 'percentage',
      discount_value: campaign.discount_value || 0,
      minimum_order: campaign.minimum_order || 0,
      start_date: campaign.start_date || '',
      end_date: campaign.end_date || '',
      description: campaign.description || '',
      coupon_code: campaign.coupon_code || '',
      status: campaign.status || 'draft',
      target_segment: campaign.target_segment || 'all',
      applicable_items: campaign.applicable_items || [],
      applicable_categories: campaign.applicable_categories || [],
      per_customer_limit: campaign.per_customer_limit || 1,
      usage_limit: campaign.usage_limit || null
    });
    setShowCampaignDialog(true);
  };

  const handleSaveCampaign = () => {
    const code = campaignForm.coupon_code || generateCouponCode();
    const data = { ...campaignForm, coupon_code: code };
    
    if (editingCampaign) {
      updateCampaignMutation.mutate({ id: editingCampaign.id, data });
    } else {
      createCampaignMutation.mutate(data);
    }
  };

  const generateCouponCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  };

  const handleEditMessage = (msg) => {
    setEditingMessage(msg);
    setMessageForm({
      name: msg.name || '',
      message_template: msg.message_template || '',
      target_audience: msg.target_audience || 'all'
    });
    setShowMessageDialog(true);
  };

  const handleSaveMessage = () => {
    const data = { ...messageForm, recipients_count: getFilteredCustomers().length };
    if (editingMessage) {
      updateMessageMutation.mutate({ id: editingMessage.id, data });
    } else {
      createMessageMutation.mutate(data);
    }
  };

  const getFilteredCustomers = () => {
    let filtered = [...customers];
    
    switch (messageForm.target_audience) {
      case 'active':
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        filtered = filtered.filter(c => c.last_order_date && new Date(c.last_order_date) >= thirtyDaysAgo);
        break;
      case 'inactive':
        const sixtyDaysAgo = new Date();
        sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
        filtered = filtered.filter(c => !c.last_order_date || new Date(c.last_order_date) < sixtyDaysAgo);
        break;
      case 'high_value':
        filtered = filtered.filter(c => (c.total_spent || 0) >= 5000);
        break;
      case 'new':
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        filtered = filtered.filter(c => new Date(c.created_date) >= sevenDaysAgo);
        break;
    }
    
    return filtered.filter(c => c.customer_phone);
  };

  const sendWhatsAppMessages = async (message) => {
    const targetCustomers = getFilteredCustomers();
    let sentCount = 0;

    for (const customer of targetCustomers) {
      const personalizedMsg = message.message_template
        .replace(/{name}/g, customer.customer_name || 'Valued Customer')
        .replace(/{store}/g, user?.vendor_store_name || 'Our Store');

      const phone = customer.customer_phone.replace(/\D/g, '');
      const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(personalizedMsg)}`;
      
      // Open WhatsApp in new tab (one at a time for user to send)
      window.open(whatsappUrl, '_blank');
      sentCount++;
      
      // Brief delay between opens
      await new Promise(r => setTimeout(r, 500));
    }

    // Update message stats
    await base44.entities.MarketingMessage.update(message.id, {
      status: 'sent',
      sent_count: sentCount,
      sent_date: new Date().toISOString()
    });

    queryClient.invalidateQueries({ queryKey: ['marketing-messages'] });
    toast.success(`Opened WhatsApp for ${sentCount} customers`);
  };

  const toggleCampaignStatus = async (campaign) => {
    const newStatus = campaign.status === 'active' ? 'paused' : 'active';
    await base44.entities.PromoCampaign.update(campaign.id, { status: newStatus });
    queryClient.invalidateQueries({ queryKey: ['promo-campaigns'] });
  };

  // Stats
  const activeCampaigns = campaigns.filter(c => c.status === 'active').length;
  const totalRedemptions = campaigns.reduce((sum, c) => sum + (c.usage_count || 0), 0);
  const messagesSent = messages.reduce((sum, m) => sum + (m.sent_count || 0), 0);

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Megaphone className="w-8 h-8 text-purple-600" />
            Marketing Hub
          </h1>
          <p className="text-gray-600">Create campaigns and reach your customers</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-600 font-medium">Active Campaigns</p>
                <p className="text-2xl font-bold text-purple-900">{activeCampaigns}</p>
              </div>
              <Tag className="w-8 h-8 text-purple-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-green-600 font-medium">Redemptions</p>
                <p className="text-2xl font-bold text-green-900">{totalRedemptions}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-blue-600 font-medium">Customers</p>
                <p className="text-2xl font-bold text-blue-900">{customers.length}</p>
              </div>
              <Users className="w-8 h-8 text-blue-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-orange-600 font-medium">Messages Sent</p>
                <p className="text-2xl font-bold text-orange-900">{messagesSent}</p>
              </div>
              <Send className="w-8 h-8 text-orange-500 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2 max-w-md">
          <TabsTrigger value="campaigns" className="flex items-center gap-2">
            <Tag className="w-4 h-4" />
            Campaigns
          </TabsTrigger>
          <TabsTrigger value="whatsapp" className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4" />
            WhatsApp Marketing
          </TabsTrigger>
        </TabsList>

        {/* Campaigns Tab */}
        <TabsContent value="campaigns" className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold">Promotional Campaigns</h2>
            <Button onClick={() => { resetCampaignForm(); setEditingCampaign(null); setShowCampaignDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              New Campaign
            </Button>
          </div>

          {campaigns.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <Tag className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                <p className="text-gray-500 mb-4">No campaigns yet</p>
                <Button onClick={() => setShowCampaignDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Campaign
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {campaigns.map(campaign => {
                const typeConfig = CAMPAIGN_TYPES[campaign.type] || CAMPAIGN_TYPES.discount;
                const statusConfig = STATUS_CONFIG[campaign.status] || STATUS_CONFIG.draft;
                const TypeIcon = typeConfig.icon;

                return (
                  <Card key={campaign.id} className="hover:shadow-lg transition">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className={`w-10 h-10 ${typeConfig.color} rounded-lg flex items-center justify-center`}>
                          <TypeIcon className="w-5 h-5 text-white" />
                        </div>
                        <Badge className={`${statusConfig.color} text-white`}>
                          {statusConfig.label}
                        </Badge>
                      </div>
                      <CardTitle className="text-lg mt-2">{campaign.name}</CardTitle>
                      <CardDescription>{typeConfig.label}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-500">Discount</span>
                        <span className="font-semibold">
                          {campaign.discount_type === 'percentage' 
                            ? `${campaign.discount_value}%` 
                            : `${user?.vendor_currency || 'PKR'} ${campaign.discount_value}`}
                        </span>
                      </div>
                      
                      {campaign.coupon_code && (
                        <div className="flex items-center justify-between">
                          <span className="text-gray-500 text-sm">Code</span>
                          <div className="flex items-center gap-2">
                            <code className="bg-gray-100 px-2 py-1 rounded text-sm font-mono">
                              {campaign.coupon_code}
                            </code>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                navigator.clipboard.writeText(campaign.coupon_code);
                                toast.success('Code copied!');
                              }}
                            >
                              <Copy className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-500">Used</span>
                        <span>{campaign.usage_count || 0} times</span>
                      </div>

                      {campaign.target_segment && campaign.target_segment !== 'all' && (
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            <Target className="w-3 h-3 mr-1" />
                            {campaign.target_segment}
                          </Badge>
                        </div>
                      )}

                      {(campaign.impressions || campaign.clicks || campaign.conversions) && (
                        <div className="flex gap-3 text-xs text-gray-600">
                          {campaign.impressions > 0 && <span>👁 {campaign.impressions}</span>}
                          {campaign.clicks > 0 && <span>🖱 {campaign.clicks}</span>}
                          {campaign.conversions > 0 && <span>✅ {campaign.conversions}</span>}
                        </div>
                      )}

                      {(campaign.start_date || campaign.end_date) && (
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <Calendar className="w-3 h-3" />
                          {campaign.start_date && new Date(campaign.start_date).toLocaleDateString()}
                          {campaign.start_date && campaign.end_date && ' - '}
                          {campaign.end_date && new Date(campaign.end_date).toLocaleDateString()}
                        </div>
                      )}

                      <div className="flex gap-2 pt-2 border-t">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => toggleCampaignStatus(campaign)}
                        >
                          {campaign.status === 'active' ? (
                            <><Pause className="w-4 h-4 mr-1" /> Pause</>
                          ) : (
                            <><Play className="w-4 h-4 mr-1" /> Activate</>
                          )}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleEditCampaign(campaign)}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteCampaignMutation.mutate(campaign.id)}>
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* WhatsApp Marketing Tab */}
        <TabsContent value="whatsapp" className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold">WhatsApp Marketing</h2>
            <Button onClick={() => { resetMessageForm(); setEditingMessage(null); setShowMessageDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              New Message
            </Button>
          </div>

          {/* Quick Templates */}
          <Card className="border-2 border-green-200 bg-green-50">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Zap className="w-5 h-5 text-green-600" />
                Quick Templates
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-3">
                {[
                  { name: 'New Offer', template: '🎉 Hi {name}! We have an exciting offer for you at {store}! Get special discounts on your next order. Order now!' },
                  { name: 'We Miss You', template: '👋 Hi {name}! It\'s been a while since your last visit to {store}. We miss you! Come back and enjoy a special discount.' },
                  { name: 'Thank You', template: '❤️ Thank you {name} for being a valued customer of {store}! Here\'s a special reward just for you.' }
                ].map((tpl, i) => (
                  <Button
                    key={i}
                    variant="outline"
                    className="h-auto py-3 justify-start text-left"
                    onClick={() => {
                      setMessageForm({ ...messageForm, name: tpl.name, message_template: tpl.template });
                      setShowMessageDialog(true);
                    }}
                  >
                    <div>
                      <p className="font-medium">{tpl.name}</p>
                      <p className="text-xs text-gray-500 line-clamp-2">{tpl.template}</p>
                    </div>
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Messages List */}
          {messages.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <MessageCircle className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                <p className="text-gray-500 mb-4">No marketing messages yet</p>
                <Button onClick={() => setShowMessageDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Message
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {messages.map(msg => (
                <Card key={msg.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold">{msg.name}</h3>
                          <Badge className={msg.status === 'sent' ? 'bg-green-500' : 'bg-gray-500'}>
                            {msg.status}
                          </Badge>
                          <Badge variant="outline">
                            <Target className="w-3 h-3 mr-1" />
                            {msg.target_audience}
                          </Badge>
                        </div>
                        <p className="text-sm text-gray-600 line-clamp-2">{msg.message_template}</p>
                        <div className="flex gap-4 mt-2 text-xs text-gray-500">
                          <span>Recipients: {msg.recipients_count || 0}</span>
                          {msg.sent_count > 0 && <span>Sent: {msg.sent_count}</span>}
                          {msg.sent_date && <span>Date: {new Date(msg.sent_date).toLocaleDateString()}</span>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700"
                          onClick={() => sendWhatsAppMessages(msg)}
                        >
                          <Send className="w-4 h-4 mr-1" />
                          Send
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleEditMessage(msg)}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteMessageMutation.mutate(msg.id)}>
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Campaign Dialog */}
      <Dialog open={showCampaignDialog} onOpenChange={setShowCampaignDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingCampaign ? 'Edit Campaign' : 'Create Campaign'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Campaign Name *</Label>
              <Input
                value={campaignForm.name}
                onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                placeholder="Summer Sale"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={campaignForm.type} onValueChange={(v) => setCampaignForm({ ...campaignForm, type: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CAMPAIGN_TYPES).map(([key, config]) => (
                      <SelectItem key={key} value={key}>{config.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={campaignForm.status} onValueChange={(v) => setCampaignForm({ ...campaignForm, status: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                      <SelectItem key={key} value={key}>{config.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Discount Type</Label>
                <Select value={campaignForm.discount_type} onValueChange={(v) => setCampaignForm({ ...campaignForm, discount_type: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="fixed">Fixed Amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Discount Value</Label>
                <Input
                  type="number"
                  value={campaignForm.discount_value}
                  onChange={(e) => setCampaignForm({ ...campaignForm, discount_value: parseFloat(e.target.value) || 0 })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Minimum Order Amount</Label>
              <Input
                type="number"
                value={campaignForm.minimum_order}
                onChange={(e) => setCampaignForm({ ...campaignForm, minimum_order: parseFloat(e.target.value) || 0 })}
                placeholder="0"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={campaignForm.start_date}
                  onChange={(e) => setCampaignForm({ ...campaignForm, start_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={campaignForm.end_date}
                  onChange={(e) => setCampaignForm({ ...campaignForm, end_date: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Coupon Code (auto-generated if empty)</Label>
              <Input
                value={campaignForm.coupon_code}
                onChange={(e) => setCampaignForm({ ...campaignForm, coupon_code: e.target.value.toUpperCase() })}
                placeholder="SUMMER20"
              />
            </div>

            <div className="space-y-2">
              <Label>Target Segment</Label>
              <Select value={campaignForm.target_segment} onValueChange={(v) => setCampaignForm({ ...campaignForm, target_segment: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Customers</SelectItem>
                  <SelectItem value="new">New Customers (first order)</SelectItem>
                  <SelectItem value="returning">Returning Customers</SelectItem>
                  <SelectItem value="vip">VIP (high spenders)</SelectItem>
                  <SelectItem value="inactive">Inactive (60+ days)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Per Customer Limit</Label>
                <Input
                  type="number"
                  value={campaignForm.per_customer_limit}
                  onChange={(e) => setCampaignForm({ ...campaignForm, per_customer_limit: parseInt(e.target.value) || 1 })}
                  min="1"
                />
              </div>
              <div className="space-y-2">
                <Label>Total Usage Limit</Label>
                <Input
                  type="number"
                  value={campaignForm.usage_limit || ''}
                  onChange={(e) => setCampaignForm({ ...campaignForm, usage_limit: e.target.value ? parseInt(e.target.value) : null })}
                  placeholder="Unlimited"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={campaignForm.description}
                onChange={(e) => setCampaignForm({ ...campaignForm, description: e.target.value })}
                placeholder="Get 20% off on all orders..."
                rows={2}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowCampaignDialog(false)}>Cancel</Button>
            <Button onClick={handleSaveCampaign} disabled={!campaignForm.name}>
              {editingCampaign ? 'Update' : 'Create'} Campaign
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Message Dialog */}
      <Dialog open={showMessageDialog} onOpenChange={setShowMessageDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMessage ? 'Edit Message' : 'Create Message'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Message Name *</Label>
              <Input
                value={messageForm.name}
                onChange={(e) => setMessageForm({ ...messageForm, name: e.target.value })}
                placeholder="Weekly Offer"
              />
            </div>

            <div className="space-y-2">
              <Label>Target Audience</Label>
              <Select value={messageForm.target_audience} onValueChange={(v) => setMessageForm({ ...messageForm, target_audience: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Customers ({customers.filter(c => c.customer_phone).length})</SelectItem>
                  <SelectItem value="active">Active (ordered in 30 days)</SelectItem>
                  <SelectItem value="inactive">Inactive (60+ days)</SelectItem>
                  <SelectItem value="high_value">High Value (5000+ spent)</SelectItem>
                  <SelectItem value="new">New Customers (7 days)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">
                Selected: {getFilteredCustomers().length} customers with phone numbers
              </p>
            </div>

            <div className="space-y-2">
              <Label>Message Template *</Label>
              <Textarea
                value={messageForm.message_template}
                onChange={(e) => setMessageForm({ ...messageForm, message_template: e.target.value })}
                placeholder="Hi {name}! Check out our new offers at {store}..."
                rows={4}
              />
              <p className="text-xs text-gray-500">
                Use {'{name}'} for customer name, {'{store}'} for your store name
              </p>
            </div>

            {/* Preview */}
            {messageForm.message_template && (
              <div className="p-3 bg-green-50 rounded-lg border border-green-200">
                <p className="text-xs text-green-600 mb-1 font-medium">Preview:</p>
                <p className="text-sm">
                  {messageForm.message_template
                    .replace(/{name}/g, 'John')
                    .replace(/{store}/g, user?.vendor_store_name || 'Your Store')}
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowMessageDialog(false)}>Cancel</Button>
            <Button onClick={handleSaveMessage} disabled={!messageForm.name || !messageForm.message_template}>
              {editingMessage ? 'Update' : 'Save'} Message
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}