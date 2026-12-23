import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MessageCircle, CheckCircle } from 'lucide-react';

// WhatsApp Center helper (extracted unchanged from the Orders screen): a
// one-tap login for WhatsApp Web plus the messaging cheat-sheet.
export default function WhatsAppCenterDialog({ open, onOpenChange }) {
  const [whatsappWindow, setWhatsappWindow] = useState(null);

  const openWhatsAppWeb = () => {
    if (whatsappWindow && !whatsappWindow.closed) {
      whatsappWindow.focus();
    } else {
      const newWindow = window.open(
        'https://web.whatsapp.com',
        'WhatsAppWeb',
        'width=1200,height=800,left=100,top=100,scrollbars=yes,resizable=yes'
      );
      setWhatsappWindow(newWindow);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <MessageCircle className="h-6 w-6 text-vd-accent" />
            WhatsApp Center
          </DialogTitle>
          <DialogDescription>Instant customer messaging and notifications</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Button onClick={openWhatsAppWeb} className="w-full bg-vd-accent text-white hover:opacity-90">
            <MessageCircle className="mr-2 h-5 w-5" />Open WhatsApp Web
          </Button>
          <div className="rounded-vd-card border border-vd-divider p-4">
            <h4 className="mb-3 flex items-center gap-2 font-semibold text-vd-text"><CheckCircle className="h-5 w-5 text-vd-accent" />How It Works</h4>
            <ol className="space-y-2 text-sm text-vd-body">
              <li><strong className="text-vd-accent">1.</strong> Change an order status — the update is queued automatically</li>
              <li><strong className="text-vd-accent">2.</strong> Your connected phone app sends it to the customer</li>
              <li><strong className="text-vd-accent">3.</strong> Nothing opens on this screen, nothing to send by hand</li>
              <li><strong className="text-vd-accent">4.</strong> To message someone yourself, use "Send update on WhatsApp" in the order panel</li>
            </ol>
          </div>
          <div className="rounded-vd-card border border-vd-divider p-4">
            <h4 className="mb-2 font-semibold text-vd-text">Auto-Messages</h4>
            <p className="text-sm text-vd-body">Every notified status change sends a pre-written message including:</p>
            <ul className="mt-2 space-y-1 text-xs text-vd-meta">
              <li>• Customer name & order number</li>
              <li>• Status update message</li>
              <li>• Complete order items list</li>
              <li>• Total amount</li>
              <li>• Delivery address (if applicable)</li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}