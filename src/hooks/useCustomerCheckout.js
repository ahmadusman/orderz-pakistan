import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { prefillOrderForm, mergePrefill } from '@/lib/customerCheckoutPrefill';
import { takePendingReorder, toCartLines } from '@/lib/customerReorder';

/**
 * useCheckoutPrefill — the signed-in customer's own profile fills the checkout
 * form as soon as it loads (name, phone, default address). Guests get nothing:
 * a failed `me()` is simply "not signed in", never an error to the customer.
 */
export function useCheckoutPrefill(setOrderForm) {
  const [customerUser, setCustomerUser] = useState(null);

  useEffect(() => {
    let alive = true;
    base44.auth.me()
      .then((me) => {
        if (!alive || !me) return;
        setCustomerUser(me);
        setOrderForm((prev) => mergePrefill(prev, prefillOrderForm(me)));
      })
      .catch(() => { /* guest */ });
    return () => { alive = false; };
  }, [setOrderForm]);

  return customerUser;
}

/**
 * usePendingReorder — a "Reorder" pressed on the profile stashed the order's
 * lines for this store; the menu puts them in the cart once on open.
 */
export function usePendingReorder(vendorId, setCart) {
  useEffect(() => {
    if (!vendorId) return;
    const pending = takePendingReorder(vendorId);
    if (!pending) return;
    const lines = toCartLines(pending.lines);
    if (!lines.length) return;
    setCart(lines);
    toast.success(`Order #${pending.order_number || ''} added to your cart — review and place it when ready.`);
    // One-shot: the stash is cleared by takePendingReorder, so this never repeats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);
}