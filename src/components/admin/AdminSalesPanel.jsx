import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { planSelectOptions } from '@/lib/planOptions';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import {
  Users, Phone, Mail, Building2, Calendar, DollarSign, Globe,
  Plus, Search, Filter, MoreVertical, MessageCircle,
  TrendingUp, Target, Clock, CheckCircle, XCircle,
  ArrowRight, Edit2, Trash2, Activity, Send, Star,
  Zap, UserPlus, Settings2, Bot, RefreshCw, AlertCircle, Upload
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import LeadsCSVImport from './LeadsCSVImport';

const STATUS_CONFIG = {
  new: { label: 'New', color: 'bg-blue-500', icon: Star },
  contacted: { label: 'Contacted', color: 'bg-yellow-500', icon: Phone },
  qualified: { label: 'Qualified', color: 'bg-purple-500', icon: CheckCircle },
  proposal: { label: 'Proposal', color: 'bg-indigo-500', icon: Send },
  negotiation: { label: 'Negotiation', color: 'bg-orange-500', icon: MessageCircle },
  won: { label: 'Won', color: 'bg-green-500', icon: CheckCircle },
  lost: { label: 'Lost', color: 'bg-red-500', icon: XCircle }
};

const PRIORITY_CONFIG = {
  low: { label: 'Low', color: 'bg-gray-400' },
  medium: { label: 'Medium', color: 'bg-blue-400' },
  high: { label: 'High', color: 'bg-orange-500' },
  urgent: { label: 'Urgent', color: 'bg-red-500' }
};

const SOURCE_CONFIG = {
  website: { label: 'Website', icon: '🌐' },
  referral: { label: 'Referral', icon: '👥' },
  social_media: { label: 'Social Media', icon: '📱' },
  cold_call: { label: 'Cold Call', icon: '📞' },
  whatsapp: { label: 'WhatsApp', icon: '💬' },
  email_campaign: { label: 'Email Campaign', icon: '📧' },
  trade_show: { label: 'Trade Show', icon: '🎪' },
  other: { label: 'Other', icon: '📋' }
};

export default function AdminSalesPanel() {
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showLeadDialog, setShowLeadDialog] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [showActivityDialog, setShowActivityDialog] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [viewMode, setViewMode] = useState('list'); // list, kanban
  
  const [leadForm, setLeadForm] = useState({
    name: '',
    email: '',
    phone: '',
    company_name: '',
    source: 'website',
    status: 'new',
    priority: 'medium',
    interested_package: 'undecided',
    estimated_value: 0,
    notes: '',
    assigned_to: '',
    next_followup_date: ''
  });

  const [activityForm, setActivityForm] = useState({
    type: 'call',
    description: ''
  });

  // Automation states
  const [showAutomationDialog, setShowAutomationDialog] = useState(false);
  const [showSalesRepDialog, setShowSalesRepDialog] = useState(false);
  const [editingAutomation, setEditingAutomation] = useState(null);
  const [editingSalesRep, setEditingSalesRep] = useState(null);
  const [automationForm, setAutomationForm] = useState({
    name: '',
    is_active: true,
    trigger_type: 'status_change',
    trigger_value: '',
    action_type: 'send_email',
    action_config: {}
  });
  const [salesRepForm, setSalesRepForm] = useState({
    name: '',
    email: '',
    phone: '',
    is_active: true,
    territories: []
  });
  const [territoryInput, setTerritoryInput] = useState('');

  const queryClient = useQueryClient();

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['sales-leads'],
    queryFn: () => base44.entities.SalesLead.filter({}, '-created_date', 500),
    staleTime: 30 * 1000
  });

  const { data: salesReps = [] } = useQuery({
    queryKey: ['sales-reps'],
    queryFn: () => base44.entities.SalesRep.filter({}, 'name'),
    staleTime: 60 * 1000
  });

  const { data: automations = [] } = useQuery({
    queryKey: ['sales-automations'],
    queryFn: () => base44.entities.SalesAutomation.filter({}, '-created_date'),
    staleTime: 60 * 1000
  });

  const { data: vendors = [] } = useQuery({
    queryKey: ['all-vendors-for-conversion'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({}, '-created_date', 100);
      return users.filter(u => u.vendor_store_name || u.subscription_package);
    },
    staleTime: 60 * 1000
  });

  const createLeadMutation = useMutation({
    mutationFn: (data) => base44.entities.SalesLead.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
      setShowLeadDialog(false);
      resetLeadForm();
    }
  });

  const updateLeadMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.SalesLead.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
      setShowLeadDialog(false);
      setShowActivityDialog(false);
      setEditingLead(null);
    }
  });

  const deleteLeadMutation = useMutation({
    mutationFn: (id) => base44.entities.SalesLead.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
    }
  });

  // Sales Rep mutations
  const createSalesRepMutation = useMutation({
    mutationFn: (data) => base44.entities.SalesRep.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-reps'] });
      setShowSalesRepDialog(false);
      resetSalesRepForm();
    }
  });

  const updateSalesRepMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.SalesRep.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-reps'] });
      setShowSalesRepDialog(false);
      setEditingSalesRep(null);
    }
  });

  const deleteSalesRepMutation = useMutation({
    mutationFn: (id) => base44.entities.SalesRep.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-reps'] });
    }
  });

  // Automation mutations
  const createAutomationMutation = useMutation({
    mutationFn: (data) => base44.entities.SalesAutomation.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-automations'] });
      setShowAutomationDialog(false);
      resetAutomationForm();
    }
  });

  const updateAutomationMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.SalesAutomation.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-automations'] });
      setShowAutomationDialog(false);
      setEditingAutomation(null);
    }
  });

  const deleteAutomationMutation = useMutation({
    mutationFn: (id) => base44.entities.SalesAutomation.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-automations'] });
    }
  });

  // Auto-assign lead using round-robin
  const assignLeadRoundRobin = async (lead) => {
    const activeReps = salesReps.filter(r => r.is_active);
    if (activeReps.length === 0) return null;

    // Sort by last_assigned_date (oldest first) and lead_count (lowest first)
    const sortedReps = [...activeReps].sort((a, b) => {
      const dateA = a.last_assigned_date ? new Date(a.last_assigned_date) : new Date(0);
      const dateB = b.last_assigned_date ? new Date(b.last_assigned_date) : new Date(0);
      if (dateA.getTime() !== dateB.getTime()) return dateA - dateB;
      return (a.lead_count || 0) - (b.lead_count || 0);
    });

    const selectedRep = sortedReps[0];
    
    // Update lead with assigned rep
    await base44.entities.SalesLead.update(lead.id, {
      assigned_to: selectedRep.name,
      activities: [
        ...(lead.activities || []),
        {
          date: new Date().toISOString(),
          type: 'assignment',
          description: `Auto-assigned to ${selectedRep.name} (Round Robin)`,
          by: 'System'
        }
      ]
    });

    // Update rep's stats
    await base44.entities.SalesRep.update(selectedRep.id, {
      lead_count: (selectedRep.lead_count || 0) + 1,
      last_assigned_date: new Date().toISOString()
    });

    queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
    queryClient.invalidateQueries({ queryKey: ['sales-reps'] });
    
    return selectedRep;
  };

  // Auto-assign lead by territory
  const assignLeadByTerritory = async (lead, territory) => {
    const matchingReps = salesReps.filter(r => 
      r.is_active && r.territories?.some(t => t.toLowerCase() === territory?.toLowerCase())
    );
    
    if (matchingReps.length === 0) {
      // Fallback to round-robin if no territory match
      return assignLeadRoundRobin(lead);
    }

    // Pick rep with lowest lead count in territory
    const selectedRep = matchingReps.sort((a, b) => (a.lead_count || 0) - (b.lead_count || 0))[0];

    await base44.entities.SalesLead.update(lead.id, {
      assigned_to: selectedRep.name,
      activities: [
        ...(lead.activities || []),
        {
          date: new Date().toISOString(),
          type: 'assignment',
          description: `Auto-assigned to ${selectedRep.name} (Territory: ${territory})`,
          by: 'System'
        }
      ]
    });

    await base44.entities.SalesRep.update(selectedRep.id, {
      lead_count: (selectedRep.lead_count || 0) + 1,
      last_assigned_date: new Date().toISOString()
    });

    queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
    queryClient.invalidateQueries({ queryKey: ['sales-reps'] });

    return selectedRep;
  };

  // Send automated follow-up
  const sendAutomatedFollowup = async (lead, automation) => {
    const config = automation.action_config || {};
    
    if (automation.action_type === 'send_email' && lead.email) {
      const subject = config.email_subject?.replace('{name}', lead.name).replace('{company}', lead.company_name || '');
      const body = config.email_body?.replace('{name}', lead.name).replace('{company}', lead.company_name || '');
      
      await base44.integrations.Core.SendEmail({
        to: lead.email,
        subject: subject || 'Following up on your inquiry',
        body: body || `Hi ${lead.name},\n\nJust wanted to follow up on your interest in OrderFlow. Let us know if you have any questions!\n\nBest regards,\nOrderFlow Team`
      });

      // Log activity
      await base44.entities.SalesLead.update(lead.id, {
        last_contact_date: new Date().toISOString().split('T')[0],
        activities: [
          ...(lead.activities || []),
          {
            date: new Date().toISOString(),
            type: 'email',
            description: `Automated email sent: ${subject}`,
            by: 'System'
          }
        ]
      });

      // Update automation stats
      await base44.entities.SalesAutomation.update(automation.id, {
        execution_count: (automation.execution_count || 0) + 1,
        last_executed: new Date().toISOString()
      });

      queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
      queryClient.invalidateQueries({ queryKey: ['sales-automations'] });
      
      return true;
    }

    if (automation.action_type === 'send_whatsapp' && lead.phone) {
      const message = config.whatsapp_message?.replace('{name}', lead.name).replace('{company}', lead.company_name || '');
      const whatsappUrl = `https://wa.me/${lead.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message || `Hi ${lead.name}! Following up on your interest in OrderFlow.`)}`;
      window.open(whatsappUrl, '_blank');

      await base44.entities.SalesLead.update(lead.id, {
        last_contact_date: new Date().toISOString().split('T')[0],
        activities: [
          ...(lead.activities || []),
          {
            date: new Date().toISOString(),
            type: 'whatsapp',
            description: 'Automated WhatsApp follow-up initiated',
            by: 'System'
          }
        ]
      });

      queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
      return true;
    }

    return false;
  };

  // Check for vendor conversions
  const checkVendorConversions = async () => {
    const unconvertedLeads = leads.filter(l => l.status !== 'won' && l.status !== 'lost' && !l.converted_vendor_id);
    
    for (const lead of unconvertedLeads) {
      // Match by email or phone
      const matchedVendor = vendors.find(v => 
        (lead.email && v.email?.toLowerCase() === lead.email.toLowerCase()) ||
        (lead.phone && v.vendor_phone === lead.phone) ||
        (lead.company_name && v.vendor_store_name?.toLowerCase() === lead.company_name.toLowerCase())
      );

      if (matchedVendor) {
        await base44.entities.SalesLead.update(lead.id, {
          status: 'won',
          converted_vendor_id: matchedVendor.id,
          activities: [
            ...(lead.activities || []),
            {
              date: new Date().toISOString(),
              type: 'conversion',
              description: `Lead automatically converted! Matched vendor: ${matchedVendor.vendor_store_name || matchedVendor.email}`,
              by: 'System'
            }
          ]
        });
      }
    }
    
    queryClient.invalidateQueries({ queryKey: ['sales-leads'] });
  };

  // Run conversion check on mount and when vendors change
  useEffect(() => {
    if (leads.length > 0 && vendors.length > 0) {
      checkVendorConversions();
    }
  }, [vendors.length]);

  // Process due follow-ups
  const processDueFollowups = async () => {
    const today = new Date().toISOString().split('T')[0];
    const dueLeads = leads.filter(l => 
      l.next_followup_date && 
      l.next_followup_date <= today && 
      !['won', 'lost'].includes(l.status)
    );

    const followupAutomations = automations.filter(a => 
      a.is_active && a.trigger_type === 'followup_due'
    );

    for (const lead of dueLeads) {
      for (const automation of followupAutomations) {
        await sendAutomatedFollowup(lead, automation);
      }
    }

    return dueLeads.length;
  };

  const resetSalesRepForm = () => {
    setSalesRepForm({ name: '', email: '', phone: '', is_active: true, territories: [] });
    setTerritoryInput('');
  };

  const resetAutomationForm = () => {
    setAutomationForm({
      name: '',
      is_active: true,
      trigger_type: 'status_change',
      trigger_value: '',
      action_type: 'send_email',
      action_config: {}
    });
  };

  const handleEditSalesRep = (rep) => {
    setEditingSalesRep(rep);
    setSalesRepForm({
      name: rep.name || '',
      email: rep.email || '',
      phone: rep.phone || '',
      is_active: rep.is_active !== false,
      territories: rep.territories || []
    });
    setShowSalesRepDialog(true);
  };

  const handleSaveSalesRep = () => {
    if (editingSalesRep) {
      updateSalesRepMutation.mutate({ id: editingSalesRep.id, data: salesRepForm });
    } else {
      createSalesRepMutation.mutate(salesRepForm);
    }
  };

  const handleEditAutomation = (automation) => {
    setEditingAutomation(automation);
    setAutomationForm({
      name: automation.name || '',
      is_active: automation.is_active !== false,
      trigger_type: automation.trigger_type || 'status_change',
      trigger_value: automation.trigger_value || '',
      action_type: automation.action_type || 'send_email',
      action_config: automation.action_config || {}
    });
    setShowAutomationDialog(true);
  };

  const handleSaveAutomation = () => {
    if (editingAutomation) {
      updateAutomationMutation.mutate({ id: editingAutomation.id, data: automationForm });
    } else {
      createAutomationMutation.mutate(automationForm);
    }
  };

  const addTerritory = () => {
    if (territoryInput.trim() && !salesRepForm.territories.includes(territoryInput.trim())) {
      setSalesRepForm({ ...salesRepForm, territories: [...salesRepForm.territories, territoryInput.trim()] });
      setTerritoryInput('');
    }
  };

  const removeTerritory = (territory) => {
    setSalesRepForm({ ...salesRepForm, territories: salesRepForm.territories.filter(t => t !== territory) });
  };

  const resetLeadForm = () => {
    setLeadForm({
      name: '',
      email: '',
      phone: '',
      company_name: '',
      source: 'website',
      status: 'new',
      priority: 'medium',
      interested_package: 'undecided',
      estimated_value: 0,
      notes: '',
      assigned_to: '',
      next_followup_date: ''
    });
  };

  const handleEditLead = (lead) => {
    setEditingLead(lead);
    setLeadForm({
      name: lead.name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      company_name: lead.company_name || '',
      source: lead.source || 'website',
      status: lead.status || 'new',
      priority: lead.priority || 'medium',
      interested_package: lead.interested_package || 'undecided',
      estimated_value: lead.estimated_value || 0,
      notes: lead.notes || '',
      assigned_to: lead.assigned_to || '',
      next_followup_date: lead.next_followup_date || ''
    });
    setShowLeadDialog(true);
  };

  const handleSaveLead = () => {
    if (editingLead) {
      updateLeadMutation.mutate({ id: editingLead.id, data: leadForm });
    } else {
      createLeadMutation.mutate(leadForm);
    }
  };

  const handleAddActivity = () => {
    if (!selectedLead || !activityForm.description) return;
    
    const newActivity = {
      date: new Date().toISOString(),
      type: activityForm.type,
      description: activityForm.description,
      by: 'Admin'
    };
    
    const updatedActivities = [...(selectedLead.activities || []), newActivity];
    
    updateLeadMutation.mutate({
      id: selectedLead.id,
      data: {
        activities: updatedActivities,
        last_contact_date: new Date().toISOString().split('T')[0]
      }
    });
    
    setActivityForm({ type: 'call', description: '' });
  };

  const handleQuickStatusChange = (lead, newStatus) => {
    updateLeadMutation.mutate({
      id: lead.id,
      data: { status: newStatus }
    });
  };

  // Filter leads
  const filteredLeads = leads.filter(lead => {
    const matchesSearch = 
      lead.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.phone?.includes(searchQuery);
    
    const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || lead.priority === priorityFilter;
    
    return matchesSearch && matchesStatus && matchesPriority;
  });

  // Calculate stats
  const stats = {
    total: leads.length,
    new: leads.filter(l => l.status === 'new').length,
    inProgress: leads.filter(l => ['contacted', 'qualified', 'proposal', 'negotiation'].includes(l.status)).length,
    won: leads.filter(l => l.status === 'won').length,
    lost: leads.filter(l => l.status === 'lost').length,
    totalValue: leads.filter(l => l.status === 'won').reduce((sum, l) => sum + (l.estimated_value || 0), 0),
    pipelineValue: leads.filter(l => !['won', 'lost'].includes(l.status)).reduce((sum, l) => sum + (l.estimated_value || 0), 0)
  };

  // Group leads by status for kanban
  const leadsByStatus = {
    new: filteredLeads.filter(l => l.status === 'new'),
    contacted: filteredLeads.filter(l => l.status === 'contacted'),
    qualified: filteredLeads.filter(l => l.status === 'qualified'),
    proposal: filteredLeads.filter(l => l.status === 'proposal'),
    negotiation: filteredLeads.filter(l => l.status === 'negotiation'),
    won: filteredLeads.filter(l => l.status === 'won'),
    lost: filteredLeads.filter(l => l.status === 'lost')
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-blue-600 font-medium">Total Leads</p>
                <p className="text-2xl font-bold text-blue-900">{stats.total}</p>
              </div>
              <Users className="w-8 h-8 text-blue-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-yellow-600 font-medium">New</p>
                <p className="text-2xl font-bold text-yellow-900">{stats.new}</p>
              </div>
              <Star className="w-8 h-8 text-yellow-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-600 font-medium">In Progress</p>
                <p className="text-2xl font-bold text-purple-900">{stats.inProgress}</p>
              </div>
              <Activity className="w-8 h-8 text-purple-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-green-600 font-medium">Won</p>
                <p className="text-2xl font-bold text-green-900">{stats.won}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-red-600 font-medium">Lost</p>
                <p className="text-2xl font-bold text-red-900">{stats.lost}</p>
              </div>
              <XCircle className="w-8 h-8 text-red-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-600 font-medium">Won Value</p>
                <p className="text-2xl font-bold text-emerald-900">PKR {stats.totalValue.toLocaleString()}</p>
              </div>
              <DollarSign className="w-8 h-8 text-emerald-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-indigo-50 to-indigo-100 border-indigo-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-indigo-600 font-medium">Pipeline</p>
                <p className="text-2xl font-bold text-indigo-900">PKR {stats.pipelineValue.toLocaleString()}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-indigo-500 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Automation Quick Actions */}
      <Card className="border-2 border-purple-200 bg-gradient-to-r from-purple-50 to-indigo-50">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Bot className="w-6 h-6 text-purple-600" />
              <div>
                <h3 className="font-semibold text-purple-900">Sales Automation</h3>
                <p className="text-xs text-purple-600">
                  {automations.filter(a => a.is_active).length} active rules • {salesReps.filter(r => r.is_active).length} sales reps
                </p>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const count = await processDueFollowups();
                  toast.success(`Processed ${count} due follow-ups`);
                }}
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Run Follow-ups
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await checkVendorConversions();
                  toast.success('Checked for vendor conversions');
                }}
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Check Conversions
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { resetSalesRepForm(); setEditingSalesRep(null); setShowSalesRepDialog(true); }}
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Sales Reps
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => { resetAutomationForm(); setEditingAutomation(null); setShowAutomationDialog(true); }}
              >
                <Zap className="w-4 h-4 mr-2" />
                Automations
              </Button>
            </div>
          </div>

          {/* Due Follow-ups Alert */}
          {leads.filter(l => l.next_followup_date && l.next_followup_date <= new Date().toISOString().split('T')[0] && !['won', 'lost'].includes(l.status)).length > 0 && (
            <div className="mt-3 p-2 bg-orange-100 border border-orange-300 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-orange-600" />
              <span className="text-sm text-orange-800">
                {leads.filter(l => l.next_followup_date && l.next_followup_date <= new Date().toISOString().split('T')[0] && !['won', 'lost'].includes(l.status)).length} leads have due follow-ups!
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
        <div className="flex flex-1 gap-4 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                <SelectItem key={key} value={key}>{config.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priority</SelectItem>
              {Object.entries(PRIORITY_CONFIG).map(([key, config]) => (
                <SelectItem key={key} value={key}>{config.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex gap-2">
          <div className="flex border rounded-lg">
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="rounded-r-none"
            >
              List
            </Button>
            <Button
              variant={viewMode === 'kanban' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('kanban')}
              className="rounded-l-none"
            >
              Kanban
            </Button>
          </div>
          
          <Button variant="outline" onClick={() => setShowImportDialog(true)}>
            <Upload className="w-4 h-4 mr-2" />
            Import CSV
          </Button>
          <Button onClick={() => { resetLeadForm(); setEditingLead(null); setShowLeadDialog(true); }}>
            <Plus className="w-4 h-4 mr-2" />
            Add Lead
          </Button>
        </div>
      </div>

      {/* Content */}
      {viewMode === 'list' ? (
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                <p className="text-gray-500">No leads found</p>
                <Button variant="outline" className="mt-4" onClick={() => { resetLeadForm(); setShowLeadDialog(true); }}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add First Lead
                </Button>
              </div>
            ) : (
              <div className="divide-y">
                {filteredLeads.map((lead) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    onEdit={() => handleEditLead(lead)}
                    onDelete={() => deleteLeadMutation.mutate(lead.id)}
                    onStatusChange={(status) => handleQuickStatusChange(lead, status)}
                    onAddActivity={() => { setSelectedLead(lead); setShowActivityDialog(true); }}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-7 gap-4 overflow-x-auto pb-4">
          {Object.entries(STATUS_CONFIG).map(([status, config]) => (
            <KanbanColumn
              key={status}
              status={status}
              config={config}
              leads={leadsByStatus[status]}
              onEdit={handleEditLead}
              onStatusChange={handleQuickStatusChange}
              onAddActivity={(lead) => { setSelectedLead(lead); setShowActivityDialog(true); }}
            />
          ))}
        </div>
      )}

      {/* Lead Dialog */}
      <Dialog open={showLeadDialog} onOpenChange={setShowLeadDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingLead ? 'Edit Lead' : 'Add New Lead'}</DialogTitle>
            <DialogDescription>
              {editingLead ? 'Update lead information' : 'Enter lead details to add to your sales pipeline'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label>Contact Name *</Label>
              <Input
                value={leadForm.name}
                onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                placeholder="John Doe"
              />
            </div>

            <div className="space-y-2">
              <Label>Company/Restaurant Name</Label>
              <Input
                value={leadForm.company_name}
                onChange={(e) => setLeadForm({ ...leadForm, company_name: e.target.value })}
                placeholder="ABC Restaurant"
              />
            </div>

            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                placeholder="john@example.com"
              />
            </div>

            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                placeholder="+92 300 1234567"
              />
            </div>

            <div className="space-y-2">
              <Label>Source</Label>
              <Select value={leadForm.source} onValueChange={(v) => setLeadForm({ ...leadForm, source: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SOURCE_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key}>
                      {config.icon} {config.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={leadForm.status} onValueChange={(v) => setLeadForm({ ...leadForm, status: v })}>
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

            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={leadForm.priority} onValueChange={(v) => setLeadForm({ ...leadForm, priority: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY_CONFIG).map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Interested Package</Label>
              <Select value={leadForm.interested_package} onValueChange={(v) => setLeadForm({ ...leadForm, interested_package: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="undecided">Undecided</SelectItem>
                  {planSelectOptions().map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Estimated Value (PKR)</Label>
              <Input
                type="number"
                value={leadForm.estimated_value}
                onChange={(e) => setLeadForm({ ...leadForm, estimated_value: parseFloat(e.target.value) || 0 })}
                placeholder="25000"
              />
            </div>

            <div className="space-y-2">
              <Label>Next Follow-up Date</Label>
              <Input
                type="date"
                value={leadForm.next_followup_date}
                onChange={(e) => setLeadForm({ ...leadForm, next_followup_date: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Assigned To</Label>
              <Select 
                value={leadForm.assigned_to || 'unassigned'} 
                onValueChange={(v) => setLeadForm({ ...leadForm, assigned_to: v === 'unassigned' ? '' : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select sales rep" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {salesReps.filter(r => r.is_active).map(rep => (
                    <SelectItem key={rep.id} value={rep.name}>{rep.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2 space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={leadForm.notes}
                onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                placeholder="Additional notes about this lead..."
                rows={3}
              />
            </div>
          </div>

          <div className="flex justify-between gap-3">
            <div className="flex gap-2">
              {!editingLead && salesReps.filter(r => r.is_active).length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    if (!leadForm.name) return toast.error('Please enter lead name first');
                    const newLead = await base44.entities.SalesLead.create(leadForm);
                    const rep = await assignLeadRoundRobin(newLead);
                    if (rep) {
                      toast.success(`Lead created and auto-assigned to ${rep.name}`);
                      setShowLeadDialog(false);
                      resetLeadForm();
                    }
                  }}
                >
                  <Bot className="w-4 h-4 mr-2" />
                  Auto-Assign
                </Button>
              )}
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setShowLeadDialog(false)}>Cancel</Button>
              <Button 
                onClick={handleSaveLead}
                disabled={!leadForm.name || createLeadMutation.isPending || updateLeadMutation.isPending}
              >
                {createLeadMutation.isPending || updateLeadMutation.isPending ? 'Saving...' : editingLead ? 'Update Lead' : 'Add Lead'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <LeadsCSVImport open={showImportDialog} onOpenChange={setShowImportDialog} />

      {/* Activity Dialog */}
      <Dialog open={showActivityDialog} onOpenChange={setShowActivityDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Activity - {selectedLead?.name}</DialogTitle>
            <DialogDescription>Log a new activity for this lead</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Activity Type</Label>
              <Select value={activityForm.type} onValueChange={(v) => setActivityForm({ ...activityForm, type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="call">📞 Call</SelectItem>
                  <SelectItem value="email">📧 Email</SelectItem>
                  <SelectItem value="meeting">🤝 Meeting</SelectItem>
                  <SelectItem value="whatsapp">💬 WhatsApp</SelectItem>
                  <SelectItem value="demo">🖥️ Demo</SelectItem>
                  <SelectItem value="proposal">📄 Proposal</SelectItem>
                  <SelectItem value="note">📝 Note</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={activityForm.description}
                onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })}
                placeholder="Describe the activity..."
                rows={4}
              />
            </div>

            {/* Activity History */}
            {selectedLead?.activities?.length > 0 && (
              <div className="space-y-2">
                <Label>Activity History</Label>
                <div className="max-h-40 overflow-y-auto border rounded-lg p-3 space-y-2">
                  {selectedLead.activities.slice().reverse().map((activity, idx) => (
                    <div key={idx} className="text-sm border-b pb-2 last:border-0">
                      <div className="flex items-center gap-2 text-gray-500">
                        <span>{new Date(activity.date).toLocaleDateString()}</span>
                        <Badge variant="outline" className="text-xs">{activity.type}</Badge>
                        {activity.by === 'System' && <Badge className="bg-purple-500 text-xs">Auto</Badge>}
                      </div>
                      <p className="text-gray-700">{activity.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowActivityDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleAddActivity}
              disabled={!activityForm.description || updateLeadMutation.isPending}
            >
              {updateLeadMutation.isPending ? 'Saving...' : 'Add Activity'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sales Rep Dialog */}
      <Dialog open={showSalesRepDialog} onOpenChange={setShowSalesRepDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingSalesRep ? 'Edit Sales Rep' : 'Manage Sales Reps'}</DialogTitle>
            <DialogDescription>Configure sales team for lead assignment</DialogDescription>
          </DialogHeader>

          {!editingSalesRep && salesReps.length > 0 && (
            <div className="mb-4">
              <Label className="mb-2 block">Current Sales Reps</Label>
              <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                {salesReps.map(rep => (
                  <div key={rep.id} className="p-3 flex items-center justify-between hover:bg-gray-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{rep.name}</span>
                        <Badge className={rep.is_active ? 'bg-green-500' : 'bg-gray-400'}>
                          {rep.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        <Badge variant="outline">{rep.lead_count || 0} leads</Badge>
                      </div>
                      <p className="text-xs text-gray-500">{rep.email}</p>
                      {rep.territories?.length > 0 && (
                        <div className="flex gap-1 mt-1">
                          {rep.territories.map(t => (
                            <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => handleEditSalesRep(rep)}>
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => deleteSalesRepMutation.mutate(rep.id)}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4 py-4 border-t">
            <h4 className="font-medium">{editingSalesRep ? 'Edit Sales Rep' : 'Add New Sales Rep'}</h4>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input
                  value={salesRepForm.name}
                  onChange={(e) => setSalesRepForm({ ...salesRepForm, name: e.target.value })}
                  placeholder="John Doe"
                />
              </div>
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={salesRepForm.email}
                  onChange={(e) => setSalesRepForm({ ...salesRepForm, email: e.target.value })}
                  placeholder="john@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  value={salesRepForm.phone}
                  onChange={(e) => setSalesRepForm({ ...salesRepForm, phone: e.target.value })}
                  placeholder="+92 300 1234567"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <div className="flex items-center gap-2 h-10">
                  <Switch
                    checked={salesRepForm.is_active}
                    onCheckedChange={(v) => setSalesRepForm({ ...salesRepForm, is_active: v })}
                  />
                  <span className="text-sm">{salesRepForm.is_active ? 'Active' : 'Inactive'}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Territories (for territory-based assignment)</Label>
              <div className="flex gap-2">
                <Input
                  value={territoryInput}
                  onChange={(e) => setTerritoryInput(e.target.value)}
                  placeholder="Enter city/region"
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTerritory())}
                />
                <Button type="button" variant="outline" onClick={addTerritory}>Add</Button>
              </div>
              {salesRepForm.territories.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {salesRepForm.territories.map(t => (
                    <Badge key={t} variant="secondary" className="cursor-pointer" onClick={() => removeTerritory(t)}>
                      {t} ×
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => { setShowSalesRepDialog(false); setEditingSalesRep(null); resetSalesRepForm(); }}>
              {editingSalesRep ? 'Cancel' : 'Close'}
            </Button>
            <Button
              onClick={handleSaveSalesRep}
              disabled={!salesRepForm.name || !salesRepForm.email}
            >
              {editingSalesRep ? 'Update Rep' : 'Add Rep'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Automation Dialog */}
      <Dialog open={showAutomationDialog} onOpenChange={setShowAutomationDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingAutomation ? 'Edit Automation' : 'Manage Automations'}</DialogTitle>
            <DialogDescription>Set up automated sales workflows</DialogDescription>
          </DialogHeader>

          {!editingAutomation && automations.length > 0 && (
            <div className="mb-4">
              <Label className="mb-2 block">Current Automations</Label>
              <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                {automations.map(auto => (
                  <div key={auto.id} className="p-3 flex items-center justify-between hover:bg-gray-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <Zap className={`w-4 h-4 ${auto.is_active ? 'text-yellow-500' : 'text-gray-400'}`} />
                        <span className="font-medium">{auto.name}</span>
                        <Badge className={auto.is_active ? 'bg-green-500' : 'bg-gray-400'}>
                          {auto.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500">
                        Trigger: {auto.trigger_type} → Action: {auto.action_type}
                      </p>
                      <p className="text-xs text-gray-400">
                        Executed {auto.execution_count || 0} times
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => handleEditAutomation(auto)}>
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => deleteAutomationMutation.mutate(auto.id)}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4 py-4 border-t">
            <h4 className="font-medium">{editingAutomation ? 'Edit Automation' : 'Create New Automation'}</h4>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Automation Name *</Label>
                <Input
                  value={automationForm.name}
                  onChange={(e) => setAutomationForm({ ...automationForm, name: e.target.value })}
                  placeholder="Follow-up on new leads"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <div className="flex items-center gap-2 h-10">
                  <Switch
                    checked={automationForm.is_active}
                    onCheckedChange={(v) => setAutomationForm({ ...automationForm, is_active: v })}
                  />
                  <span className="text-sm">{automationForm.is_active ? 'Active' : 'Inactive'}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Trigger When</Label>
                <Select 
                  value={automationForm.trigger_type} 
                  onValueChange={(v) => setAutomationForm({ ...automationForm, trigger_type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="status_change">Status Changes To</SelectItem>
                    <SelectItem value="followup_due">Follow-up Date Due</SelectItem>
                    <SelectItem value="lead_created">New Lead Created</SelectItem>
                    <SelectItem value="days_inactive">Days Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Trigger Value</Label>
                {automationForm.trigger_type === 'status_change' ? (
                  <Select 
                    value={automationForm.trigger_value} 
                    onValueChange={(v) => setAutomationForm({ ...automationForm, trigger_value: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                        <SelectItem key={key} value={key}>{config.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : automationForm.trigger_type === 'days_inactive' ? (
                  <Input
                    type="number"
                    value={automationForm.trigger_value}
                    onChange={(e) => setAutomationForm({ ...automationForm, trigger_value: e.target.value })}
                    placeholder="Number of days"
                  />
                ) : (
                  <Input
                    value={automationForm.trigger_value}
                    onChange={(e) => setAutomationForm({ ...automationForm, trigger_value: e.target.value })}
                    placeholder="Optional"
                    disabled={automationForm.trigger_type === 'followup_due'}
                  />
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Action</Label>
              <Select 
                value={automationForm.action_type} 
                onValueChange={(v) => setAutomationForm({ ...automationForm, action_type: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="send_email">Send Email</SelectItem>
                  <SelectItem value="send_whatsapp">Open WhatsApp</SelectItem>
                  <SelectItem value="assign_rep">Auto-Assign Rep</SelectItem>
                  <SelectItem value="update_status">Update Status</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {automationForm.action_type === 'send_email' && (
              <div className="space-y-4 p-4 bg-gray-50 rounded-lg">
                <div className="space-y-2">
                  <Label>Email Subject</Label>
                  <Input
                    value={automationForm.action_config.email_subject || ''}
                    onChange={(e) => setAutomationForm({ 
                      ...automationForm, 
                      action_config: { ...automationForm.action_config, email_subject: e.target.value }
                    })}
                    placeholder="Following up on your inquiry, {name}"
                  />
                  <p className="text-xs text-gray-500">Use {'{name}'}, {'{company}'} as placeholders</p>
                </div>
                <div className="space-y-2">
                  <Label>Email Body</Label>
                  <Textarea
                    value={automationForm.action_config.email_body || ''}
                    onChange={(e) => setAutomationForm({ 
                      ...automationForm, 
                      action_config: { ...automationForm.action_config, email_body: e.target.value }
                    })}
                    placeholder="Hi {name},&#10;&#10;Just wanted to follow up..."
                    rows={4}
                  />
                </div>
              </div>
            )}

            {automationForm.action_type === 'send_whatsapp' && (
              <div className="space-y-2 p-4 bg-gray-50 rounded-lg">
                <Label>WhatsApp Message</Label>
                <Textarea
                  value={automationForm.action_config.whatsapp_message || ''}
                  onChange={(e) => setAutomationForm({ 
                    ...automationForm, 
                    action_config: { ...automationForm.action_config, whatsapp_message: e.target.value }
                  })}
                  placeholder="Hi {name}! Following up on your interest in OrderFlow..."
                  rows={3}
                />
                <p className="text-xs text-gray-500">Use {'{name}'}, {'{company}'} as placeholders</p>
              </div>
            )}

            {automationForm.action_type === 'assign_rep' && (
              <div className="space-y-2 p-4 bg-gray-50 rounded-lg">
                <Label>Assignment Method</Label>
                <Select 
                  value={automationForm.action_config.assignment_method || 'round_robin'} 
                  onValueChange={(v) => setAutomationForm({ 
                    ...automationForm, 
                    action_config: { ...automationForm.action_config, assignment_method: v }
                  })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="round_robin">Round Robin (Equal distribution)</SelectItem>
                    <SelectItem value="territory">Territory-Based</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {automationForm.action_type === 'update_status' && (
              <div className="space-y-2 p-4 bg-gray-50 rounded-lg">
                <Label>New Status</Label>
                <Select 
                  value={automationForm.action_config.new_status || ''} 
                  onValueChange={(v) => setAutomationForm({ 
                    ...automationForm, 
                    action_config: { ...automationForm.action_config, new_status: v }
                  })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                      <SelectItem key={key} value={key}>{config.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => { setShowAutomationDialog(false); setEditingAutomation(null); resetAutomationForm(); }}>
              {editingAutomation ? 'Cancel' : 'Close'}
            </Button>
            <Button
              onClick={handleSaveAutomation}
              disabled={!automationForm.name}
            >
              {editingAutomation ? 'Update Automation' : 'Create Automation'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Lead Row Component
function LeadRow({ lead, onEdit, onDelete, onStatusChange, onAddActivity }) {
  const statusConfig = STATUS_CONFIG[lead.status] || STATUS_CONFIG.new;
  const priorityConfig = PRIORITY_CONFIG[lead.priority] || PRIORITY_CONFIG.medium;
  const sourceConfig = SOURCE_CONFIG[lead.source] || SOURCE_CONFIG.other;
  const StatusIcon = statusConfig.icon;

  return (
    <div className="p-4 hover:bg-gray-50 transition">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="font-semibold">{lead.name}</h3>
            <Badge className={`${statusConfig.color} text-white text-xs`}>
              <StatusIcon className="w-3 h-3 mr-1" />
              {statusConfig.label}
            </Badge>
            <Badge className={`${priorityConfig.color} text-white text-xs`}>
              {priorityConfig.label}
            </Badge>
            {lead.interested_package && lead.interested_package !== 'undecided' && (
              <Badge variant="outline" className="text-xs">
                {lead.interested_package.replace('_', ' ').toUpperCase()}
              </Badge>
            )}
          </div>
          
          <div className="flex flex-wrap gap-4 text-sm text-gray-600">
            {lead.company_name && (
              <span className="flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                {lead.company_name}
              </span>
            )}
            {lead.email && (
              <span className="flex items-center gap-1">
                <Mail className="w-3 h-3" />
                {lead.email}
              </span>
            )}
            {lead.phone && (
              <span className="flex items-center gap-1">
                <Phone className="w-3 h-3" />
                {lead.phone}
              </span>
            )}
            {lead.website && (
              <a href={lead.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline">
                <Globe className="w-3 h-3" />
                {lead.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
              </a>
            )}
            <span className="flex items-center gap-1">
              {sourceConfig.icon} {sourceConfig.label}
            </span>
            {lead.estimated_value > 0 && (
              <span className="flex items-center gap-1 text-green-600 font-medium">
                <DollarSign className="w-3 h-3" />
                PKR {lead.estimated_value.toLocaleString()}
              </span>
            )}
          </div>

          {lead.next_followup_date && (
            <div className="flex items-center gap-1 text-xs text-orange-600 mt-2">
              <Clock className="w-3 h-3" />
              Follow-up: {new Date(lead.next_followup_date).toLocaleDateString()}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onAddActivity}>
            <Activity className="w-4 h-4" />
          </Button>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Edit2 className="w-4 h-4 mr-2" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-xs text-gray-500" disabled>
                Change Status:
              </DropdownMenuItem>
              {Object.entries(STATUS_CONFIG).map(([key, config]) => (
                <DropdownMenuItem key={key} onClick={() => onStatusChange(key)}>
                  <Badge className={`${config.color} text-white text-xs mr-2`}>
                    {config.label}
                  </Badge>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-red-600">
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}

// Kanban Column Component
function KanbanColumn({ status, config, leads, onEdit, onStatusChange, onAddActivity }) {
  const StatusIcon = config.icon;
  
  return (
    <div className="min-w-[200px]">
      <div className={`${config.color} text-white p-3 rounded-t-lg`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StatusIcon className="w-4 h-4" />
            <span className="font-medium">{config.label}</span>
          </div>
          <Badge variant="secondary" className="bg-white/20 text-white">
            {leads.length}
          </Badge>
        </div>
      </div>
      
      <div className="bg-gray-100 rounded-b-lg p-2 space-y-2 min-h-[400px]">
        {leads.map((lead) => (
          <Card key={lead.id} className="cursor-pointer hover:shadow-md transition" onClick={() => onEdit(lead)}>
            <CardContent className="p-3">
              <h4 className="font-medium text-sm truncate">{lead.name}</h4>
              {lead.company_name && (
                <p className="text-xs text-gray-500 truncate">{lead.company_name}</p>
              )}
              <div className="flex items-center justify-between mt-2">
                <Badge className={`${PRIORITY_CONFIG[lead.priority]?.color || 'bg-gray-400'} text-white text-xs`}>
                  {lead.priority}
                </Badge>
                {lead.estimated_value > 0 && (
                  <span className="text-xs text-green-600 font-medium">
                    PKR {(lead.estimated_value / 1000).toFixed(0)}K
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}