import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Loader2, Send, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function WhatsAppBulkCampaign() {
  const [recipientType, setRecipientType] = useState('vendors'); // vendors, customers, all
  const [campaignName, setCampaignName] = useState('');
  const [message, setMessage] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const queryClient = useQueryClient();

  // Fetch users on component mount
  React.useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const users = await base44.entities.User.filter({}, '-created_date', 500);
      setAllUsers(users);
    } catch (error) {
      toast.error('Failed to load users: ' + error.message);
    }
    setLoadingUsers(false);
  };

  // Filter recipients based on type
  const getFilteredRecipients = () => {
    if (recipientType === 'vendors') {
      return allUsers.filter(u => u.vendor_store_name || u.subscription_package);
    } else if (recipientType === 'customers') {
      return allUsers.filter(u => !u.vendor_store_name && !u.subscription_package && u.role !== 'admin');
    }
    return allUsers.filter(u => u.role !== 'admin');
  };

  const filteredRecipients = getFilteredRecipients();

  const sendCampaignMutation = useMutation({
    mutationFn: async (campaignData) => {
      return await base44.functions.invoke('sendBulkWhatsApp', {
        recipient_type: recipientType,
        recipients: selectedRecipients,
        campaign_name: campaignName,
        message: message
      });
    },
    onSuccess: (response) => {
      if (response.data.success) {
        toast.success(`Campaign sent! ${response.data.sent_count} message(s) sent successfully.`);
        setCampaignName('');
        setMessage('');
        setSelectedRecipients([]);
        setShowConfirm(false);
        queryClient.invalidateQueries();
      } else {
        toast.error('Campaign failed: ' + response.data.message);
      }
    },
    onError: (error) => {
      toast.error('Error sending campaign: ' + error.message);
    }
  });

  const handleSelectAll = () => {
    if (selectedRecipients.length === filteredRecipients.length) {
      setSelectedRecipients([]);
    } else {
      setSelectedRecipients(filteredRecipients.map(u => ({ id: u.id, phone: u.vendor_whatsapp || u.phone, name: u.vendor_store_name || u.full_name })));
    }
  };

  const handleToggleRecipient = (user) => {
    const isSelected = selectedRecipients.some(r => r.id === user.id);
    if (isSelected) {
      setSelectedRecipients(selectedRecipients.filter(r => r.id !== user.id));
    } else {
      const phone = user.vendor_whatsapp || user.phone;
      if (phone) {
        setSelectedRecipients([...selectedRecipients, { id: user.id, phone, name: user.vendor_store_name || user.full_name }]);
      } else {
        toast.info(`${user.vendor_store_name || user.full_name} has no WhatsApp number on file.`);
      }
    }
  };

  const canSend = campaignName.trim() && message.trim() && selectedRecipients.length > 0;

  return (
    <div className="space-y-6">
      {/* Campaign Setup Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-green-600" />
            WhatsApp Bulk Campaign
          </CardTitle>
          <CardDescription>
            Send mass WhatsApp messages to vendors or customers for advertising and notifications
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Campaign Name */}
          <div className="space-y-2">
            <Label htmlFor="campaign_name">Campaign Name</Label>
            <Input
              id="campaign_name"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder="e.g., Summer Sale, New Features Launch"
            />
            <p className="text-xs text-gray-500">For tracking and reference only</p>
          </div>

          {/* Recipient Type */}
          <div className="space-y-2">
            <Label htmlFor="recipient_type">Send To</Label>
            <Select value={recipientType} onValueChange={setRecipientType}>
              <SelectTrigger id="recipient_type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vendors">Vendors ({allUsers.filter(u => u.vendor_store_name || u.subscription_package).length})</SelectItem>
                <SelectItem value="customers">Customers ({allUsers.filter(u => !u.vendor_store_name && !u.subscription_package && u.role !== 'admin').length})</SelectItem>
                <SelectItem value="all">All Users ({allUsers.filter(u => u.role !== 'admin').length})</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Message */}
          <div className="space-y-2">
            <Label htmlFor="message">Message</Label>
            <Textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your message here. You can use {name} for personalization."
              rows={4}
              maxLength={1024}
            />
            <p className="text-xs text-gray-500">{message.length}/1024 characters</p>
          </div>

          {/* Recipient Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between mb-3">
              <Label>Select Recipients</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAll}
                disabled={loadingUsers}
              >
                {selectedRecipients.length === filteredRecipients.length ? 'Deselect All' : 'Select All'}
              </Button>
            </div>

            {loadingUsers ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : (
              <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto p-3 space-y-2 bg-gray-50">
                {filteredRecipients.length === 0 ? (
                  <p className="text-center text-gray-500 text-sm py-4">No {recipientType} found</p>
                ) : (
                  filteredRecipients.map((user) => (
                    <div key={user.id} className="flex items-center gap-3 p-2 rounded hover:bg-white transition">
                      <input
                        type="checkbox"
                        checked={selectedRecipients.some(r => r.id === user.id)}
                        onChange={() => handleToggleRecipient(user)}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <div className="flex-1 text-sm">
                        <p className="font-medium">{user.vendor_store_name || user.full_name}</p>
                        <p className="text-xs text-gray-500">{user.vendor_whatsapp || user.phone || 'No phone'}</p>
                      </div>
                      {!(user.vendor_whatsapp || user.phone) && (
                        <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">
                          No phone
                        </Badge>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
            <p className="text-sm font-semibold text-green-600">
              {selectedRecipients.length} recipient{selectedRecipients.length !== 1 ? 's' : ''} selected
            </p>
          </div>

          {/* Preview & Send Buttons */}
          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => setShowPreview(true)}
              disabled={!message.trim() || selectedRecipients.length === 0}
            >
              Preview Message
            </Button>
            <Button
              onClick={() => setShowConfirm(true)}
              disabled={!canSend || sendCampaignMutation.isPending}
              className="bg-green-600 hover:bg-green-700"
            >
              {sendCampaignMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Send Campaign
                </>
              )}
            </Button>
          </div>

          {/* Warning if WhatsApp API not configured */}
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 flex gap-3">
            <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-orange-900">
              <p className="font-semibold mb-1">WhatsApp Business API Required</p>
              <p className="text-xs">Make sure you've configured the WhatsApp Business API credentials in Platform Settings before sending campaigns.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Message Preview</DialogTitle>
            <DialogDescription>
              This is how your message will look to recipients
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="text-sm text-gray-800 whitespace-pre-wrap break-words">
                {message.replace('{name}', selectedRecipients[0]?.name || 'Recipient Name')}
              </p>
            </div>
            <div className="text-sm text-gray-600">
              <p><strong>Recipients:</strong> {selectedRecipients.length} people</p>
              <p><strong>Campaign:</strong> {campaignName}</p>
            </div>
            <Button onClick={() => setShowPreview(false)} className="w-full">
              Close Preview
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-600" />
              Confirm Campaign Send
            </DialogTitle>
            <DialogDescription>
              You're about to send WhatsApp messages to {selectedRecipients.length} recipient{selectedRecipients.length !== 1 ? 's' : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Campaign:</span>
                <span className="font-semibold">{campaignName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Recipients:</span>
                <span className="font-semibold">{selectedRecipients.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Message Length:</span>
                <span className="font-semibold">{message.length} characters</span>
              </div>
            </div>

            <div className="text-xs text-gray-600 space-y-1">
              <p>✓ Recipients will receive the message immediately (subject to WhatsApp rate limits)</p>
              <p>✓ Each message costs integration credits based on your plan</p>
              <p>✓ You can view campaign results in the analytics section</p>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowConfirm(false)} className="flex-1">
                Cancel
              </Button>
              <Button
                onClick={() => sendCampaignMutation.mutate()}
                disabled={sendCampaignMutation.isPending}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                {sendCampaignMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Send {selectedRecipients.length} Message{selectedRecipients.length !== 1 ? 's' : ''}
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}