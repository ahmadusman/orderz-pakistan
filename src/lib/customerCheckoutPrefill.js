import { defaultSavedAddress } from '@/lib/customerAddresses';
import { normalizePhone } from '@/lib/customerIdentity';

// Display form of a phone for the checkout field. Pakistani numbers are shown in
// their local 0-prefixed shape (03XXXXXXXXX): a number typed as 3001234567, or
// pasted as +92 300 1234567 / 0092…, all become 03001234567. A number the
// customer explicitly typed in international "+" form is left exactly as typed
// (so a non-Pakistani number is never mangled).
export function formatLocalPhone(phone) {
  const raw = String(phone ?? '').trim();
  if (!raw) return '';
  if (raw.startsWith('+')) return raw;          // explicit international — leave it
  const norm = normalizePhone(raw);             // folds +92/0092/92 and adds the leading 0
  return norm || raw;
}

// Checkout convenience for SIGNED-IN customers only: the order form starts from
// their own profile (name, phone and their default saved address). The fields
// stay editable — this is a head start, never a lock, and a guest gets nothing.
export function prefillOrderForm(user) {
  if (!user) return null;
  const address = defaultSavedAddress(user);
  const hasCoords = address && Number.isFinite(address.lat) && Number.isFinite(address.lng);

  return {
    customer_name: String(user.full_name || '').trim(),
    customer_phone: formatLocalPhone(user.customer_phone || user.customer_whatsapp || ''),
    customer_address: address?.address || '',
    delivery_location: hasCoords ? { lat: address.lat, lng: address.lng } : null,
  };
}

/**
 * mergePrefill — fill only the fields the customer hasn't typed in yet, so a
 * late-arriving profile never overwrites what they already entered.
 */
export function mergePrefill(orderForm, prefill) {
  if (!prefill) return orderForm;
  return {
    ...orderForm,
    customer_name: orderForm.customer_name || prefill.customer_name || '',
    customer_phone: orderForm.customer_phone || prefill.customer_phone || '',
    customer_address: orderForm.customer_address || prefill.customer_address || '',
    delivery_location: orderForm.delivery_location || prefill.delivery_location || null,
  };
}

// ── On-device contact memory ────────────────────────────────────────────────
// The surest way to stop a customer re-typing their contact every time: remember
// it in THIS browser/app. It works for a guest, works signed-in, and does not
// depend on the account's User record being able to store customer_phone (which
// it may not). Per-vendor so two stores on one device don't cross over.
const localKey = (vendorId) => `customerContact:${vendorId || 'default'}`;

export function loadLocalContact(vendorId) {
  try {
    const raw = localStorage.getItem(localKey(vendorId));
    if (!raw) return null;
    const c = JSON.parse(raw) || {};
    const loc = c.delivery_location;
    return {
      customer_name: String(c.customer_name || '').trim(),
      customer_phone: formatLocalPhone(c.customer_phone || ''),
      customer_address: String(c.customer_address || '').trim(),
      delivery_location: loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) ? loc : null,
    };
  } catch {
    return null;
  }
}

export function saveLocalContact(vendorId, orderForm) {
  try {
    if (!orderForm) return;
    localStorage.setItem(localKey(vendorId), JSON.stringify({
      customer_name: orderForm.customer_name || '',
      customer_phone: orderForm.customer_phone || '',
      customer_address: orderForm.customer_address || '',
      delivery_location: orderForm.delivery_location || null,
    }));
  } catch {
    /* ignore — a private window or full storage just means no memory */
  }
}