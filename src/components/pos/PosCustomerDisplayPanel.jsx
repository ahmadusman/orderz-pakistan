import React, { useState, useEffect, useRef, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { QrCode, Copy, CheckCircle, RefreshCw } from 'lucide-react';

// CUSTOMER DISPLAY — the QR the customer scans to watch this transaction.
//
// It sits permanently in the order screen beside the payment controls, NOT in a
// popup: a popup could be closed mid-sale (to ring the next item) and that used
// to end the customer's session while they were still watching. Here the link
// lives exactly as long as the transaction — the parent ends it on payment or
// suspend, and a new transaction gets a fresh one.
//
// Every cart change is pushed to the session, so the customer's phone shows
// items, total and the points this sale will earn as the cashier rings. A
// customer who attaches their own number from their phone comes back on the next
// sync and is adopted here, exactly as if the cashier had typed it.

export default function PosCustomerDisplayPanel({
  terminalToken,
  transactionId,
  items,
  subtotal,
  discountAmount,
  taxAmount,
  total,
  currency,
  loyaltyCustomer,
  pendingPoints,
  offline,
  onCustomerAttached,
  onSession,
}) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [attachedName, setAttachedName] = useState('');
  const sessionRef = useRef(null);

  const url = session
    ? `${window.location.origin}/CustomerDisplay?token=${session.token}`
    : '';
  const qrUrl = url
    ? `https://api.qrserver.com/v1/create-qr-code/?size=360x360&data=${encodeURIComponent(url)}&qzone=1`
    : '';

  // Open (or reuse) the session for this transaction. The server keeps one
  // session per transaction, so this can never retire the link already on the
  // customer's phone.
  useEffect(() => {
    let cancelled = false;
    sessionRef.current = null;
    setSession(null);
    (async () => {
      if (offline) {
        setError('Needs a connection');
        return;
      }
      if (!transactionId) return;
      try {
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'open_customer_display',
          terminal_token: terminalToken,
          transaction_id: transactionId,
          items,
          subtotal,
          discount_amount: discountAmount,
          tax_amount: taxAmount,
          total,
          currency,
          loyalty_customer: loyaltyCustomer || null,
        });
        if (cancelled) return;
        if (res.data?.error) throw new Error(res.data.error);
        // Keep the session id: every later sync is a get-by-id, not a filtered
        // list (entity_list is the call the platform rate-limits).
        const s = { id: res.data.session_id || '', token: res.data.session_token, transactionId };
        sessionRef.current = s;
        setSession(s);
        setError('');
        onSession?.(s);
      } catch (e) {
        if (!cancelled) setError(e?.message || 'Display unavailable');
      }
    })();
    return () => {
      cancelled = true;
    };
    // Opened per transaction; the cart itself is pushed by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionId]);

  const push = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'sync_customer_display',
        terminal_token: terminalToken,
        session_token: s.token,
        session_id: s.id,
        transaction_id: s.transactionId,
        items,
        subtotal,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        total,
        currency,
        loyalty_customer: loyaltyCustomer || null,
      });
      if (res.data?.error) return;
      const attached = res.data?.customer_attached;
      if (attached?.phone) {
        const same =
          String(attached.phone || '').replace(/\D/g, '') ===
          String(loyaltyCustomer?.phone || '').replace(/\D/g, '');
        if (!same) onCustomerAttached?.(attached);
        setAttachedName(attached.name || '');
      }
    } catch {
      // A dropped push is retried by the next one — never blocks the till.
    }
  }, [
    terminalToken,
    items,
    subtotal,
    discountAmount,
    taxAmount,
    total,
    currency,
    loyaltyCustomer,
    onCustomerAttached,
  ]);

  // Push on every cart change (debounced), and poll so a customer attaching
  // themselves shows up on the till even while nothing is ringing.
  useEffect(() => {
    if (!session) return;
    const t = setTimeout(push, 600);
    return () => clearTimeout(t);
  }, [session, push]);

  useEffect(() => {
    if (!session) return;
    const id = setInterval(push, 3000);
    return () => clearInterval(id);
  }, [session, push]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable — the QR is the primary path */
    }
  };

  return (
    <div className="px-4 py-3 border-t border-gray-200 bg-white shrink-0">
      <div className="flex items-center gap-1.5 mb-2">
        <QrCode className="w-3.5 h-3.5 text-blue-600" />
        <p className="text-[11px] font-bold text-gray-800">Customer Display</p>
        <span
          className={`ml-auto text-[10px] font-medium ${
            session ? 'text-green-600' : 'text-gray-400'
          }`}
        >
          {session ? 'Live' : offline ? 'Offline' : '…'}
        </span>
      </div>

      {error ? (
        <p className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">
          {error}
        </p>
      ) : !session ? (
        <div className="flex items-center gap-2 py-3 text-gray-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span className="text-[10px]">Opening display…</span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5">
          <img
            src={qrUrl}
            alt="Customer display QR code"
            className="w-[86px] h-[86px] rounded-lg border border-gray-200 bg-white shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] text-gray-500 leading-snug">
              Customer scans this to follow the order and add rewards.
            </p>
            <div
              className={`mt-1.5 rounded-md px-2 py-1 text-[10px] flex items-center gap-1 ${
                loyaltyCustomer
                  ? 'bg-green-50 border border-green-200 text-green-800'
                  : 'bg-gray-50 border border-gray-200 text-gray-500'
              }`}
            >
              {loyaltyCustomer ? (
                <>
                  <CheckCircle className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {loyaltyCustomer.name || attachedName || 'Member'} attached
                    {pendingPoints > 0 ? ` · ${pendingPoints} pts` : ''}
                  </span>
                </>
              ) : (
                <span className="truncate">Waiting for customer…</span>
              )}
            </div>
            <button
              onClick={copyLink}
              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-gray-500 hover:text-gray-800"
            >
              <Copy className="w-3 h-3" />
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}