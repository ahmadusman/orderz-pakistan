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
  resolveStatusMessage,
  normalizePhone, countryForCurrency, whatsappStatusPrompt,
} from './statusMessages';

// Builds the prefilled WhatsApp message through THE resolver — the same call
// the push notification and the settings preview make, so the copy can never
// differ between channels. The tracking link is only woven in where one
// exists; unfilled placeholder lines are dropped rather than sent literally.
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