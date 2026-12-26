import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Gift, Mail, ArrowLeft } from 'lucide-react';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function GiftCardCreateDialog({ open, onClose, currency }) {
  const [formData, setFormData] = useState({
    initial_balance: '',
    expiry_date: '',
    is_multi_branch: true,
    quantity: 1,
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    design_template: 'classic',
    notes: '',
    // Email delivery
    send_email: false,
    sender_name: '',
    gift_message: '',
  });
  const [loading, setLoading] = useState(false);
  // When emailing, the user confirms the address before we send (a gift can go
  // to someone else, so a typo would send the card to a stranger).
  const [confirmingEmail, setConfirmingEmail] = useState(false);

  const set = (patch) => setFormData((p) => ({ ...p, ...patch }));

  const reset = () =>
    setFormData({
      initial_balance: '', expiry_date: '', is_multi_branch: true, quantity: 1,
      customer_name: '', customer_email: '', customer_phone: '', design_template: 'classic',
      notes: '', send_email: false, sender_name: '', gift_message: '',
    });

  const doGenerate = async () => {
    setLoading(true);
    try {
      const { base44 } = await import('@/api/base44Client');
      const res = await base44.functions.invoke('generateGiftCard', {
        initial_balance: parseFloat(formData.initial_balance),
        currency,
        expiry_date: formData.expiry_date || null,
        is_multi_branch: formData.is_multi_branch,
        quantity: parseInt(formData.quantity) || 1,
        customer_name: formData.customer_name,
        customer_email: formData.customer_email,
        customer_phone: formData.customer_phone,
        design_template: formData.design_template,
        notes: formData.notes,
        send_email: formData.send_email,
        sender_name: formData.sender_name,
        gift_message: formData.gift_message,
      });
      const data = res?.data || {};
      const n = parseInt(formData.quantity) || 1;
      if (formData.send_email && data.emailed) {
        toast.success(`${n} gift card(s) generated and emailed to ${formData.customer_email}.`);
      } else if (formData.send_email && !data.emailed) {
        toast.success(`${n} gift card(s) generated.`);
        toast.error(data.email_error || 'The card was created but the email could not be sent.');
      } else {
        toast.success(`${n} gift card(s) generated successfully!`);
      }
      reset();
      setConfirmingEmail(false);
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to generate gift card');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    if (!formData.initial_balance || parseFloat(formData.initial_balance) <= 0) {
      toast.error('Please enter a valid balance');
      return;
    }
    if (formData.send_email) {
      if (!EMAIL_RE.test(String(formData.customer_email || '').trim())) {
        toast.error('Enter a valid recipient email to send the card to.');
        return;
      }
      // Verify the address before sending.
      setConfirmingEmail(true);
      return;
    }
    doGenerate();
  };

  const handleClose = () => {
    setConfirmingEmail(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        {confirmingEmail ? (
          // ── Confirm the recipient address before sending ──
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-purple-600" />
                Confirm the email address
              </DialogTitle>
              <DialogDescription>
                We'll email this gift card. Please double-check the address — a gift
                card sent to the wrong address can't be taken back.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2">
              <div className="p-4 rounded-lg bg-purple-50 border border-purple-100">
                <p className="text-xs text-gray-500 mb-1">Sending to</p>
                <p className="text-lg font-semibold text-gray-900 break-all">{formData.customer_email}</p>
              </div>
              <div className="text-sm text-gray-600 space-y-1">
                <p>Amount: <span className="font-medium">{currency} {formData.initial_balance}</span></p>
                {(parseInt(formData.quantity) || 1) > 1 && (
                  <p>Cards: <span className="font-medium">{parseInt(formData.quantity) || 1}</span></p>
                )}
                {formData.sender_name && <p>From: <span className="font-medium">{formData.sender_name}</span></p>}
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmingEmail(false)} disabled={loading}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Edit address
              </Button>
              <Button onClick={doGenerate} disabled={loading} className="bg-purple-600 hover:bg-purple-700">
                {loading ? 'Sending...' : 'Confirm & send'}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-purple-600" />
                Generate Gift Cards
              </DialogTitle>
              <DialogDescription>Create gift cards for customers to use at your store or any franchise branch</DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Balance Amount ({currency}) *</Label>
                  <Input
                    type="number"
                    value={formData.initial_balance}
                    onChange={e => set({ initial_balance: e.target.value })}
                    placeholder="e.g. 50"
                    min="0"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    value={formData.quantity}
                    onChange={e => set({ quantity: e.target.value })}
                    min="1"
                    max="100"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Expiry Date (optional)</Label>
                <Input
                  type="date"
                  value={formData.expiry_date}
                  onChange={e => set({ expiry_date: e.target.value })}
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                <div>
                  <Label className="cursor-pointer">Multi-Branch Redemption</Label>
                  <p className="text-xs text-gray-500">Allow use at any franchise branch</p>
                </div>
                <Switch
                  checked={formData.is_multi_branch}
                  onCheckedChange={v => set({ is_multi_branch: v })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Card Design</Label>
                <Select value={formData.design_template} onValueChange={v => set({ design_template: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic">Classic Purple</SelectItem>
                    <SelectItem value="gold">Gold Premium</SelectItem>
                    <SelectItem value="festive">Festive Red</SelectItem>
                    <SelectItem value="minimal">Minimal Dark</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="border-t pt-3">
                <p className="text-sm font-medium text-gray-700 mb-2">Customer Details (optional)</p>
                <div className="grid grid-cols-1 gap-3">
                  <Input
                    placeholder="Customer name"
                    value={formData.customer_name}
                    onChange={e => set({ customer_name: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      placeholder="Email"
                      value={formData.customer_email}
                      onChange={e => set({ customer_email: e.target.value })}
                    />
                    <Input
                      placeholder="Phone"
                      value={formData.customer_phone}
                      onChange={e => set({ customer_phone: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* ── Email delivery ── */}
              <div className="border-t pt-3 space-y-3">
                <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                  <div>
                    <Label className="cursor-pointer flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-blue-600" /> Email this card to the recipient
                    </Label>
                    <p className="text-xs text-gray-500">Sends the code to the email above (can be a gift for someone else)</p>
                  </div>
                  <Switch
                    checked={formData.send_email}
                    onCheckedChange={v => set({ send_email: v })}
                  />
                </div>

                {formData.send_email && (
                  <div className="grid grid-cols-1 gap-3 pl-1">
                    <Input
                      placeholder="From (your name — optional)"
                      value={formData.sender_name}
                      onChange={e => set({ sender_name: e.target.value })}
                    />
                    <Textarea
                      placeholder="Add a short gift message (optional)"
                      value={formData.gift_message}
                      onChange={e => set({ gift_message: e.target.value })}
                      rows={2}
                    />
                    <p className="text-xs text-gray-500">
                      You'll confirm the address on the next step before it's sent.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Notes (internal)</Label>
                <Textarea
                  value={formData.notes}
                  onChange={e => set({ notes: e.target.value })}
                  placeholder="Any internal notes..."
                  rows={2}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={loading} className="bg-purple-600 hover:bg-purple-700">
                {loading ? 'Generating...' : formData.send_email ? 'Generate & Email' : 'Generate Gift Card(s)'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}