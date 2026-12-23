import React from 'react';
import { Button } from '@/components/ui/button';
import { MessageCircle } from 'lucide-react';
import { WHATSAPP_STATUSES, normalizePhone, countryForCurrency } from '@/lib/statusMessages';
import { whatsappLinkFor } from '@/lib/whatsappLink';

// Manual "Send update on WhatsApp" action for the detail panel's Order
// section. Available, never offered: no banner, no prompt — a vendor who
// wants to message occasionally taps it without switching the Orders master
// toggle. The window.open lives inside the vendor's own click handler
// (popup blockers), and nothing is ever recorded as "sent" — the order's
// history logs only that the chat was OPENED.
export default function WhatsAppManualAction({ order, vendor, config, trackingUrl, onOpened }) {
  if (!order?.id) return null;
  const status = order.status;
  if (!WHATSAPP_STATUSES.includes(status)) return null;  // no message copy for this status
  if (order.source === 'aggregator') return null;         // the platform owns customer comms

  const phone = normalizePhone(order.customer_phone, countryForCurrency(vendor?.vendor_currency));

  const handleClick = () => {
    const url = whatsappLinkFor(order, vendor, config, trackingUrl);
    if (!url) return;
    window.open(url, '_blank');
    onOpened?.({ orderId: order.id, status });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={!phone}
        onClick={handleClick}
        className="rounded-vd-control"
      >
        <MessageCircle className="h-3.5 w-3.5" />Send update on WhatsApp
      </Button>
      {!phone && (
        <span className="text-xs text-vd-meta">
          No usable customer phone on this order.
        </span>
      )}
    </div>
  );
}