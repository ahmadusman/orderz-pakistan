import { defaultSavedAddress } from '@/lib/customerAddresses';

// Checkout convenience for SIGNED-IN customers only: the order form starts from
// their own profile (name, phone and their default saved address). The fields
// stay editable — this is a head start, never a lock, and a guest gets nothing.
export function prefillOrderForm(user) {
  if (!user) return null;
  const address = defaultSavedAddress(user);
  const hasCoords = address && Number.isFinite(address.lat) && Number.isFinite(address.lng);

  return {
    customer_name: String(user.full_name || '').trim(),
    customer_phone: String(user.customer_phone || user.customer_whatsapp || '').trim(),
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