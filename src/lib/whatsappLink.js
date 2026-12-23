// The customer WhatsApp click-to-chat link, built on demand.
//
// Only the detail panel's explicit "Send update on WhatsApp" button uses this.
// Status changes never open WhatsApp: the server queues a WhatsAppOutbox row
// and the restaurant's phone bridge delivers it silently.
import {
  resolveStatusMessage,
  normalizePhone, countryForCurrency,
} from './statusMessages';

// Builds the prefilled WhatsApp message through THE resolver — the same call
// the push notification, the outbox and the settings preview make, so the copy
// can never differ between channels. The tracking link is only woven in where
// one exists; unfilled placeholder lines are dropped rather than sent literally.
export function buildWhatsAppMessage(order, vendor, config, status, trackingUrl) {
  return resolveStatusMessage({ order, vendor, config, status, trackingUrl })?.text || '';
}

// wa.me click-to-chat URL with the message prefilled, or null when the phone
// can't be trusted — the caller then never opens a broken link.
export function whatsappLinkFor(order, vendor, config, trackingUrl) {
  const phone = normalizePhone(order?.customer_phone, countryForCurrency(vendor?.vendor_currency));
  if (!phone) return null;
  const message = buildWhatsAppMessage(order, vendor, config, order?.status, trackingUrl);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}