import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { orderNetContribution } from '@/lib/revenue';
// The same phone rule the server matches on: the same number typed differently
// is the same person, never a second customer record.
import { normalizePhone } from '@/lib/customerIdentity';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, Users, Search, TrendingUp, DollarSign, ShoppingBag,
  Phone, Mail, MapPin, Calendar, Edit2, Save, X, Filter, SortAsc, SortDesc, MessageCircle,
  Plus, Trash2, FileText, Send, Settings, CheckSquare, Square
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { format } from 'date-fns';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { persistVendorData } from '@/lib/vendorPersist';

export default function CRM() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notes, setNotes] = useState('');
  const [filterBy, setFilterBy] = useState('all');
  const [sortBy, setSortBy] = useState('total_spent');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showTemplateManager, setShowTemplateManager] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [customerForWhatsApp, setCustomerForWhatsApp] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [templateForm, setTemplateForm] = useState({ name: '', message: '' });
  const [showBulkWhatsApp, setShowBulkWhatsApp] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [targetAudience, setTargetAudience] = useState('all');
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { effectiveUser } = useEffectiveVendor();

  useEffect(() => {
    if (effectiveUser) {
      setUser(effectiveUser);
      const savedTemplates = effectiveUser.crm_whatsapp_templates || [];
      setTemplates(savedTemplates);
    }
  }, [effectiveUser]);

  const saveTemplates = async (newTemplates) => {
    setTemplates(newTemplates);
    if (user?._is_unclaimed_listing) return; // no User record to persist to for unclaimed listings
    await persistVendorData(user, { crm_whatsapp_templates: newTemplates });
  };

  const handleSaveTemplate = () => {
    if (!templateForm.name || !templateForm.message) return;
    
    let newTemplates;
    if (editingTemplate !== null) {
      newTemplates = templates.map((t, i) => i === editingTemplate ? templateForm : t);
    } else {
      if (templates.length >= 10) {
        toast.info('Maximum 10 templates allowed');
        return;
      }
      newTemplates = [...templates, templateForm];
    }
    saveTemplates(newTemplates);
    setTemplateForm({ name: '', message: '' });
    setEditingTemplate(null);
  };

  const handleDeleteTemplate = (index) => {
    const newTemplates = templates.filter((_, i) => i !== index);
    saveTemplates(newTemplates);
  };

  const sendWhatsAppWithTemplate = (template, customer) => {
    const message = template.message.replace(/\{name\}/gi, customer.customer_name || 'Valued Customer');
    window.open(`https://wa.me/${customer.customer_phone?.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank');
    setShowTemplateSelector(false);
    setCustomerForWhatsApp(null);
  };

  const getTargetedCustomers = () => {
    let targetList = [];
    switch (targetAudience) {
      case 'all':
        targetList = customers;
        break;
      case 'vip':
        targetList = customers.filter(c => c.total_spent > 5000);
        break;
      case 'regular':
        targetList = customers.filter(c => c.total_orders >= 5);
        break;
      case 'new':
        targetList = customers.filter(c => c.total_orders <= 2);
        break;
      case 'selected':
        targetList = customers.filter(c => selectedCustomers.includes(c.id));
        break;
      default:
        targetList = customers;
    }
    // CRITICAL: Only include customers who have placed at least 1 order (to avoid WhatsApp blocking)
    return targetList.filter(c => c.total_orders > 0);
  };

  const toggleCustomerSelection = (customerId) => {
    setSelectedCustomers(prev => 
      prev.includes(customerId) 
        ? prev.filter(id => id !== customerId)
        : [...prev, customerId]
    );
  };

  const selectAllFiltered = () => {
    const eligibleIds = filteredCustomers.filter(c => c.total_orders > 0).map(c => c.id);
    setSelectedCustomers(eligibleIds);
  };

  const clearSelection = () => {
    setSelectedCustomers([]);
  };

  const handleSendBulk = async () => {
    const targetCustomers = getTargetedCustomers();
    if (targetCustomers.length === 0) {
      toast.info('No customers match the selected criteria');
      return;
    }
    if (!selectedTemplate) {
      toast.info('Please select a template');
      return;
    }

    const template = templates[selectedTemplate];
    const confirmMsg = `Send "${template.name}" to ${targetCustomers.length} customers?`;
    if (!await confirmDialog({ title: 'Please confirm', body: confirmMsg, tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) return;

    // Open WhatsApp chats sequentially with delays
    targetCustomers.forEach((customer, index) => {
      setTimeout(() => {
        const message = template.message.replace(/\{name\}/gi, customer.customer_name || 'Valued Customer');
        window.open(`https://wa.me/${customer.customer_phone?.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank');
      }, index * 1500); // 1.5 second delay between each
    });

    setShowBulkWhatsApp(false);
    toast.info(`Opening ${targetCustomers.length} WhatsApp chats...`);
  };

  const { data: orders = [] } = useQuery({
    queryKey: ['crm-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id }, '-created_date', 1000),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  });

  // Customers are aggregated SERVER-SIDE across the vendor's Restaurant Group
  // (syncGroupCustomers): ONE profile per person, built from the orders of every
  // member store. A standalone vendor's scope is its own id, so it sees exactly
  // the same rows as before, and legacy per-vendor rows are re-keyed rather
  // than duplicated.
  const { data: crmScope } = useQuery({
    queryKey: ['crm-customers', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('syncGroupCustomers', {});
      return res?.data || { customers: [], scope: { is_grouped: false } };
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000
  });
  const customers = crmScope?.customers || [];

  // Sync customers from orders - optimized with debounce
  useEffect(() => {
    // Grouped stores are aggregated SERVER-SIDE across every member
    // (syncGroupCustomers). Running the local per-vendor sync on top would
    // overwrite the pooled totals with this store's share only.
    if (crmScope?.scope?.is_grouped) return;
    if (!user?.id || orders.length === 0) return;

    const timeoutId = setTimeout(async () => {
      const customerMap = new Map();

      // Aggregate order data by customer phone
      orders.forEach(order => {
        // Grouped on the comparable form, so "+92 300 1234567" and
        // "03001234567" can never open two customers in the book.
        const phone = normalizePhone(order.customer_phone);
        if (!phone || order.customer_phone === 'N/A') return;

        if (!customerMap.has(phone)) {
          customerMap.set(phone, {
            customer_name: order.customer_name || 'Unknown',
            customer_phone: phone,
            customer_email: order.customer_email || '',
            customer_address: order.customer_address || '',
            total_orders: 0,
            total_spent: 0,
            orders: []
          });
        }

        const customer = customerMap.get(phone);
        customer.total_orders++;
        customer.total_spent += orderNetContribution(order);
        customer.orders.push(order);
      });

      // Only sync customers that don't exist or need updating
      const syncPromises = [];
      for (const [phone, data] of customerMap) {
        const existingCustomer = customers.find(c => normalizePhone(c.customer_phone) === phone);
        
        const customerData = {
          vendor_id: user.id,
          customer_name: data.customer_name,
          customer_phone: data.customer_phone,
          customer_email: data.customer_email || existingCustomer?.customer_email || '',
          customer_address: data.customer_address || existingCustomer?.customer_address || '',
          total_orders: data.total_orders,
          total_spent: data.total_spent,
          average_order_value: data.total_spent / data.total_orders,
          last_order_date: data.orders[0].created_date,
          first_order_date: data.orders[data.orders.length - 1].created_date,
          notes: existingCustomer?.notes || '',
          tags: existingCustomer?.tags || []
        };

        // Only update if data changed (total_orders or total_spent are primary dynamic fields)
        if (!existingCustomer || 
            existingCustomer.total_orders !== customerData.total_orders || 
            existingCustomer.total_spent !== customerData.total_spent ||
            existingCustomer.last_order_date !== customerData.last_order_date) { // Also check last order date
          if (existingCustomer) {
            syncPromises.push(base44.entities.Customer.update(existingCustomer.id, customerData));
          } else {
            syncPromises.push(base44.entities.Customer.create(customerData));
          }
        }
      }

      if (syncPromises.length > 0) {
        await Promise.all(syncPromises);
        queryClient.invalidateQueries({ queryKey: ['crm-customers'] });
      }
    }, 1000); // Debounce for 1 second

    return () => clearTimeout(timeoutId); // Cleanup function for debounce
  }, [orders.length, user?.id, customers]); // Added 'customers' to dependencies to correctly compare against existingCustomer

  const updateNotesMutation = useMutation({
    mutationFn: ({ id, notes }) => base44.entities.Customer.update(id, { notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-customers'] });
      setEditingNotes(false);
    }
  });

  // Filter and sort customers
  const filteredCustomers = useMemo(() => {
    let filtered = customers.filter(c => {
      const matchesSearch = 
        c.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.customer_phone?.includes(searchQuery) ||
        c.customer_email?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesFilter = 
        filterBy === 'all' ||
        (filterBy === 'vip' && c.total_spent > 5000) ||
        (filterBy === 'regular' && c.total_orders >= 5) ||
        (filterBy === 'new' && c.total_orders <= 2);

      return matchesSearch && matchesFilter;
    });

    // Sort
    filtered.sort((a, b) => {
      let aVal = a[sortBy] || 0;
      let bVal = b[sortBy] || 0;

      if (sortBy === 'customer_name') {
        aVal = (a.customer_name || '').toLowerCase();
        bVal = (b.customer_name || '').toLowerCase();
        return sortOrder === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
      } else if (sortBy === 'last_order_date') {
        // Handle dates
        const dateA = a.last_order_date ? new Date(a.last_order_date).getTime() : 0;
        const dateB = b.last_order_date ? new Date(b.last_order_date).getTime() : 0;
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
      }


      return sortOrder === 'desc' ? bVal - aVal : aVal - bVal;
    });

    return filtered;
  }, [customers, searchQuery, filterBy, sortBy, sortOrder]);

  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    // The order's customer_id is the real link; the normalized phone still
    // catches orders recorded before it existed.
    const phone = normalizePhone(selectedCustomer.customer_phone);
    return orders.filter(o =>
      (selectedCustomer.id && o.customer_id === selectedCustomer.id) ||
      (phone && normalizePhone(o.customer_phone) === phone)
    )
      .sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
  }, [selectedCustomer, orders]);

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const currency = user.vendor_currency || 'PKR';

  // Stats
  const stats = {
    total: customers.length,
    vip: customers.filter(c => c.total_spent > 5000).length,
    regular: customers.filter(c => c.total_orders >= 5).length,
    totalRevenue: customers.reduce((sum, c) => sum + (c.total_spent || 0), 0)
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
              <Users className="w-8 h-8 text-blue-600" />
              Customer Relationship Management
            </h1>
            <p className="text-gray-600">Manage your customer relationships and insights</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowTemplateManager(true)}>
            <FileText className="w-4 h-4 mr-2" />
            Manage Templates
          </Button>
          <Button 
            className="bg-green-600 hover:bg-green-700"
            onClick={() => {
              if (templates.length === 0) {
                toast.info('Please create at least one template first');
                setShowTemplateManager(true);
                return;
              }
              setShowBulkWhatsApp(true);
            }}
          >
            <Send className="w-4 h-4 mr-2" />
            Send to Customers
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
            <Users className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="border-2 border-yellow-200 bg-gradient-to-br from-yellow-50 to-yellow-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">VIP Customers</CardTitle>
            <TrendingUp className="w-4 h-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.vip}</div>
            <p className="text-xs text-yellow-700">&gt; {currency} 5,000 spent</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Regular Customers</CardTitle>
            <ShoppingBag className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.regular}</div>
            <p className="text-xs text-green-700">5+ orders</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency} {stats.totalRevenue.toFixed(0)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Search */}
      <Card>
        <CardHeader>
          <CardTitle>Customer List</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4 flex-wrap items-center">
            <div className="flex-1 relative min-w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by name, phone, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {selectedCustomers.length > 0 && (
              <div className="flex gap-2 items-center">
                <Badge className="bg-blue-600">
                  {selectedCustomers.length} selected
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={clearSelection}
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  className="bg-green-600 hover:bg-green-700"
                  onClick={() => {
                    if (templates.length === 0) {
                      toast.info('Please create at least one template first');
                      setShowTemplateManager(true);
                      return;
                    }
                    setTargetAudience('selected');
                    setShowBulkWhatsApp(true);
                  }}
                >
                  <Send className="w-4 h-4 mr-2" />
                  Send to Selected
                </Button>
              </div>
            )}

            <Button
              size="sm"
              variant="outline"
              onClick={selectedCustomers.length === filteredCustomers.filter(c => c.total_orders > 0).length ? clearSelection : selectAllFiltered}
            >
              {selectedCustomers.length === filteredCustomers.filter(c => c.total_orders > 0).length ? (
                <>
                  <Square className="w-4 h-4 mr-2" />
                  Deselect All
                </>
              ) : (
                <>
                  <CheckSquare className="w-4 h-4 mr-2" />
                  Select All
                </>
              )}
            </Button>

            <Select value={filterBy} onValueChange={setFilterBy}>
              <SelectTrigger className="w-40">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Filter by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Customers</SelectItem>
                <SelectItem value="vip">VIP (&gt; {currency} 5k)</SelectItem>
                <SelectItem value="regular">Regular (5+ orders)</SelectItem>
                <SelectItem value="new">New (≤ 2 orders)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="total_spent">Total Spent</SelectItem>
                <SelectItem value="total_orders">Total Orders</SelectItem>
                <SelectItem value="customer_name">Name</SelectItem>
                <SelectItem value="last_order_date">Last Order</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
            >
              {sortOrder === 'desc' ? <SortDesc className="w-4 h-4" /> : <SortAsc className="w-4 h-4" />}
            </Button>
          </div>

          {/* Customer Cards */}
          {filteredCustomers.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="text-lg font-semibold mb-2">No customers found</p>
              <p className="text-sm">Customers will appear here once they place orders</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCustomers.map(customer => {
                const isEligible = customer.total_orders > 0;
                const isSelected = selectedCustomers.includes(customer.id);
                
                return (
                  <Card
                    key={customer.id}
                    className={`border-2 transition ${
                      isSelected ? 'border-blue-500 bg-blue-50' : 'hover:border-blue-300'
                    } ${!isEligible ? 'opacity-50' : ''}`}
                  >
                    <CardContent className="p-5">
                      <div className="flex items-start gap-4">
                        {/* Checkbox */}
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isEligible) toggleCustomerSelection(customer.id);
                          }}
                          className="cursor-pointer mt-1"
                        >
                          <Checkbox 
                            checked={isSelected}
                            disabled={!isEligible}
                          />
                        </div>

                        {/* Avatar */}
                        <div 
                          className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-xl flex-shrink-0 cursor-pointer"
                          onClick={() => setSelectedCustomer(customer)}
                        >
                          {customer.customer_name?.charAt(0).toUpperCase() || 'C'}
                        </div>

                        {/* Customer Info */}
                        <div 
                          className="flex-1 cursor-pointer min-w-0"
                          onClick={() => setSelectedCustomer(customer)}
                        >
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-lg mb-1 truncate">{customer.customer_name || 'Unknown'}</h3>
                              <p className="text-sm text-gray-600 flex items-center gap-1.5 mb-1">
                                <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                                <span>{customer.customer_phone}</span>
                              </p>
                              {customer.customer_email && (
                                <p className="text-xs text-gray-500 flex items-center gap-1.5 truncate">
                                  <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span className="truncate">{customer.customer_email}</span>
                                </p>
                              )}
                            </div>
                            
                            {/* Badges */}
                            <div className="flex flex-col gap-1.5 items-end flex-shrink-0">
                              {!isEligible && (
                                <Badge variant="destructive" className="text-xs">
                                  No Orders
                                </Badge>
                              )}
                              {customer.total_spent > 5000 && (
                                <Badge className="bg-yellow-500">VIP</Badge>
                              )}
                              {customer.total_orders >= 5 && customer.total_spent <= 5000 && (
                                <Badge className="bg-green-500">Regular</Badge>
                              )}
                              {customer.total_orders <= 2 && customer.total_orders > 0 && (
                                <Badge variant="secondary">New</Badge>
                              )}
                            </div>
                          </div>

                          {/* Stats Row */}
                          <div className="grid grid-cols-3 gap-4 mb-3 bg-gray-50 rounded-lg p-3">
                            <div>
                              <p className="text-xs text-gray-600 mb-0.5">Orders</p>
                              <p className="text-base font-bold text-blue-600">{customer.total_orders}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-600 mb-0.5">Total Spent</p>
                              <p className="text-base font-bold text-green-600">{currency} {customer.total_spent?.toFixed(0)}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-600 mb-0.5">Avg Order</p>
                              <p className="text-base font-bold text-purple-600">{currency} {customer.average_order_value?.toFixed(0)}</p>
                            </div>
                          </div>

                          {/* Last Order Date */}
                          {customer.last_order_date && (
                            <p className="text-xs text-gray-500 flex items-center gap-1.5 mb-3">
                              <Calendar className="w-3.5 h-3.5" />
                              Last order: {format(new Date(customer.last_order_date), 'MMM dd, yyyy')}
                            </p>
                          )}
                        </div>

                        {/* WhatsApp Button */}
                        <div className="flex-shrink-0">
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 h-10 px-4"
                            disabled={!isEligible}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (templates.length > 0) {
                                setCustomerForWhatsApp(customer);
                                setShowTemplateSelector(true);
                              } else {
                                const message = `Hi ${customer.customer_name || 'there'}! 👋\n\nWe have exciting offers just for you at ${user.vendor_store_name || 'our store'}!\n\nThank you for being a valued customer! 🙏`;
                                window.open(`https://wa.me/${customer.customer_phone?.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank');
                              }
                            }}
                          >
                            <MessageCircle className="w-4 h-4 mr-2" />
                            {isEligible ? 'Chat on WhatsApp' : 'No Orders'}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Template Manager Dialog */}
      <Dialog open={showTemplateManager} onOpenChange={setShowTemplateManager}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              WhatsApp Promo Templates
            </DialogTitle>
            <DialogDescription>
              Create up to 10 promo templates. Use {'{name}'} to auto-insert customer name.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Add/Edit Template Form */}
            <Card className="border-2 border-dashed">
              <CardContent className="pt-4 space-y-3">
                <Input
                  placeholder="Template name (e.g., Weekend Offer)"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                />
                <Textarea
                  placeholder="Message template... Use {name} to insert customer name automatically."
                  value={templateForm.message}
                  onChange={(e) => setTemplateForm({ ...templateForm, message: e.target.value })}
                  rows={4}
                />
                <div className="flex gap-2">
                  <Button onClick={handleSaveTemplate} disabled={!templateForm.name || !templateForm.message}>
                    <Save className="w-4 h-4 mr-2" />
                    {editingTemplate !== null ? 'Update' : 'Add'} Template
                  </Button>
                  {editingTemplate !== null && (
                    <Button variant="outline" onClick={() => { setEditingTemplate(null); setTemplateForm({ name: '', message: '' }); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Template List */}
            <div className="space-y-2">
              <p className="text-sm text-gray-600">{templates.length}/10 templates</p>
              {templates.length === 0 ? (
                <p className="text-center py-8 text-gray-500">No templates yet. Create your first promo template above.</p>
              ) : (
                templates.map((template, index) => (
                  <Card key={index} className="hover:border-blue-300 transition">
                    <CardContent className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <p className="font-semibold">{template.name}</p>
                          <p className="text-sm text-gray-600 whitespace-pre-wrap line-clamp-2">{template.message}</p>
                        </div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => { setEditingTemplate(index); setTemplateForm(template); }}>
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-600" onClick={() => handleDeleteTemplate(index)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Template Selector Dialog */}
      <Dialog open={showTemplateSelector} onOpenChange={setShowTemplateSelector}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-600" />
              Select Message Template
            </DialogTitle>
            <DialogDescription>
              Sending to: {customerForWhatsApp?.customer_name || 'Customer'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {templates.map((template, index) => (
              <Button
                key={index}
                variant="outline"
                className="w-full h-auto py-3 text-left justify-start flex-col items-start"
                onClick={() => sendWhatsAppWithTemplate(template, customerForWhatsApp)}
              >
                <span className="font-semibold">{template.name}</span>
                <span className="text-xs text-gray-500 line-clamp-2 whitespace-pre-wrap">
                  {template.message.replace(/\{name\}/gi, customerForWhatsApp?.customer_name || 'Customer')}
                </span>
              </Button>
            ))}

            <div className="border-t pt-3 mt-3">
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  const message = `Hi ${customerForWhatsApp?.customer_name || 'there'}! 👋`;
                  window.open(`https://wa.me/${customerForWhatsApp?.customer_phone?.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank');
                  setShowTemplateSelector(false);
                }}
              >
                <Send className="w-4 h-4 mr-2" />
                Send Custom Message
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk WhatsApp Dialog */}
      <Dialog open={showBulkWhatsApp} onOpenChange={setShowBulkWhatsApp}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-green-600" />
              Send Bulk WhatsApp Messages
            </DialogTitle>
            <DialogDescription>
              Select template and target audience to send messages
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Template Selection */}
            <div className="space-y-2">
              <Label>Select Template</Label>
              <Select value={selectedTemplate?.toString()} onValueChange={(val) => setSelectedTemplate(parseInt(val))}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((template, index) => (
                    <SelectItem key={index} value={index.toString()}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedTemplate !== null && (
                <div className="bg-gray-50 p-3 rounded-lg">
                  <p className="text-xs text-gray-600 mb-1">Preview:</p>
                  <p className="text-sm whitespace-pre-wrap">{templates[selectedTemplate].message.replace(/\{name\}/gi, 'Customer Name')}</p>
                </div>
              )}
            </div>

            {/* Target Audience */}
            <div className="space-y-2">
              <Label>Target Audience</Label>
              <Select value={targetAudience} onValueChange={setTargetAudience}>
                <SelectTrigger>
                  <SelectValue placeholder="Select audience" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Customers ({customers.filter(c => c.total_orders > 0).length})</SelectItem>
                  <SelectItem value="vip">VIP Customers ({customers.filter(c => c.total_spent > 5000 && c.total_orders > 0).length})</SelectItem>
                  <SelectItem value="regular">Regular Customers ({customers.filter(c => c.total_orders >= 5).length})</SelectItem>
                  <SelectItem value="new">New Customers ({customers.filter(c => c.total_orders <= 2 && c.total_orders > 0).length})</SelectItem>
                  {selectedCustomers.length > 0 && (
                    <SelectItem value="selected">Selected Customers ({selectedCustomers.length})</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Stats */}
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="pt-4">
                <p className="text-sm font-semibold text-blue-900">
                  📊 {getTargetedCustomers().length} customers will receive this message
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  ✅ Only customers who placed orders can be messaged (WhatsApp policy)
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  ⏱️ WhatsApp chats will open sequentially with 1.5 second intervals
                </p>
              </CardContent>
            </Card>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button variant="outline" onClick={() => setShowBulkWhatsApp(false)}>
                Cancel
              </Button>
              <Button 
                onClick={handleSendBulk}
                disabled={selectedTemplate === null}
                className="bg-green-600 hover:bg-green-700"
              >
                <Send className="w-4 h-4 mr-2" />
                Send Messages
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Customer Detail Dialog */}
      {selectedCustomer && (
        <Dialog open={!!selectedCustomer} onOpenChange={() => setSelectedCustomer(null)}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-lg">
                  {selectedCustomer.customer_name?.charAt(0).toUpperCase() || 'C'}
                </div>
                <div>
                  <p>{selectedCustomer.customer_name || 'Unknown Customer'}</p>
                  <p className="text-sm text-gray-500 font-normal">{selectedCustomer.customer_phone}</p>
                </div>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-6">
              {/* Customer Info */}
              <div className="grid md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Contact Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <p className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-gray-500" />
                      {selectedCustomer.customer_phone}
                    </p>
                    {selectedCustomer.customer_email && (
                      <p className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-gray-500" />
                        {selectedCustomer.customer_email}
                      </p>
                    )}
                    {selectedCustomer.customer_address && (
                      <p className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-gray-500 mt-0.5" />
                        <span>{selectedCustomer.customer_address}</span>
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Purchase Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Total Orders:</span>
                      <span className="font-bold">{selectedCustomer.total_orders}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Spent:</span>
                      <span className="font-bold text-green-600">{currency} {selectedCustomer.total_spent?.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Average Order:</span>
                      <span className="font-bold">{currency} {selectedCustomer.average_order_value?.toFixed(2)}</span>
                    </div>
                    {selectedCustomer.first_order_date && (
                      <div className="flex justify-between text-xs text-gray-600 pt-2 border-t">
                        <span>Customer since:</span>
                        <span>{format(new Date(selectedCustomer.first_order_date), 'MMM dd, yyyy')}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Notes */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">Notes</CardTitle>
                    {!editingNotes ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingNotes(true);
                          setNotes(selectedCustomer.notes || '');
                        }}
                      >
                        <Edit2 className="w-4 h-4 mr-2" />
                        Edit
                      </Button>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            updateNotesMutation.mutate({ 
                              id: selectedCustomer.id, 
                              notes 
                            });
                          }}
                        >
                          <Save className="w-4 h-4 mr-2" />
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingNotes(false)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {editingNotes ? (
                    <Textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Add notes about this customer..."
                      rows={4}
                    />
                  ) : (
                    <p className="text-sm text-gray-700">
                      {selectedCustomer.notes || 'No notes yet. Click Edit to add notes about this customer.'}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Order History */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Order History ({customerOrders.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  {customerOrders.length === 0 ? (
                    <p className="text-center text-gray-500 py-4">No orders yet</p>
                  ) : (
                    <div className="space-y-3">
                      {customerOrders.map(order => (
                        <div key={order.id} className="border-2 rounded-lg p-3">
                          <div className="flex items-center justify-between mb-2">
                            <div>
                              <p className="font-semibold">#{order.order_number}</p>
                              <p className="text-xs text-gray-500">
                                {format(new Date(order.created_date), 'MMM dd, yyyy HH:mm')}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-lg">{currency} {order.total_amount?.toFixed(2)}</p>
                              <Badge className="text-xs">{order.status}</Badge>
                            </div>
                          </div>
                          <div className="text-sm text-gray-600">
                            <p>{(order?.items ?? []).length} items</p>
                            {(order?.items ?? []).slice(0, 2).map((item, idx) => (
                              <p key={idx} className="text-xs">• {item?.quantity}x {item?.name}</p>
                            ))}
                            {(order?.items ?? []).length > 2 && (
                              <p className="text-xs">+ {(order?.items ?? []).length - 2} more</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}