import React, { useState, useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Loader2, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

// Square Web Payments SDK, per environment (the environment comes from the
// server's config answer, inferred from the vendor's own app credential).
const SDK_URLS = {
  production: 'https://web.squarecdn.com/v1/square.js',
  sandbox: 'https://sandbox.web.squarecdn.com/v1/square.js',
};

// Lazily inject the Square Web Payments SDK once.
function loadSquareSdk(env) {
  return new Promise((resolve, reject) => {
    if (window.Square) return resolve(window.Square);
    const existing = document.querySelector('script[data-square-web-sdk]');
    if (existing) {
      if (window.Square) return resolve(window.Square);
      existing.addEventListener('load', () => resolve(window.Square));
      existing.addEventListener('error', () => reject(new Error('Failed to load Square')));
      return;
    }
    const s = document.createElement('script');
    s.src = SDK_URLS[env] || SDK_URLS.production;
    s.async = true;
    s.dataset.squareWebSdk = '1';
    s.onload = () => resolve(window.Square);
    s.onerror = () => reject(new Error('Failed to load Square'));
    document.head.appendChild(s);
  });
}

// RULE: a customer NEVER sees an SDK error. Any failure to load or attach the
// card form (config refused, SDK script blocked, attach on a bad node, …)
// shows this one plain message; the real cause goes to the console/server
// logs, never to the screen.
const CARD_UNAVAILABLE = "Card payment isn't available right now — please choose another payment method.";
const CHARGE_FAILED = 'Payment failed. Please check your card or try another payment method.';

// Errors our own charge server authors as customer-safe plain text pass
// through verbatim; anything else (raw Square/HTTP/SDK text) collapses to the
// plain message. The real error is already logged server-side in
// squareCheckout's charge handler.
const SERVER_SAFE_PREFIXES = [
  'This order was cancelled',
  'Card payments are',
  'Card payment failed',
];
const plainPaymentError = (msg) => {
  const s = String(msg || '');
  return SERVER_SAFE_PREFIXES.some((p) => s.startsWith(p)) ? s : CHARGE_FAILED;
};

// Inline Square card capture that charges a VENDOR'S OWN Square account for an
// ALREADY-CREATED order's server-computed total. The card is tokenised IN THE
// BROWSER by the Square Web Payments SDK ("cnon:…" token) — card data never
// reaches OrderFlow's servers. The amount is never supplied by the client:
// squareCheckout (charge) reads it from the stored order.
//
// Ref API:
//   confirmPayment(orderId)        — tokenise the card element, charge, return
//                                    the updated (paid) order.
//   charge(orderId, token)         — charge with a wallet-obtained token
//                                    (Google Pay / Apple Pay sheet already ran).
// The wallet buttons tokenise on click and hand the token to
// onWalletToken(token); the PARENT then creates the pending order and calls
// charge(orderId, token). Tokenising moves no money — the charge does.
//
// onReadyChange(true|false) tells the parent whether the card form is usable —
// the parent must disable Place Order while it is not, so an order that cannot
// be paid is never submittable.
const VendorSquareCheckout = forwardRef(({ vendorId, currency, amount, onWalletToken, onReadyChange }, ref) => {
  const cardElRef = useRef(null);
  const cardRef = useRef(null);
  const attachedCardRef = useRef(null); // instance currently attached — a card is never attached twice
  const paymentsRef = useRef(null);
  const paymentRequestRef = useRef(null);
  const googlePayRef = useRef(null);
  const applePayRef = useRef(null);
  const gpayElRef = useRef(null);
  const appleElRef = useRef(null);
  const amountRef = useRef(amount);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [cardError, setCardError] = useState('');
  const [wallets, setWallets] = useState({ googlePay: false, applePay: false });

  useEffect(() => { amountRef.current = amount; }, [amount]);

  // Parent gating: Place Order stays disabled while the form is loading,
  // failed, or torn down (the unmount effect below reports false).
  useEffect(() => {
    onReadyChange?.(ready && !loadError);
  }, [ready, loadError]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load config + SDK + card instance (+ digital wallets, best-effort).
  //
  // The card's host container below is rendered UNCONDITIONALLY — Square's
  // card.attach() throws ("The value null is not a valid element type or
  // selector") when its element does not exist, so the host div can never be
  // behind a conditional branch. Refs are populated before effects run, so
  // cardElRef.current is a live DOM node by the time attach() is called.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfgRes = await base44.functions.invoke('squareCheckout', {
          action: 'config', vendor_id: vendorId,
        });
        const cfg = cfgRes.data || {};
        if (!cfg.square_available) {
          throw new Error(CARD_UNAVAILABLE);
        }
        if (cancelled) return;
        const Square = await loadSquareSdk(cfg.environment);
        if (cancelled || !Square) return;
        const payments = Square.payments(cfg.application_id, cfg.location_id);
        paymentsRef.current = payments;

        // Payment request for the wallet sheets — the amount is DISPLAY ONLY;
        // the real charge always reads the server-computed order total.
        const countryCode = String(currency) === 'PKR' ? 'PK' : 'CA';
        paymentRequestRef.current = payments.paymentRequest({
          countryCode,
          currencyCode: String(currency || 'CAD').toUpperCase(),
          total: { amount: Number(amountRef.current || 0).toFixed(2), label: 'Total' },
        });

        const card = await payments.card();
        if (cancelled) return;
        cardRef.current = card;
        if (attachedCardRef.current !== card) {
          await card.attach(cardElRef.current);
          attachedCardRef.current = card;
          card.addEventListener('change', (e) => setCardError(e?.error ? e.error.message : ''));
        }
        if (!cancelled) setReady(true);

        // Digital wallets — same SDK, same token, same charge path. Each
        // attaches only where the browser supports it; a failure keeps the
        // button hidden and never blocks the card element.
        try {
          const gPay = await payments.googlePay(paymentRequestRef.current);
          if (!cancelled) {
            await gPay.attach(gpayElRef.current);
            gPay.addEventListener('click', (event) => handleWalletClick(event, gPay));
            googlePayRef.current = gPay;
            setWallets((w) => ({ ...w, googlePay: true }));
          }
        } catch { /* not supported here — card still works */ }
        try {
          const aPay = await payments.applePay(paymentRequestRef.current);
          if (!cancelled) {
            await aPay.attach(appleElRef.current);
            aPay.addEventListener('buttonclick', (event) => handleWalletClick(event, aPay));
            aPay.addEventListener('click', (event) => handleWalletClick(event, aPay));
            applePayRef.current = aPay;
            setWallets((w) => ({ ...w, applePay: true }));
          }
        } catch { /* not supported here (e.g. needs Apple domain registration) */ }
      } catch (e) {
        console.error('Square card form failed to load:', e?.message || e);
        if (!cancelled) setLoadError(CARD_UNAVAILABLE);
      }
    })();
    return () => {
      cancelled = true;
      // Destroy the card (and wallet) instances so switching away from Square
      // and back always attaches a FRESH form — a re-attach on an
      // already-attached card throws.
      for (const inst of [cardRef.current, googlePayRef.current, applePayRef.current]) {
        try { inst?.destroy?.(); } catch { /* noop */ }
      }
      cardRef.current = null;
      attachedCardRef.current = null;
      googlePayRef.current = null;
      applePayRef.current = null;
      setReady(false);
      setLoadError('');
      setCardError('');
      setWallets({ googlePay: false, applePay: false });
      onReadyChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendorId]);

  // Keep the wallet sheets' displayed total in step with the cart.
  useEffect(() => {
    const pr = paymentRequestRef.current;
    if (!pr || !ready) return;
    try {
      pr.update({ total: { amount: Number(amount || 0).toFixed(2), label: 'Total' } });
    } catch { /* display-only — the server verifies the real amount */ }
  }, [amount, ready]);

  const handleWalletClick = async (event, wallet) => {
    if (event?.preventDefault) event.preventDefault();
    try {
      const result = await wallet.tokenize(paymentRequestRef.current);
      if (result?.status === 'OK' && result.token) {
        onWalletToken?.(result.token);
      } else {
        setCardError(result?.status === 'CANCELED' ? '' : (result?.message || 'Payment was not completed.'));
      }
    } catch (e) {
      setCardError(e?.message || 'Payment was not completed.');
    }
  };

  // Any tokenised source (card or wallet) → server-side charge. The customer
  // sees a plain message on failure; the real Square error is logged
  // server-side by the charge handler (and echoed to the console here).
  const chargeFn = async (orderId, token) => {
    try {
      if (!orderId || !token) return { success: false, error: 'Missing payment details. Please try again.' };
      const res = await base44.functions.invoke('squareCheckout', {
        action: 'charge', vendor_id: vendorId, order_id: orderId, token,
      });
      if (!res.data?.ok) {
        console.error('Square charge rejected:', res.data?.error || 'unknown');
        return { success: false, error: plainPaymentError(res.data?.error) };
      }
      return { success: true, order: res.data.order, square_payment_id: res.data.square_payment_id };
    } catch (e) {
      console.error('Square charge failed:', e?.message || e);
      return { success: false, error: plainPaymentError(e?.message) };
    }
  };

  useImperativeHandle(ref, () => ({
    // Card element: tokenise here in the browser, then charge server-side.
    confirmPayment: async (orderId) => {
      try {
        if (loadError) return { success: false, error: CARD_UNAVAILABLE };
        if (!ready || !cardRef.current) {
          return { success: false, error: 'Card input is still loading.' };
        }
        if (!orderId) return { success: false, error: 'Missing order. Please try again.' };
        const tokenized = await cardRef.current.tokenize();
        if (tokenized?.status !== 'OK' || !tokenized.token) {
          return { success: false, error: tokenized?.message || 'Check your card details and try again.' };
        }
        return await chargeFn(orderId, tokenized.token);
      } catch (e) {
        console.error('Square card payment failed:', e?.message || e);
        return { success: false, error: plainPaymentError(e?.message) };
      }
    },
    charge: chargeFn,
  }), [vendorId, ready, loadError]);

  if (loadError) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
        <p className="text-sm text-red-600">{loadError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <Lock className="w-3 h-3" />
        <span>Card details are encrypted by Square — they never touch our servers</span>
      </div>
      {/* Wallet hosts are ALWAYS mounted (hidden until attached) — same
          attach-throws-on-missing-element rule as the card host. */}
      <div className="flex gap-2">
        <div ref={appleElRef} className={cn('h-10 min-w-[140px]', !wallets.applePay && 'hidden')} />
        <div ref={gpayElRef} className={cn('h-10 min-w-[140px]', !wallets.googlePay && 'hidden')} />
      </div>
      <div className="relative">
        {/* ALWAYS mounted — never behind a conditional branch. */}
        <div ref={cardElRef} className={cn('p-3 border rounded-lg bg-white', !ready && 'h-14')} />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading secure card payment…</span>
          </div>
        )}
      </div>
      {cardError && <p className="text-sm text-red-600">{cardError}</p>}
    </div>
  );
});

export default VendorSquareCheckout;