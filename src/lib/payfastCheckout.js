import { base44 } from '@/api/base44Client';

// Hands the customer off to PayFast's HOSTED payment page.
//
// The order already exists (created by createOrder with payment_method
// 'payfast'); this asks the server for a checkout token and the exact form
// fields, then POSTs them from a hidden form so the browser leaves for
// PayFast's own page. Nothing credential-shaped reaches the browser: the
// Secured Key stays in the backend function, and the order is only marked paid
// by PayFast's verified server callback (payfastCallback), never from here.
//
// customerPhone is passed only for a GUEST order (no account): the server
// accepts it as that order's proof of ownership, the same rule a manual
// transfer proof uses.
export async function startPayfastCheckout(orderId, customerPhone) {
  const res = await base44.functions.invoke('createPayfastCheckout', {
    order_id: orderId,
    customer_phone: customerPhone || undefined,
  });
  const data = res?.data || {};
  if (data.error || !data.post_url || !data.fields) {
    throw new Error(data.error || 'Could not start the PayFast checkout.');
  }

  // Remember the order's phone in this browser: a guest returning from PayFast
  // has no account, so /OrderStatus proves ownership with it (the server's rule).
  try {
    if (customerPhone) localStorage.setItem(`payfast_return_phone_${orderId}`, String(customerPhone));
  } catch (_) { /* private mode — the page asks for the phone instead */ }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = data.post_url;
  form.style.display = 'none';
  Object.entries(data.fields).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value == null ? '' : String(value);
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
  return data;
}