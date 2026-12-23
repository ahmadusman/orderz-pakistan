import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { CheckCircle, XCircle, Loader2, Gift, Phone, Store } from 'lucide-react';
import UdhaarPinPad from '@/components/display/UdhaarPinPad';
import { POLL_MS, isRateLimited, startPoll } from '@/lib/pollLoop';

// THE CUSTOMER'S PHONE VIEW
//
// Opened by scanning the QR on the till. It reads the live transaction through
// the session token only — never the database directly — and stops the moment
// the session ends (paid, suspended or replaced), so a saved link can never
// show a later transaction.
//
// Adding a number here enrolls a new member or links an existing card, exactly
// like the cashier typing it at the till; the till adopts the member and the
// points land on that account when the sale is paid.

function money(value, currency) {
  return `${currency || ''} ${(Number(value) || 0).toFixed(2)}`;
}

export default function CustomerDisplay() {
  const token = new URLSearchParams(window.location.search).get('token') || '';

  const [display, setDisplay] = useState(null);
  const [ended, setEnded] = useState(null);
  const [finalTotal, setFinalTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState('');
  const endedRef = useRef(false);
  // Pinned from the first answer so every later poll is a get-by-id.
  const sessionIdRef = useRef('');

  useEffect(() => {
    if (!token) {
      endedRef.current = true;
      setEnded('unknown');
      setLoading(false);
      return;
    }
    let alive = true;

    // ONE poller, every 2.5s, and by id as soon as the server has told us the
    // session's id: a filtered list per tick is what the platform's
    // entity_list budget rejects, and a get-by-id has its own, larger budget.
    // It stops for good when the session ends.
    const load = async () => {
      try {
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'get_customer_display',
          session_token: token,
          session_id: sessionIdRef.current || '',
        });
        if (!alive) return false;
        const data = res.data || {};
        if (data.session_id) sessionIdRef.current = data.session_id;
        if (data.ended) {
          endedRef.current = true;
          setDisplay(null);
          setFinalTotal(data.total ?? null);
          setEnded(data.end_reason || 'ended');
          return true;
        }
        if (data.display) setDisplay(data.display);
      } catch (e) {
        // A rate-limit answer backs off (see pollLoop) instead of retrying.
        if (isRateLimited(e?.message || e?.response?.data?.error)) throw e;
        // Anything else keeps the last view — the next tick retries.
      } finally {
        if (alive) setLoading(false);
      }
      return false;
    };

    load().catch(() => {});
    const stop = startPoll(load, POLL_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (attaching) return;
    setAttaching(true);
    setError('');
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'customer_display_attach',
        session_token: token,
        phone,
        name,
      });
      if (res.data?.error) throw new Error(res.data.error);
      if (res.data?.display) setDisplay(res.data.display);
      setPhone('');
      setName('');
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          'That number could not be added. Please try again.'
      );
    } finally {
      setAttaching(false);
    }
  };

  // ── Ended: the transaction is over, nothing live is shown any more ──
  if (ended) {
    const paid = ended === 'paid';
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm p-8 text-center">
          {paid ? (
            <CheckCircle className="w-12 h-12 text-green-500 mx-auto" />
          ) : (
            <XCircle className="w-12 h-12 text-slate-400 mx-auto" />
          )}
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            {paid ? 'Transaction complete' : 'Session ended'}
          </h1>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            {paid
              ? 'Thank you! Your rewards points have been added to your account.'
              : 'This order is no longer on screen. Ask the cashier for a new code.'}
          </p>
          {paid && finalTotal != null && (
            <p className="mt-4 text-2xl font-bold text-slate-900">
              {money(finalTotal, display?.currency || '')}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
      </div>
    );
  }

  if (!display) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm p-8 text-center">
          <XCircle className="w-12 h-12 text-slate-400 mx-auto" />
          <h1 className="mt-4 text-lg font-bold text-slate-900">Link not active</h1>
          <p className="mt-2 text-sm text-slate-500">
            Scan the code on the till screen to see your order.
          </p>
        </div>
      </div>
    );
  }

  const member = display.member;
  const currency = display.currency;

  // ── PIN ENROLLMENT ONLY ──
  // The customer record asked this customer to set their Udhaar PIN: there is
  // no sale on screen, so the order and rewards blocks would be noise. Just the
  // pad, and the confirmation once the PIN is saved.
  if (display.udhaar?.mode === 'enrollment') {
    return (
      <div className="min-h-screen bg-slate-100">
        <div className="max-w-md mx-auto px-4 py-6 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center">
              <Store className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {display.store_name || 'Udhaar PIN'}
              </p>
              <p className="text-[11px] text-slate-500">
                {display.udhaar.customer_name
                  ? `Udhaar PIN for ${display.udhaar.customer_name}`
                  : 'Set your Udhaar PIN'}
              </p>
            </div>
          </div>

          <UdhaarPinPad
            token={token}
            udhaar={display.udhaar}
            currency={currency}
            storeName={display.store_name}
          />

          <p className="text-center text-[11px] text-slate-500 leading-relaxed px-4">
            This PIN approves your udhaar payments. It is stored as a one-way
            hash — staff can reset it, but never see it.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="max-w-md mx-auto px-4 py-6 space-y-4">
        {/* Store */}
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center">
            <Store className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">
              {display.store_name || 'Your order'}
            </p>
            <p className="text-[11px] text-slate-500">Live from the counter</p>
          </div>
        </div>

        {/* Udhaar approval. This pad lives ONLY on the customer's own screen:
            the cashier's till asks for the approval and waits, and never shows
            a PIN pad. */}
        <UdhaarPinPad
          token={token}
          udhaar={display.udhaar}
          currency={currency}
          storeName={display.store_name}
        />

        {/* Items */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Your order
            </p>
          </div>
          {display.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">
              Waiting for items…
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {display.items.map((item, i) => (
                <li key={i} className="px-4 py-3 flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-md bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center">
                    {item.quantity}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-900 leading-snug">{item.name}</p>
                    {item.variation && (
                      <p className="text-[11px] text-slate-500">{item.variation}</p>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 shrink-0">
                    {money(item.subtotal, currency)}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="px-4 py-3 border-t border-slate-100 space-y-1.5">
            <Row label="Subtotal" value={money(display.subtotal, currency)} />
            {display.discount_amount > 0 && (
              <Row
                label="Discount"
                value={`− ${money(display.discount_amount, currency)}`}
              />
            )}
            {display.tax_amount > 0 && (
              <Row label="Tax" value={money(display.tax_amount, currency)} />
            )}
            <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
              <span className="text-sm font-semibold text-slate-900">Total</span>
              <span className="text-lg font-bold text-slate-900">
                {money(display.total, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Rewards */}
        {member ? (
          <div className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-blue-600" />
              <p className="text-sm font-semibold text-slate-900">
                {member.name || 'Rewards member'}
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-[11px] text-slate-500">You'll earn when paid</p>
                <p className="text-2xl font-bold text-blue-600">
                  {display.pending_points} pts
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Current balance</p>
                <p className="text-sm font-semibold text-slate-900">
                  {member.available_points} pts
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-slate-400">
              Points are added when the cashier completes the payment.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-blue-600" />
              <p className="text-sm font-semibold text-slate-900">
                Collect rewards on this order
              </p>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Enter your phone number — already a member? The same number links
              your card. No password, no code to wait for.
            </p>
            <div className="mt-3 space-y-2">
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="Phone number"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name (optional)"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
              {error && (
                <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={attaching || phone.trim().length < 6}
                className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {attaching ? 'Adding…' : 'Add my number'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-700">{value}</span>
    </div>
  );
}