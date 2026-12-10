import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Plus, Trash2, Edit2, Copy, ArrowLeft, Mail, Search, MessageCircle
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export default function TemplateManagement() {
  const [user, setUser] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [templateData, setTemplateData] = useState({
    name: '',
    category: 'custom',
    message: '',
    variables: [],
    is_active: true
  });

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: templates = [] } = useQuery({
    queryKey: ['message-templates', user?.id],
    queryFn: () => base44.entities.MessageTemplate.filter({ vendor_id: user?.id }, '-created_date'),
    enabled: !!user?.id
  });

  const createTemplateMutation = useMutation({
    mutationFn: (data) => base44.entities.MessageTemplate.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['message-templates'] });
      resetForm();
      setIsDialogOpen(false);
    }
  });

  const updateTemplateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.MessageTemplate.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['message-templates'] });
      resetForm();
      setIsDialogOpen(false);
    }
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (id) => base44.entities.MessageTemplate.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['message-templates'] });
    }
  });

  const resetForm = () => {
    setTemplateData({ name: '', category: 'custom', message: '', variables: [], is_active: true });
    setEditingTemplate(null);
  };

  const handleSaveTemplate = () => {
    if (!templateData.name.trim() || !templateData.message.trim()) {
      toast.info('Please provide a name and message');
      return;
    }

    // Auto-detect variables in the message
    const variablePattern = /{([^}]+)}/g;
    const detectedVariables = [];
    let match;
    while ((match = variablePattern.exec(templateData.message)) !== null) {
      if (!detectedVariables.includes(match[1])) {
        detectedVariables.push(match[1]);
      }
    }

    const data = {
      ...templateData,
      variables: detectedVariables,
      vendor_id: user.id
    };

    if (editingTemplate) {
      updateTemplateMutation.mutate({ id: editingTemplate.id, data });
    } else {
      createTemplateMutation.mutate(data);
    }
  };

  const handleEdit = (template) => {
    setEditingTemplate(template);
    setTemplateData({
      name: template.name,
      category: template.category,
      message: template.message,
      variables: template.variables || [],
      is_active: template.is_active
    });
    setIsDialogOpen(true);
  };

  const handleCopy = (message) => {
    navigator.clipboard.writeText(message);
    toast.success('Template copied to clipboard!');
  };

  const insertVariable = (variable) => {
    const textarea = document.getElementById('template-message');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = templateData.message;
    const before = text.substring(0, start);
    const after = text.substring(end);
    const newText = before + `{${variable}}` + after;
    setTemplateData({ ...templateData, message: newText });
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + variable.length + 2, start + variable.length + 2);
    }, 0);
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const filteredTemplates = templates.filter(t =>
    t.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.message?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeTemplates = templates.filter(t => t.is_active).length;
  const totalUsage = templates.reduce((sum, t) => sum + (t.usage_count || 0), 0);

  const commonVariables = ['customer_name', 'order_number', 'store_name', 'phone', 'total_amount', 'delivery_address'];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Message Templates</h1>
          <p className="text-gray-600">Create and manage reusable message templates</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => resetForm()}>
                <Plus className="w-4 h-4 mr-2" />
                Create Template
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingTemplate ? 'Edit Template' : 'Create New Template'}</DialogTitle>
                <DialogDescription>
                  Design reusable message templates with dynamic variables
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label>Template Name *</Label>
                  <Input
                    value={templateData.name}
                    onChange={(e) => setTemplateData({ ...templateData, name: e.target.value })}
                    placeholder="e.g., Welcome Message, Order Confirmation"
                  />
                </div>

                <div>
                  <Label>Category</Label>
                  <Select
                    value={templateData.category}
                    onValueChange={(value) => setTemplateData({ ...templateData, category: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="welcome">Welcome</SelectItem>
                      <SelectItem value="order_confirmation">Order Confirmation</SelectItem>
                      <SelectItem value="order_update">Order Update</SelectItem>
                      <SelectItem value="promotion">Promotion</SelectItem>
                      <SelectItem value="reminder">Reminder</SelectItem>
                      <SelectItem value="thank_you">Thank You</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Message *</Label>
                  <Textarea
                    id="template-message"
                    value={templateData.message}
                    onChange={(e) => setTemplateData({ ...templateData, message: e.target.value })}
                    placeholder="Write your message here. Use {variable_name} for dynamic content."
                    rows={6}
                    className="mt-2"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Tip: Use curly braces to insert variables like {'{customer_name}'}
                  </p>
                </div>

                <div>
                  <Label>Quick Insert Variables</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {commonVariables.map(variable => (
                      <Button
                        key={variable}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => insertVariable(variable)}
                      >
                        {'{' + variable + '}'}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_active"
                    checked={templateData.is_active}
                    onChange={(e) => setTemplateData({ ...templateData, is_active: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <Label htmlFor="is_active">Active Template</Label>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="font-semibold mb-2">Preview:</h4>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{templateData.message || 'Your message will appear here...'}</p>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleSaveTemplate}>
                    {editingTemplate ? 'Update Template' : 'Create Template'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <Button variant="outline" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-blue-600" />
              Total Templates
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{templates.length}</div>
            <p className="text-sm text-gray-600">{activeTemplates} active</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-600" />
              Total Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{totalUsage}</div>
            <p className="text-sm text-gray-600">Messages sent</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="w-5 h-5 text-purple-600" />
              Search
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Input
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        {filteredTemplates.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <Mail className="w-12 h-12 mx-auto mb-4 text-gray-400" />
              <p className="text-gray-600 mb-4">No templates created yet</p>
              <Button onClick={() => setIsDialogOpen(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Your First Template
              </Button>
            </CardContent>
          </Card>
        ) : (
          filteredTemplates.map((template) => (
            <Card key={template.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {template.name}
                      <Badge className={template.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                        {template.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                      <Badge variant="outline">{template.category}</Badge>
                    </CardTitle>
                    <CardDescription className="mt-2">
                      {template.message.substring(0, 150)}
                      {template.message.length > 150 && '...'}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleCopy(template.message)}>
                      <Copy className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleEdit(template)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (await confirmDialog({ title: 'Delete?', body: 'Delete this template?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                          deleteTemplateMutation.mutate(template.id);
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-gray-600">Variables</p>
                    <p className="font-semibold">{template.variables?.length || 0}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Used</p>
                    <p className="font-semibold">{template.usage_count || 0} times</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Created</p>
                    <p className="font-semibold">{new Date(template.created_date).toLocaleDateString()}</p>
                  </div>
                </div>
                {template.variables && template.variables.length > 0 && (
                  <div className="mt-3 flex gap-2 flex-wrap">
                    {template.variables.map((v, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        {'{' + v + '}'}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}