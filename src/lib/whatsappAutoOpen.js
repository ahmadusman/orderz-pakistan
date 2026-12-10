// Auto-open orchestration for the Orders master WhatsApp toggle. Extracted
// from the page so the whole window lifecycle is unit-tested
// (tests/whatsappAutoOpen.test.js):
//   claimAutoOpen  — runs SYNCHRONOUSLY inside the vendor's click handler,
//                    BEFORE any await: a popup claimed later would not be a
//                    direct user gesture and browsers would block it.
//   aimAutoOpen    — points the claimed tab at wa.me ONLY once the status
//                    change has actually applied.
//   abandonAutoOpen — closes the claimed tab when the change fails, so the
//                    vendor never messages a status that didn't apply.
import {
  defaultWhatsAppTemplate, fillTemplate, dropUnfilledLines,
  normalizePhone, countryForCurrency, whatsappStatusPrompt,
} from './statusMessages';

// Builds the prefilled WhatsApp message from the vendor's template (or the
// shared default — the same copy the push notification sends). The tracking
// link is only woven in where one exists; unfilled placeholder lines are
// dropped instead of sending the customer a literal {{tracking_url}}.
export function buildWhatsAppMessage(order, vendor, config, status, trackingUrl) {
  const template = (config?.templates && config.templates[status]) || defaultWhatsAppTemplate(status) || '';
  const currency = vendor?.vendor_currency || 'PKR';
  const vars = {
    customer_name: order?.customer_name || 'there',
    order_number: order?.order_number || '',
    restaurant_name: vendor?.vendor_store_name || 'your favourite restaurant',
    total: `${currency} ${Number(order?.total_amount || 0).toFixed(2)}`,
  };
  if (trackingUrl) vars.tracking_url = trackingUrl;
  return dropUnfilledLines(fillTemplate(template, vars));
}

// wa.me click-to-chat URL with the message prefilled, or null when the phone
// can't be trusted — the caller then never opens a broken link.
export function whatsappLinkFor(order, vendor, config, trackingUrl) {
  const phone = normalizePhone(order?.customer_phone, countryForCurrency(vendor?.vendor_currency));
  if (!phone) return null;
  const message = buildWhatsAppMessage(order, vendor, config, order?.status, trackingUrl);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

// The full claim for one status change. `claim` is injectable for tests; in
// the page it defaults to window.open('', '_blank'). Master OFF and any
// ineligible order (aggregator, no/unusable phone, status without message
// copy, per-status toggle off, already opened for that status) never claim a
// popup at all.
export function claimAutoOpen({ master, order, nextStatus, config, vendor, trackingUrl }, claim) {
  const open = (url) => (claim ? claim(url) : window.open('', '_blank'));
  if (!master) return { waUrl: null, waWindow: null, reason: 'master_off' };
  if (!order || !nextStatus) return { waUrl: null, waWindow: null, reason: 'no_order' };
  const decision = whatsappStatusPrompt({ ...order, status: nextStatus }, config);
  if (!decision.offer) return { waUrl: null, waWindow: null, reason: decision.reason || 'ineligible' };
  const waUrl = whatsappLinkFor({ ...order, status: nextStatus }, vendor, config, trackingUrl);
  if (!waUrl) return { waUrl: null, waWindow: null, reason: 'unusable_phone' };
  return { waUrl, waWindow: open(waUrl), reason: 'claimed' };
}

// Post-mutation success: aim the claimed tab at wa.me. Only call this after
// the status change has actually applied.
export function aimAutoOpen(waWindow, waUrl) {
  if (waWindow && waUrl) waWindow.location.href = waUrl;
}

// Post-mutation failure: close the claimed tab so nothing was messaged.
export function abandonAutoOpen(waWindow) {
  if (waWindow && typeof waWindow.close === 'function') waWindow.close();
}