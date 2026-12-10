import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { startPayfastCheckout } from '@/lib/payfastCheckout';
import {
  Loader2, CheckCircle2, XCircle, Clock, RefreshCw, ArrowRight, Store,
} from 'lucide-react';

// The page a customer lands on after a hosted payment (PayFast SUCCESS_URL /
// FAILURE_URL → ?order=<order_id>).
//
// THE TRUTH COMES FROM OUR DATABASE, NEVER FROM THE URL: only the verified
// server callback (or the vendor in Pending Payments) can mark an order paid,
// so this page just reads payment_status and reacts:
//   paid                → success + hand-off into the normal post-order flow
//   awaiting_verification → "Confirming your payment…", poll every 3s (≤60s)
//   failed              → friendly failure, retry PayFast or go back to the store

const POLL_INTERVAL_MS = 3000;
const POLL_WINDOW_MS = 60000;

const phoneKey = (orderId) => `payfast_return_phone_${orderId}`;

function readStoredPhone(orderId) {
  try { return localStorage.getItem(phoneKey(orderId)) || ''; } catch (_) { return ''; }
}

function money(amount, currency) {
  const value = Number(amount) || 0;
  const code = String(currency || 'PKR').toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(value);
  } catch (_) {
    return `${value.toFixed(2)} ${code}`.trim();
  }
}

