import { toast } from '@/lib/dialogs';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { computeRevenue } from '@/lib/revenue';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { packageAnnualPrice, planSelectOptions } from '@/lib/planOptions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FileText, Plus, Send, Download, Eye, Settings, ArrowLeft,
  Search, Filter, Crown, Loader2, Mail, CheckCircle, Clock,
  AlertCircle, DollarSign, Users, Calendar, Palette, Building
} from 'lucide-react';
import InvoicePreview from '../components/admin/InvoicePreview';

export default function InvoiceManagement() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  
  const [invoiceForm, setInvoiceForm] = useState({
    vendor_id: '',
    subscription_package: 'standard',
    billing_period_start: '',
    billing_period_end: '',
    amount: 0,
    currency: 'PKR',
    due_date: '',
    notes: '',
    status: 'draft'
  });

  const [templateForm, setTemplateForm] = useState({
    template_name: 'Default Template',
    company_name: '',
    company_logo_url: '',
    company_address: '',
    company_email: '',
    company_phone: '',
    company_website: '',
    tax_id: '',
    primary_color: '#3B82F6',
    secondary_color: '#1E40AF',
    footer_text: 'Thank you for your business!',
    payment_terms: 'Payment is due within 30 days of invoice date.',
    bank_details: {
      bank_name: '',
      account_title: '',
      account_number: '',
      iban: ''
    },
    is_default: true
  });

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const printRef = useRef();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  const { data: invoices = [], isLoading: loadingInvoices } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => base44.entities.Invoice.list('-created_date', 100),
    enabled: !!user
  });

  const { data: vendors = [] } = useQuery({
    queryKey: ['admin-vendors-for-invoice'],
    queryFn: async () => {
      const allUsers = await base44.entities.User.filter({}, '', 200);
      return allUsers.filter(u => u.vendor_store_name || u.subscription_package);
    },
    enabled: !!user
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['invoice-templates'],
    queryFn: () => base44.entities.InvoiceTemplate.list(),
    enabled: !!user
  });

  const { data: orders = [] } = useQuery({
    queryKey: ['all-orders-for-metrics'],
    queryFn: () => base44.entities.Order.filter({}, '', 1000),
    enabled: !!user
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['all-menu-items-for-metrics'],
    queryFn: () => base44.entities.MenuItem.filter({}, '', 1000),
    enabled: !!user
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['all-staff-for-metrics'],
    queryFn: () => base44.entities.Staff.filter({}, '', 500),
    enabled: !!user
  });

  const defaultTemplate = templates.find(t => t.is_default) || templates[0] || templateForm;

  const createInvoiceMutation = useMutation({
    mutationFn: (data) => base44.entities.Invoice.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      setShowCreateDialog(false);
      resetForm();
    }
  });

  const updateInvoiceMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Invoice.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    }
  });

  const saveTemplateMutation = useMutation({
    mutationFn: (data) => {
      if (templates.length > 0 && templates[0].id) {
        return base44.entities.InvoiceTemplate.update(templates[0].id, data);
      }
      return base44.entities.InvoiceTemplate.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoice-templates'] });
      setShowTemplateDialog(false);
      toast.success('Template saved successfully!');
    }
  });

  const resetForm = () => {
    setInvoiceForm({
      vendor_id: '',
      subscription_package: 'standard',
      billing_period_start: '',
      billing_period_end: '',
      amount: 0,
      currency: 'PKR',
      due_date: '',
      notes: '',
      status: 'draft'
    });
    setSelectedVendor(null);
  };

  const generateInvoiceNumber = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `INV-${year}${month}-${random}`;
  };

  const handleVendorSelect = (vendorId) => {
    const vendor = vendors.find(v => v.id === vendorId);
    if (vendor) {
      setSelectedVendor(vendor);
      const pkg = vendor.subscription_package || 'standard';
      
      // Calculate usage metrics
      const vendorOrders = (orders ?? []).filter(o => o?.vendor_id === vendorId);
      const vendorMenuItems = (menuItems ?? []).filter(m => m?.vendor_id === vendorId);
      const vendorStaff = (staff ?? []).filter(s => s?.vendor_id === vendorId);
      
      setInvoiceForm(prev => ({
        ...prev,
        vendor_id: vendorId,
        subscription_package: pkg,
        amount: packageAnnualPrice(pkg),
        currency: vendor.vendor_currency || 'PKR'
      }));
    }
  };

  const handleCreateInvoice = () => {
    if (!selectedVendor) return;

    const vendorOrders = (orders ?? []).filter(o => o?.vendor_id === selectedVendor.id);
    const vendorMenuItems = (menuItems ?? []).filter(m => m?.vendor_id === selectedVendor.id);
    const vendorStaff = (staff ?? []).filter(s => s?.vendor_id === selectedVendor.id);

    const invoiceData = {
      invoice_number: generateInvoiceNumber(),
      vendor_id: selectedVendor.id,
      vendor_name: selectedVendor.vendor_store_name || selectedVendor.full_name,
      vendor_email: selectedVendor.email,
      subscription_package: invoiceForm.subscription_package,
      billing_period_start: invoiceForm.billing_period_start,
      billing_period_end: invoiceForm.billing_period_end,
      amount: invoiceForm.amount,
      currency: invoiceForm.currency,
      due_date: invoiceForm.due_date,
      notes: invoiceForm.notes,
      status: invoiceForm.status,
      usage_metrics: {
        total_orders: vendorOrders.length,
        total_revenue: computeRevenue(vendorOrders).net,
        menu_items: vendorMenuItems.length,
        staff_members: vendorStaff.length
      }
    };

    createInvoiceMutation.mutate(invoiceData);
  };

  const handleSendEmail = async (invoice) => {
    setSendingEmail(true);
    try {
      const template = defaultTemplate;
      
      const emailBody = `
Dear ${invoice.vendor_name},

Please find attached your invoice #${invoice.invoice_number} for your ${invoice.subscription_package?.replace('_', ' ').toUpperCase()} subscription.

Invoice Details:
- Invoice Number: ${invoice.invoice_number}
- Amount: ${invoice.currency} ${invoice.amount?.toLocaleString()} (annual subscription, billed yearly)
- Due Date: ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}
- Billing Period: ${invoice.billing_period_start && invoice.billing_period_end 
  ? `${new Date(invoice.billing_period_start).toLocaleDateString()} - ${new Date(invoice.billing_period_end).toLocaleDateString()}`
  : 'N/A'}

${template?.bank_details?.bank_name ? `
Payment Details:
- Bank: ${template.bank_details.bank_name}
- Account Title: ${template.bank_details.account_title}
- Account Number: ${template.bank_details.account_number}
${template.bank_details.iban ? `- IBAN: ${template.bank_details.iban}` : ''}
` : ''}

${template?.payment_terms || ''}

Thank you for your business!

Best regards,
${template?.company_name || 'OrderFlow Team'}
${template?.company_email || ''}
      `.trim();

      await base44.integrations.Core.SendEmail({
        to: invoice.vendor_email,
        subject: `Invoice #${invoice.invoice_number} - ${template?.company_name || 'OrderFlow'}`,
        body: emailBody
      });

      await updateInvoiceMutation.mutateAsync({
        id: invoice.id,
        data: { 
          status: invoice.status === 'draft' ? 'sent' : invoice.status,
          sent_at: new Date().toISOString()
        }
      });

      toast.success('Invoice sent successfully!');
    } catch (error) {
      toast.error('Failed to send invoice: ' + error.message);
    }
    setSendingEmail(false);
  };

  const handleDownloadPdf = async (invoice) => {
    setGeneratingPdf(true);
    try {
      // Create a printable version
      const printWindow = window.open('', '_blank');
      const template = defaultTemplate;
      
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Invoice ${invoice.invoice_number}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 40px; }
            .invoice-header { display: flex; justify-content: space-between; border-bottom: 4px solid ${template?.primary_color || '#3B82F6'}; padding-bottom: 20px; margin-bottom: 30px; }
            .company-info { }
            .company-logo { max-height: 60px; margin-bottom: 10px; }
            .company-name { font-size: 24px; font-weight: bold; color: ${template?.primary_color || '#3B82F6'}; }
            .invoice-title { font-size: 36px; font-weight: bold; color: ${template?.secondary_color || '#1E40AF'}; text-align: right; }
            .invoice-number { font-size: 18px; font-weight: 600; }
            .status-badge { display: inline-block; padding: 4px 12px; border-radius: 4px; color: white; font-size: 12px; margin-top: 10px; }
            .status-draft { background: #6B7280; }
            .status-sent { background: #3B82F6; }
            .status-paid { background: #10B981; }
            .status-overdue { background: #EF4444; }
            .bill-section { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 30px; }
            .section-title { font-size: 12px; font-weight: 600; color: #6B7280; text-transform: uppercase; margin-bottom: 10px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th { background: ${template?.primary_color || '#3B82F6'}; color: white; text-align: left; padding: 12px; }
            td { padding: 16px 12px; border-bottom: 1px solid #E5E7EB; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .usage-metrics { background: #F9FAFB; padding: 20px; border-radius: 8px; margin-bottom: 30px; }
            .metrics-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; }
            .metric-value { font-size: 24px; font-weight: bold; color: ${template?.primary_color || '#3B82F6'}; }
            .metric-label { font-size: 12px; color: #6B7280; }
            .totals { display: flex; justify-content: flex-end; margin-bottom: 30px; }
            .totals-box { width: 250px; }
            .total-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #E5E7EB; }
            .total-final { font-size: 20px; font-weight: bold; color: ${template?.primary_color || '#3B82F6'}; border-bottom: none; padding-top: 12px; }
            .bank-details { border: 1px solid #E5E7EB; padding: 16px; border-radius: 8px; margin-bottom: 20px; }
            .footer { text-align: center; border-top: 2px solid ${template?.primary_color || '#3B82F6'}; padding-top: 20px; color: #6B7280; }
            @media print { body { padding: 20px; } }
          </style>
        </head>
        <body>
          <div class="invoice-header">
            <div class="company-info">
              ${template?.company_logo_url ? `<img src="${template.company_logo_url}" class="company-logo" />` : `<div class="company-name">${template?.company_name || 'OrderFlow'}</div>`}
              <p style="color: #6B7280; font-size: 14px; margin: 4px 0;">${template?.company_address || ''}</p>
              <p style="color: #6B7280; font-size: 14px; margin: 4px 0;">${template?.company_email || ''}</p>
              <p style="color: #6B7280; font-size: 14px; margin: 4px 0;">${template?.company_phone || ''}</p>
              ${template?.tax_id ? `<p style="color: #6B7280; font-size: 14px; margin: 4px 0;">Tax ID: ${template.tax_id}</p>` : ''}
            </div>
            <div style="text-align: right;">
              <div class="invoice-title">INVOICE</div>
              <div class="invoice-number">#${invoice.invoice_number}</div>
              <div class="status-badge status-${invoice.status}">${invoice.status?.toUpperCase()}</div>
            </div>
          </div>

          <div class="bill-section">
            <div>
              <div class="section-title">Bill To</div>
              <p style="font-weight: bold; font-size: 18px; margin: 0;">${invoice.vendor_name}</p>
              <p style="color: #6B7280; margin: 4px 0;">${invoice.vendor_email}</p>
            </div>
            <div style="text-align: right;">
              <p><span style="color: #6B7280;">Issue Date:</span> <strong>${new Date(invoice.created_date || new Date()).toLocaleDateString()}</strong></p>
              <p><span style="color: #6B7280;">Due Date:</span> <strong>${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}</strong></p>
              <p><span style="color: #6B7280;">Billing Period:</span> <strong>${invoice.billing_period_start && invoice.billing_period_end 
                ? `${new Date(invoice.billing_period_start).toLocaleDateString()} - ${new Date(invoice.billing_period_end).toLocaleDateString()}`
                : 'N/A'}</strong></p>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th class="text-center">Qty</th>
                <th class="text-right">Rate</th>
                <th class="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>${invoice.subscription_package?.replace('_', ' ').toUpperCase()} Subscription</strong>
                  <p style="color: #6B7280; font-size: 14px; margin: 4px 0;">Monthly subscription plan</p>
                </td>
                <td class="text-center">1</td>
                <td class="text-right">${invoice.currency} ${invoice.amount?.toLocaleString()}</td>
                <td class="text-right"><strong>${invoice.currency} ${invoice.amount?.toLocaleString()}</strong></td>
              </tr>
            </tbody>
          </table>

          ${invoice.usage_metrics ? `
          <div class="usage-metrics">
            <div class="section-title">Usage Summary</div>
            <div class="metrics-grid">
              <div>
                <div class="metric-value">${invoice.usage_metrics.total_orders || 0}</div>
                <div class="metric-label">Orders</div>
              </div>
              <div>
                <div class="metric-value">${invoice.currency} ${(invoice.usage_metrics.total_revenue || 0).toLocaleString()}</div>
                <div class="metric-label">Revenue</div>
              </div>
              <div>
                <div class="metric-value">${invoice.usage_metrics.menu_items || 0}</div>
                <div class="metric-label">Menu Items</div>
              </div>
              <div>
                <div class="metric-value">${invoice.usage_metrics.staff_members || 0}</div>
                <div class="metric-label">Staff</div>
              </div>
            </div>
          </div>
          ` : ''}

          <div class="totals">
            <div class="totals-box">
              <div class="total-row">
                <span style="color: #6B7280;">Subtotal</span>
                <span>${invoice.currency} ${invoice.amount?.toLocaleString()}</span>
              </div>
              <div class="total-row">
                <span style="color: #6B7280;">Tax (0%)</span>
                <span>${invoice.currency} 0</span>
              </div>
              <div class="total-row total-final">
                <span>Total</span>
                <span>${invoice.currency} ${invoice.amount?.toLocaleString()}</span>
              </div>
            </div>
          </div>

          ${template?.bank_details?.bank_name ? `
          <div class="bank-details">
            <div class="section-title">Payment Details</div>
            <p><span style="color: #6B7280;">Bank:</span> ${template.bank_details.bank_name}</p>
            <p><span style="color: #6B7280;">Account Title:</span> ${template.bank_details.account_title}</p>
            <p><span style="color: #6B7280;">Account #:</span> ${template.bank_details.account_number}</p>
            ${template.bank_details.iban ? `<p><span style="color: #6B7280;">IBAN:</span> ${template.bank_details.iban}</p>` : ''}
          </div>
          ` : ''}

          ${invoice.notes ? `
          <div style="margin-bottom: 20px;">
            <div class="section-title">Notes</div>
            <p style="color: #6B7280; font-size: 14px;">${invoice.notes}</p>
          </div>
          ` : ''}

          ${template?.payment_terms ? `
          <div style="margin-bottom: 20px;">
            <div class="section-title">Terms & Conditions</div>
            <p style="color: #6B7280; font-size: 14px;">${template.payment_terms}</p>
          </div>
          ` : ''}

          <div class="footer">
            <p>${template?.footer_text || 'Thank you for your business!'}</p>
            ${template?.company_website ? `<p style="color: ${template.primary_color};">${template.company_website}</p>` : ''}
          </div>
        </body>
        </html>
      `);
      
      printWindow.document.close();
      setTimeout(() => {
        printWindow.print();
      }, 500);
    } catch (error) {
      toast.error('Failed to generate PDF: ' + error.message);
    }
    setGeneratingPdf(false);
  };

  const handleTemplateLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setTemplateForm(prev => ({ ...prev, company_logo_url: file_url }));
    } catch (error) {
      toast.error('Failed to upload logo: ' + error.message);
    }
  };

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.vendor_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          inv.invoice_number?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: invoices.length,
    draft: invoices.filter(i => i.status === 'draft').length,
    sent: invoices.filter(i => i.status === 'sent').length,
    paid: invoices.filter(i => i.status === 'paid').length,
    overdue: invoices.filter(i => i.status === 'overdue').length
  };

  const totalRevenue = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + (i.amount || 0), 0);
  const pendingAmount = invoices.filter(i => i.status === 'sent' || i.status === 'overdue').reduce((sum, i) => sum + (i.amount || 0), 0);

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('AdminDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <FileText className="w-8 h-8 text-blue-600" />
              Invoice Management
            </h1>
            <p className="text-gray-600">Generate and manage vendor invoices</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => {
            if (templates.length > 0) {
              setTemplateForm({
                ...templates[0],
                bank_details: templates[0].bank_details || { bank_name: '', account_title: '', account_number: '', iban: '' }
              });
            }
            setShowTemplateDialog(true);
          }}>
            <Settings className="w-4 h-4 mr-2" />
            Template Settings
          </Button>
          <Button onClick={() => setShowCreateDialog(true)} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="w-4 h-4 mr-2" />
            Create Invoice
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-blue-900 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Total Invoices
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-600">{invoices.length}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-green-900 flex items-center gap-2">
              <CheckCircle className="w-4 h-4" />
              Paid
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-600">PKR {totalRevenue.toLocaleString()}</p>
            <p className="text-xs text-green-700">{statusCounts.paid} invoices</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-yellow-900 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Pending
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-yellow-600">PKR {pendingAmount.toLocaleString()}</p>
            <p className="text-xs text-yellow-700">{statusCounts.sent + statusCounts.overdue} invoices</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-purple-900 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Vendors
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-purple-600">{vendors.length}</p>
            <p className="text-xs text-purple-700">Active vendors</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search by vendor name or invoice number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-48">
            <Filter className="w-4 h-4 mr-2" />
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All ({statusCounts.all})</SelectItem>
            <SelectItem value="draft">Draft ({statusCounts.draft})</SelectItem>
            <SelectItem value="sent">Sent ({statusCounts.sent})</SelectItem>
            <SelectItem value="paid">Paid ({statusCounts.paid})</SelectItem>
            <SelectItem value="overdue">Overdue ({statusCounts.overdue})</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Invoices List */}
      <Card>
        <CardContent className="p-0">
          {loadingInvoices ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-gray-500 text-lg">No invoices found</p>
              <Button className="mt-4" onClick={() => setShowCreateDialog(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create First Invoice
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {filteredInvoices.map((invoice) => (
                <div key={invoice.id} className="p-4 hover:bg-gray-50 transition">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                        <FileText className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">{invoice.invoice_number}</p>
                          <Badge className={
                            invoice.status === 'paid' ? 'bg-green-500' :
                            invoice.status === 'sent' ? 'bg-blue-500' :
                            invoice.status === 'overdue' ? 'bg-red-500' :
                            invoice.status === 'cancelled' ? 'bg-gray-400' :
                            'bg-gray-500'
                          }>
                            {invoice.status?.toUpperCase()}
                          </Badge>
                          <Badge variant="outline">
                            {invoice.subscription_package?.replace('_', ' ').toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-sm text-gray-600">{invoice.vendor_name}</p>
                        <p className="text-xs text-gray-500">
                          Created: {new Date(invoice.created_date).toLocaleDateString()}
                          {invoice.due_date && ` • Due: ${new Date(invoice.due_date).toLocaleDateString()}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-xl font-bold text-blue-600">
                          {invoice.currency} {invoice.amount?.toLocaleString()}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedInvoice(invoice);
                            setShowPreviewDialog(true);
                          }}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadPdf(invoice)}
                          disabled={generatingPdf}
                        >
                          <Download className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendEmail(invoice)}
                          disabled={sendingEmail}
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                        {invoice.status !== 'paid' && (
                          <Select
                            value={invoice.status}
                            onValueChange={(newStatus) => {
                              updateInvoiceMutation.mutate({
                                id: invoice.id,
                                data: { status: newStatus, ...(newStatus === 'paid' ? { payment_date: new Date().toISOString().split('T')[0] } : {}) }
                              });
                            }}
                          >
                            <SelectTrigger className="w-28 h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="draft">Draft</SelectItem>
                              <SelectItem value="sent">Sent</SelectItem>
                              <SelectItem value="paid">Paid</SelectItem>
                              <SelectItem value="overdue">Overdue</SelectItem>
                              <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Invoice Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Invoice</DialogTitle>
            <DialogDescription>Generate an invoice for a vendor</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Select Vendor</Label>
              <Select value={invoiceForm.vendor_id} onValueChange={handleVendorSelect}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a vendor" />
                </SelectTrigger>
                <SelectContent>
                  {vendors.map((vendor) => (
                    <SelectItem key={vendor.id} value={vendor.id}>
                      <div className="flex items-center gap-2">
                        <span>{vendor.vendor_store_name || vendor.full_name}</span>
                        <Badge className="text-xs">
                          {vendor.subscription_package?.replace('_', ' ').toUpperCase() || 'STANDARD'}
                        </Badge>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedVendor && (
              <>
                <div className="p-3 bg-blue-50 rounded-lg">
                  <p className="font-medium">{selectedVendor.vendor_store_name || selectedVendor.full_name}</p>
                  <p className="text-sm text-gray-600">{selectedVendor.email}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Subscription Package</Label>
                    <Select
                      value={invoiceForm.subscription_package}
                      onValueChange={(value) => setInvoiceForm(prev => ({
                        ...prev,
                        subscription_package: value,
                        amount: packageAnnualPrice(value)
                      }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {planSelectOptions().map((o) => (
                          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Amount ({invoiceForm.currency})</Label>
                    <Input
                      type="number"
                      value={invoiceForm.amount}
                      onChange={(e) => setInvoiceForm(prev => ({ ...prev, amount: parseFloat(e.target.value) || 0 }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Billing Period Start</Label>
                    <Input
                      type="date"
                      value={invoiceForm.billing_period_start}
                      onChange={(e) => setInvoiceForm(prev => ({ ...prev, billing_period_start: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Billing Period End</Label>
                    <Input
                      type="date"
                      value={invoiceForm.billing_period_end}
                      onChange={(e) => setInvoiceForm(prev => ({ ...prev, billing_period_end: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Due Date</Label>
                  <Input
                    type="date"
                    value={invoiceForm.due_date}
                    onChange={(e) => setInvoiceForm(prev => ({ ...prev, due_date: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Notes (Optional)</Label>
                  <Textarea
                    value={invoiceForm.notes}
                    onChange={(e) => setInvoiceForm(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Additional notes for this invoice..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select
                    value={invoiceForm.status}
                    onValueChange={(value) => setInvoiceForm(prev => ({ ...prev, status: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="sent">Sent</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => { setShowCreateDialog(false); resetForm(); }}>
                Cancel
              </Button>
              <Button
                onClick={handleCreateInvoice}
                disabled={!selectedVendor || createInvoiceMutation.isPending}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {createInvoiceMutation.isPending ? 'Creating...' : 'Create Invoice'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={showPreviewDialog} onOpenChange={setShowPreviewDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invoice Preview</DialogTitle>
            <div className="flex gap-2 mt-2">
              <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(selectedInvoice)}>
                <Download className="w-4 h-4 mr-2" />
                Download PDF
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleSendEmail(selectedInvoice)}>
                <Send className="w-4 h-4 mr-2" />
                Send Email
              </Button>
            </div>
          </DialogHeader>
          {selectedInvoice && (
            <InvoicePreview invoice={selectedInvoice} template={defaultTemplate} />
          )}
        </DialogContent>
      </Dialog>

      {/* Template Settings Dialog */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Palette className="w-5 h-5" />
              Invoice Template Settings
            </DialogTitle>
            <DialogDescription>Customize how your invoices look</DialogDescription>
          </DialogHeader>
          
          <Tabs defaultValue="company" className="mt-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="company">Company Info</TabsTrigger>
              <TabsTrigger value="design">Design</TabsTrigger>
              <TabsTrigger value="payment">Payment</TabsTrigger>
            </TabsList>

            <TabsContent value="company" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Company Name</Label>
                <Input
                  value={templateForm.company_name}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, company_name: e.target.value }))}
                  placeholder="Your Company Name"
                />
              </div>

              <div className="space-y-2">
                <Label>Company Logo</Label>
                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 border-2 border-dashed rounded-lg flex items-center justify-center bg-gray-50 overflow-hidden">
                    {templateForm.company_logo_url ? (
                      <img src={templateForm.company_logo_url} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <Building className="w-8 h-8 text-gray-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <Input type="file" accept="image/*" onChange={handleTemplateLogoUpload} />
                    {templateForm.company_logo_url && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2 text-red-600"
                        onClick={() => setTemplateForm(prev => ({ ...prev, company_logo_url: '' }))}
                      >
                        Remove Logo
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Company Address</Label>
                <Textarea
                  value={templateForm.company_address}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, company_address: e.target.value }))}
                  placeholder="123 Business Street, City, Country"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={templateForm.company_email}
                    onChange={(e) => setTemplateForm(prev => ({ ...prev, company_email: e.target.value }))}
                    placeholder="billing@company.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input
                    value={templateForm.company_phone}
                    onChange={(e) => setTemplateForm(prev => ({ ...prev, company_phone: e.target.value }))}
                    placeholder="+92 300 1234567"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Website</Label>
                  <Input
                    value={templateForm.company_website}
                    onChange={(e) => setTemplateForm(prev => ({ ...prev, company_website: e.target.value }))}
                    placeholder="www.company.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Tax ID / Registration #</Label>
                  <Input
                    value={templateForm.tax_id}
                    onChange={(e) => setTemplateForm(prev => ({ ...prev, tax_id: e.target.value }))}
                    placeholder="Tax registration number"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="design" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Primary Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={templateForm.primary_color}
                      onChange={(e) => setTemplateForm(prev => ({ ...prev, primary_color: e.target.value }))}
                      className="w-16 h-10"
                    />
                    <Input
                      value={templateForm.primary_color}
                      onChange={(e) => setTemplateForm(prev => ({ ...prev, primary_color: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Secondary Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={templateForm.secondary_color}
                      onChange={(e) => setTemplateForm(prev => ({ ...prev, secondary_color: e.target.value }))}
                      className="w-16 h-10"
                    />
                    <Input
                      value={templateForm.secondary_color}
                      onChange={(e) => setTemplateForm(prev => ({ ...prev, secondary_color: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Footer Text</Label>
                <Textarea
                  value={templateForm.footer_text}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, footer_text: e.target.value }))}
                  placeholder="Thank you for your business!"
                />
              </div>
            </TabsContent>

            <TabsContent value="payment" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Payment Terms</Label>
                <Textarea
                  value={templateForm.payment_terms}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, payment_terms: e.target.value }))}
                  placeholder="Payment is due within 30 days of invoice date."
                />
              </div>

              <div className="p-4 border rounded-lg space-y-4">
                <h4 className="font-medium">Bank Details</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Bank Name</Label>
                    <Input
                      value={templateForm.bank_details?.bank_name || ''}
                      onChange={(e) => setTemplateForm(prev => ({
                        ...prev,
                        bank_details: { ...prev.bank_details, bank_name: e.target.value }
                      }))}
                      placeholder="Bank Name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Account Title</Label>
                    <Input
                      value={templateForm.bank_details?.account_title || ''}
                      onChange={(e) => setTemplateForm(prev => ({
                        ...prev,
                        bank_details: { ...prev.bank_details, account_title: e.target.value }
                      }))}
                      placeholder="Account holder name"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Account Number</Label>
                    <Input
                      value={templateForm.bank_details?.account_number || ''}
                      onChange={(e) => setTemplateForm(prev => ({
                        ...prev,
                        bank_details: { ...prev.bank_details, account_number: e.target.value }
                      }))}
                      placeholder="Account number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>IBAN</Label>
                    <Input
                      value={templateForm.bank_details?.iban || ''}
                      onChange={(e) => setTemplateForm(prev => ({
                        ...prev,
                        bank_details: { ...prev.bank_details, iban: e.target.value }
                      }))}
                      placeholder="IBAN (optional)"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end gap-3 pt-4 border-t mt-4">
            <Button variant="outline" onClick={() => setShowTemplateDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveTemplateMutation.mutate(templateForm)}
              disabled={saveTemplateMutation.isPending}
              className="bg-purple-600 hover:bg-purple-700"
            >
              {saveTemplateMutation.isPending ? 'Saving...' : 'Save Template'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}