export default function OrderStatus() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const orderId = searchParams.get('order') || searchParams.get('basket_id') || '';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pollExpired, setPollExpired] = useState(false);
  const [phone, setPhone] = useState(() => readStoredPhone(orderId));
  const [phoneInput, setPhoneInput] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(6);
  // Bumped by "Check again" to restart the poll loop.
  const [pollKey, setPollKey] = useState(0);

  // The poll loop reads the phone through a ref so submitting it re-runs the
  // effect (deps) while the timer closure always sees the current value.
  const phoneRef = useRef(phone);
  phoneRef.current = phone;

  useEffect(() => {
    if (!orderId) {
      setLoading(false);
      setError('No order was specified.');
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    const startedAt = Date.now();

    const tick = async () => {
      let payload = {};
      try {
        const res = await base44.functions.invoke('getOrderPaymentStatus', {
          order_id: orderId,
          customer_phone: phoneRef.current || undefined,
        });
        payload = res?.data || {};
      } catch (e) {
        if (!cancelled) {
          setLoading(false);
          setError(e?.response?.data?.error || 'We could not check your payment. Please try again.');
        }
        return;
      }
      if (cancelled) return;

      setLoading(false);
      setData(payload);

      const status = String(payload?.order?.payment_status || '');
      if (!payload?.authorized) return;

      if (status === 'awaiting_verification' && Date.now() - startedAt < POLL_WINDOW_MS) {
        timer = setTimeout(tick, POLL_INTERVAL_MS);
      } else if (status === 'awaiting_verification') {
        setPollExpired(true);
      }
    };

    setPollExpired(false);
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, phone, pollKey]);

  const order = data?.order || null;
  const store = data?.store || {};
  const authorized = !!data?.authorized;
  const needsPhone = !!data && !authorized && data.requires_phone !== false;
  const paymentStatus = String(order?.payment_status || '');
  const isPaid = authorized && paymentStatus === 'paid';
  const isAwaiting = authorized && paymentStatus === 'awaiting_verification';
  const isFailed = authorized && (paymentStatus === 'failed' || order?.status === 'cancelled');

  const storeHref = store.slug ? `/WebMenu?slug=${encodeURIComponent(store.slug)}` : '/';

  // Paid: the order is live for the vendor (kitchen/accept) exactly like a
  // verified manual transfer. A signed-in customer is taken into their normal
  // order tracking; a guest keeps the confirmation right here.
  useEffect(() => {
    if (!isPaid || !order) return undefined;
    try { localStorage.removeItem(phoneKey(orderId)); } catch (_) { /* ignore */ }
    if (!data?.viewer_is_customer) return undefined;
    const interval = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(interval);
  }, [isPaid, order, data?.viewer_is_customer, orderId]);

  useEffect(() => {
    if (isPaid && data?.viewer_is_customer && secondsLeft <= 0) {
      navigate('/CustomerOrderHistory');
    }
  }, [isPaid, data?.viewer_is_customer, secondsLeft, navigate]);

  const submitPhone = (e) => {
    e.preventDefault();
    const value = phoneInput.trim();
    if (value.replace(/\D/g, '').length < 6) {
      setError('Enter the phone number this order was placed with.');
      return;
    }
    setError('');
    try { localStorage.setItem(phoneKey(orderId), value); } catch (_) { /* ignore */ }
    setPhone(value);
  };

  const retryPayment = async () => {
    if (retrying) return;
    setRetrying(true);
    setError('');
    try {
      // Redirects the browser to PayFast's hosted page on success.
      await startPayfastCheckout(orderId, phoneRef.current || undefined);
    } catch (e) {
      setRetrying(false);
      setError(e?.message || 'Could not reopen the payment page. Please try again.');
    }
  };

  const shell = (children) => (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card border rounded-2xl p-6 shadow-sm space-y-5">
        {children}
      </div>
    </div>
  );

  const header = (icon, title, subtitle) => (
    <div className="text-center space-y-3">
      <div className="flex justify-center">{icon}</div>
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );

  const orderLine = order && (
    <div className="rounded-xl bg-muted/50 px-4 py-3 text-sm space-y-1">
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">Order</span>
        <span className="font-medium text-foreground">{order.order_number || order.id}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">Amount</span>
        <span className="font-medium text-foreground">{money(order.total_amount, store.currency)}</span>
      </div>
      {store.name && (
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Store</span>
          <span className="font-medium text-foreground">{store.name}</span>
        </div>
      )}
    </div>
  );

  if (loading) {
    return shell(
      <>
        <div className="flex justify-center"><Loader2 className="w-10 h-10 animate-spin text-muted-foreground" /></div>
        <p className="text-center text-sm text-muted-foreground">Checking your payment…</p>
      </>
    );
  }

  if (!orderId) {
    return shell(
      <>
        {header(<XCircle className="w-12 h-12 text-destructive" />, 'No order found', 'This link is missing its order.')}
        <Button className="w-full" onClick={() => navigate('/')}>Back to store</Button>
      </>
    );
  }

  if (needsPhone) {
    return shell(
      <>
        {header(
          <Store className="w-12 h-12 text-muted-foreground" />,
          'Confirm this is your order',
          'Enter the phone number this order was placed with.'
        )}
        <form onSubmit={submitPhone} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="order-phone">Phone number</Label>
            <Input
              id="order-phone"
              inputMode="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="03xx xxxxxxx"
            />
          </div>
          <Button type="submit" className="w-full">Check my order</Button>
        </form>
        {error && <p className="text-sm text-destructive text-center">{error}</p>}
      </>
    );
  }

  // Authorized lookup refused: the order belongs to another account and this
  // browser cannot prove the guest phone number.
  if (data && !authorized && !needsPhone) {
    return shell(
      <>
        {header(
          <Store className="w-12 h-12 text-muted-foreground" />,
          'This order is not available here',
          'Sign in with the account that placed it, or open the store menu to order.'
        )}
        <Button className="w-full" onClick={() => navigate(storeHref)}>Back to store</Button>
      </>
    );
  }

  if (error && !order) {
    return shell(
      <>
        {header(<XCircle className="w-12 h-12 text-destructive" />, 'We could not check your payment', error)}
        <Button className="w-full" onClick={() => window.location.reload()}>
          <RefreshCw className="w-4 h-4 mr-2" /> Try again
        </Button>
      </>
    );
  }

  if (isPaid) {
    return shell(
      <>
        {header(
          <CheckCircle2 className="w-14 h-14 text-green-600" />,
          'Payment received',
          `${store.name ? `${store.name} has` : 'We have'} your order — it is being confirmed now.`
        )}
        {orderLine}
        <div className="space-y-2">
          {data?.viewer_is_customer ? (
            <>
              <Button className="w-full" onClick={() => navigate('/CustomerOrderHistory')}>
                Track my order <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Taking you to your orders in {Math.max(secondsLeft, 0)}s
              </p>
            </>
          ) : (
            <>
              <Button className="w-full" onClick={() => navigate(storeHref)}>Back to store</Button>
              <p className="text-xs text-center text-muted-foreground">
                Keep your order number handy — the store will contact you about your order.
              </p>
            </>
          )}
        </div>
      </>
    );
  }

  if (isAwaiting) {
    return shell(
      <>
        {header(
          pollExpired
            ? <Clock className="w-14 h-14 text-amber-500" />
            : <Loader2 className="w-12 h-12 animate-spin text-muted-foreground" />,
          pollExpired ? 'Still confirming your payment' : 'Confirming your payment…',
          pollExpired
            ? 'This is taking longer than usual. Your payment is safe — the store will confirm it as soon as it arrives.'
            : 'This usually takes a few seconds. Please keep this page open.'
        )}
        {orderLine}
        <div className="space-y-2">
          <Button
            className="w-full"
            variant={pollExpired ? 'default' : 'outline'}
            onClick={() => { setPollExpired(false); setLoading(true); setPollKey((k) => k + 1); }}
          >
            <RefreshCw className="w-4 h-4 mr-2" /> Check again
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => navigate(storeHref)}>
            Back to store
          </Button>
        </div>
      </>
    );
  }

  if (isFailed) {
    const cancelled = order?.status === 'cancelled';
    return shell(
      <>
        {header(
          <XCircle className="w-14 h-14 text-destructive" />,
          cancelled ? 'This order was cancelled' : 'Your payment did not go through',
          cancelled
            ? 'No money was taken for this order.'
            : (order?.payment_failure_reason || 'The card or wallet payment was not completed. No money was taken.')
        )}
        {orderLine}
        {!cancelled && (
          <div className="space-y-2">
            <Button className="w-full" onClick={retryPayment} disabled={retrying}>
              {retrying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              {retrying ? 'Opening payment…' : 'Try payment again'}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => navigate(storeHref)}>
              Back to store
            </Button>
          </div>
        )}
        {cancelled && (
          <Button className="w-full" onClick={() => navigate(storeHref)}>Back to store</Button>
        )}
        {error && <p className="text-sm text-destructive text-center">{error}</p>}
      </>
    );
  }

  // Authorized, but the money has not been confirmed yet (e.g. the customer
  // closed the payment page before finishing).
  return shell(
    <>
      {header(
        <Clock className="w-14 h-14 text-amber-500" />,
        'This order is not paid yet',
        'Finish the payment to send your order to the store.'
      )}
      {orderLine}
      <div className="space-y-2">
        <Button className="w-full" onClick={retryPayment} disabled={retrying}>
          {retrying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          {retrying ? 'Opening payment…' : 'Pay now'}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => navigate(storeHref)}>
          Back to store
        </Button>
      </div>
      {error && <p className="text-sm text-destructive text-center">{error}</p>}
    </>
  );
}