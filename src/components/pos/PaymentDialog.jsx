import React, { useState, useEffect, useRef } from 'react';
import { X, Banknote, CreditCard, Split, CheckCircle, Minus, Plus, Gift, Loader2, AlertCircle, Wallet } from 'lucide-react';
import CreditTenderPanel from './CreditTenderPanel';

export default function PaymentDialog({ total, currency, loading, onPay, onClose, vendorId, terminalToken, transactionId, isStandalone, offlineMode, capturePhone }) {
  const [mode, setMode] = useState(null); // 'cash' | 'card' | 'split' | 'gift_card' | 'credit'
  // The udhaar tender chosen in the credit panel (customer + how much is on
  // credit). The SERVER re-checks the balance, the limit and the PIN.
  const [credit, setCredit] = useState({ ready: false });
  // Optional customer phone, collected at settlement so the party earns loyalty
  // points on this check. Only shown where the host asks for it (capturePhone).
  const [customerPhone, setCustomerPhone] = useState('');
  const pay = (method, data) => {
    const phone = customerPhone.trim();
    onPay(method, { ...(data || {}), ...(phone ? { phone } : {}) });
  };
  const [cashAmount, setCashAmount] = useState(total);
  const [cardAmount, setCardAmount] = useState(0);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardData, setGiftCardData] = useState(null);
  const [giftCardLoading, setGiftCardLoading] = useState(false);
  const [giftCardError, setGiftCardError] = useState(null);
  // Gift-card PIN handshake: the customer approves on their display before we
  // charge the card. 'idle' | 'waiting'.
  const [gcPhase, setGcPhase] = useState('idle');
  const gcPollRef = useRef(null);

  // ── Card terminal (push amount straight to the terminal) ──
  const [termPhase, setTermPhase] = useState('idle'); // idle | sending | awaiting | error
  const [termMsg, setTermMsg] = useState('');
  const [checkoutId, setCheckoutId] = useState(null);
  const [provider, setProvider] = useState('');
  const pollRef = useRef(null);

  const change = cashAmount - total;

  const handleCheckGiftCard = async () => {
    setGiftCardLoading(true);
    setGiftCardError(null);
    setGiftCardData(null);
    try {
      // Verified SERVER-SIDE: a till or waiter tablet runs on a terminal token
      // with no vendor login, so gift-card records (vendor-private) are not
      // readable from the browser. redeemGiftCard's balance check needs no
      // login and is scoped to this terminal's vendor.
      const { base44 } = await import('@/api/base44Client');
      const res = await base44.functions.invoke('redeemGiftCard', {
        code: giftCardCode.trim().toUpperCase(),
        amount: 0,
        validate_only: true,
        vendor_id: vendorId || null,
      });
      const data = res?.data || {};
      if (data.error) { setGiftCardError(data.error); return; }
      setGiftCardData(data);
    } catch (e) { setGiftCardError(e?.response?.data?.error || 'Failed to verify gift card'); }
    finally { setGiftCardLoading(false); }
  };

  // Gift card is PIN-protected: ask the customer to approve on their display,
  // poll until approved, then charge. The server also enforces this, so the
  // sale can't complete without the approval.
  const stopGcPoll = () => {
    if (gcPollRef.current) { clearInterval(gcPollRef.current); gcPollRef.current = null; }
  };

  const handleConfirmGiftCard = async () => {
    const code = giftCardCode.trim().toUpperCase();
    setGiftCardError(null);
    setGiftCardLoading(true);
    try {
      const { base44 } = await import('@/api/base44Client');
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'giftcard_pin_request',
        terminal_token: terminalToken,
        code,
        amount: total,
      });
      if (!res?.data?.needs_pin) {
        setGiftCardError(res?.data?.error || 'Could not start PIN approval.');
        return;
      }
      setGcPhase('waiting');
      // Poll for approval.
      gcPollRef.current = setInterval(async () => {
        try {
          const { base44: b } = await import('@/api/base44Client');
          const s = await b.functions.invoke('managePOSTerminal', {
            action: 'giftcard_pin_status',
            terminal_token: terminalToken,
            code,
          });
          const st = s?.data?.status;
          if (st === 'approved') {
            stopGcPoll();
            setGcPhase('idle');
            pay('gift_card', { code });
          }
        } catch { /* keep polling */ }
      }, 2500);
    } catch (e) {
      const d = e?.response?.data || {};
      setGiftCardError(
        d.no_display
          ? 'Open the customer display for this terminal first, then try again.'
          : (d.error || 'Could not start PIN approval.'),
      );
    } finally {
      setGiftCardLoading(false);
    }
  };

  const cancelGiftCardPin = () => {
    stopGcPoll();
    setGcPhase('idle');
  };

  useEffect(() => () => stopGcPoll(), []);

  const finalizeCard = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    setTermPhase('idle');
    setCheckoutId(null);
    pay('card');
  };

  const handleCardConfirm = async () => {
    setTermPhase('sending');
    setTermMsg('');
    try {
      const { base44 } = await import('@/api/base44Client');
      const res = await base44.functions.invoke('pushToTerminal', {
        action: 'create',
        amount: total,
        currency,
        vendor_id: vendorId,
      });
      const data = res.data || {};
      if (data.success && data.checkout_id) {
        setCheckoutId(data.checkout_id);
        setProvider(data.provider || 'terminal');
        setTermPhase('awaiting');
      } else {
        setTermPhase('error');
        setTermMsg(data.message || 'Could not reach the payment terminal.');
      }
    } catch (e) {
      setTermPhase('error');
      setTermMsg(e.response?.data?.error || e.message || 'Terminal request failed.');
    }
  };

  useEffect(() => {
    if (termPhase !== 'awaiting' || !checkoutId) return;
    let ticks = 0;
    pollRef.current = setInterval(async () => {
      ticks += 1;
      try {
        const { base44 } = await import('@/api/base44Client');
        const res = await base44.functions.invoke('pushToTerminal', {
          action: 'status',
          checkout_id: checkoutId,
          vendor_id: vendorId,
        });
        const data = res.data || {};
        if (data.completed) { finalizeCard(); }
        else if (data.status === 'CANCELED') {
          setTermPhase('error');
          setTermMsg('Payment was canceled on the terminal.');
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        }
      } catch { /* keep polling */ }
      if (ticks >= 40 && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }, 3000);
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [termPhase, checkoutId]);

  const handleQuickCash = (amount) => {
    setCashAmount(Math.round(amount * 100) / 100);
  };

  const handleSplitAdjust = (field, delta) => {
    if (field === 'cash') {
      const newVal = Math.max(0, Math.round((cashAmount + delta) * 100) / 100);
      setCashAmount(newVal);
      setCardAmount(Math.round((total - newVal) * 100) / 100);
    } else {
      const newVal = Math.max(0, Math.round((cardAmount + delta) * 100) / 100);
      setCardAmount(newVal);
      setCashAmount(Math.round((total - newVal) * 100) / 100);
    }
  };

  const handleSplitInput = (field, val) => {
    const num = parseFloat(val) || 0;
    if (field === 'cash') {
      setCashAmount(num);
      setCardAmount(Math.round((total - num) * 100) / 100);
    } else {
      setCardAmount(num);
      setCashAmount(Math.round((total - num) * 100) / 100);
    }
  };

  const handleConfirm = () => {
    if (mode === 'cash') {
      pay('cash');
    } else if (mode === 'card') {
      pay('card');
    } else if (mode === 'split') {
      pay('split', { cash: cashAmount, card: cardAmount });
    } else if (mode === 'credit' && credit.ready) {
      pay('credit', {
        credit_customer_id: credit.customer?.id,
        credit_customer_phone: credit.customer?.customer_phone,
        credit_customer_name: credit.customer?.customer_name,
        credit_amount: credit.credit,
        cash_received: credit.cash,
        credit_override_pin: credit.pin || null,
        // The server-held approval this charge is committed against. Without a
        // valid one the sale is refused — the UI never decides that.
        credit_authorization_id: credit.authorization_id || null,
      });
    }
  };

  const quickCashOptions = [total, Math.ceil(total), Math.ceil(total / 10) * 10, Math.ceil(total / 20) * 20];

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-md w-full border border-gray-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-200 shrink-0">
          <div>
            <p className="font-bold text-gray-900 text-base">Payment</p>
            <p className="text-gray-500 text-xs mt-0.5">
              Total Due: <span className="font-semibold text-gray-900">{currency} {total.toFixed(2)}</span>
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5">
          {capturePhone && (
            <div className="mb-4">
              <p className="text-xs font-semibold text-gray-700 mb-2">
                Phone <span className="font-normal text-gray-400">— optional, earns loyalty points</span>
              </p>
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                inputMode="tel"
                placeholder="e.g. 416 555 0134"
                className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 outline-none"
              />
            </div>
          )}

          {/* Payment Method Selection */}
          {!mode && (
            <div className="space-y-3">
              <button
                onClick={() => { setMode('cash'); setCashAmount(total); }}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-green-500 hover:bg-green-50 transition text-left"
              >
                <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                  <Banknote className="w-6 h-6 text-green-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Cash</p>
                  <p className="text-gray-500 text-xs">Accept cash payment</p>
                </div>
              </button>

              <button
                onClick={() => setMode('card')}
                disabled={offlineMode}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition text-left disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-200 disabled:hover:bg-transparent"
              >
                <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
                  <CreditCard className="w-6 h-6 text-blue-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Credit / Debit</p>
                  <p className="text-gray-500 text-xs">Card payment via terminal</p>
                </div>
              </button>

              <button
                onClick={() => { setMode('split'); setCashAmount(total); setCardAmount(0); }}
                disabled={offlineMode}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-purple-500 hover:bg-purple-50 transition text-left disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-200 disabled:hover:bg-transparent"
              >
                <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center">
                  <Split className="w-6 h-6 text-purple-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Split Payment</p>
                  <p className="text-gray-500 text-xs">Part cash, part card</p>
                </div>
              </button>

              <button
                onClick={() => { setMode('credit'); setCredit({ ready: false }); }}
                disabled={offlineMode}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-amber-500 hover:bg-amber-50 transition text-left disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-200 disabled:hover:bg-transparent"
              >
                <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Wallet className="w-6 h-6 text-amber-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Udhaar / Credit</p>
                  <p className="text-gray-500 text-xs">Put all or part of the bill on a customer’s tab</p>
                </div>
              </button>

              <button
                onClick={() => { setMode('gift_card'); setGiftCardCode(''); setGiftCardData(null); setGiftCardError(null); }}
                disabled={offlineMode}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-amber-500 hover:bg-amber-50 transition text-left disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-200 disabled:hover:bg-transparent"
              >
                <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Gift className="w-6 h-6 text-amber-600" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900 text-sm">Gift Card</p>
                  <p className="text-gray-500 text-xs">Redeem a gift card</p>
                </div>
              </button>

              {offlineMode && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  You're offline — only cash sales can be taken right now. Card, split and gift-card
                  payments need a connection; the sale will sync at the server's price when it returns.
                </p>
              )}
            </div>
          )}

          {/* Udhaar / Credit Mode */}
          {mode === 'credit' && (
            <div className="space-y-4">
              <CreditTenderPanel
                terminalToken={terminalToken}
                currency={currency}
                total={total}
                transactionId={transactionId}
                onChange={setCredit}
              />
              <button
                onClick={handleConfirm}
                disabled={loading || !credit.ready}
                className="w-full bg-amber-600 text-white font-bold py-3.5 rounded-xl hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    Charge on udhaar
                  </>
                )}
              </button>
            </div>
          )}

          {/* Gift Card Mode */}
          {mode === 'gift_card' && (
            <div className="space-y-4">
              <div>
                <p className="text-gray-500 text-xs mb-1.5">Enter Gift Card Code</p>
                <input
                  type="text"
                  value={giftCardCode}
                  onChange={(e) => { setGiftCardCode(e.target.value.toUpperCase()); setGiftCardData(null); setGiftCardError(null); }}
                  placeholder="ABCD-EFGH-JKLM"
                  className="w-full text-center text-lg font-mono tracking-wider bg-gray-50 rounded-xl py-3 border border-gray-200 focus:border-amber-500 outline-none"
                  maxLength={14}
                />
              </div>

              {giftCardError && (
                <div className="flex items-center gap-2 p-2.5 bg-red-50 rounded-lg text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {giftCardError}
                </div>
              )}

              {giftCardData && (
                <div className="bg-amber-50 rounded-xl p-4 text-center">
                  <p className="text-xs text-gray-500 mb-0.5">Balance Available</p>
                  <p className="text-2xl font-bold text-amber-700">{currency} {giftCardData.current_balance?.toFixed(2)}</p>
                  {giftCardData.current_balance < total && (
                    <p className="text-xs text-red-500 mt-1">Insufficient balance for this order</p>
                  )}
                </div>
              )}

              {!giftCardData ? (
                <button
                  onClick={handleCheckGiftCard}
                  disabled={!giftCardCode.trim() || giftCardLoading}
                  className="w-full bg-gray-100 text-gray-700 font-bold py-3.5 rounded-xl hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                >
                  {giftCardLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    'Check Balance'
                  )}
                </button>
              ) : gcPhase === 'waiting' ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-4 bg-amber-50 rounded-xl">
                    <Loader2 className="w-5 h-5 animate-spin text-amber-600 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-gray-900">Waiting for customer approval</p>
                      <p className="text-xs text-gray-600 mt-0.5">Ask the customer to enter their PIN on their screen.</p>
                    </div>
                  </div>
                  <button
                    onClick={cancelGiftCardPin}
                    className="w-full text-sm text-gray-500 hover:text-gray-700 underline py-1"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleConfirmGiftCard}
                  disabled={loading || giftCardLoading || giftCardData.current_balance < total}
                  className="w-full bg-amber-600 text-white font-bold py-3.5 rounded-xl hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                >
                  {loading || giftCardLoading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5" />
                      Confirm Gift Card Payment
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Cash Mode */}
          {mode === 'cash' && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-gray-500 text-xs mb-1">Amount Tendered</p>
                <input
                  type="number"
                  value={cashAmount}
                  onChange={(e) => setCashAmount(parseFloat(e.target.value) || 0)}
                  className="w-full text-center text-3xl font-bold text-gray-900 bg-gray-50 rounded-xl py-4 border border-gray-200 focus:border-green-500 outline-none"
                />
              </div>

              {/* Quick Cash Buttons */}
              <div className="grid grid-cols-2 gap-2">
                {quickCashOptions.map((amt, i) => (
                  <button
                    key={i}
                    onClick={() => handleQuickCash(amt)}
                    className="py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-semibold hover:bg-gray-200 transition"
                  >
                    {currency} {amt.toFixed(2)}
                  </button>
                ))}
              </div>

              {/* Change */}
              <div className="bg-green-50 rounded-xl p-4 flex items-center justify-between">
                <span className="text-green-700 text-sm font-medium">Change Due</span>
                <span className="text-green-700 text-xl font-bold">
                  {currency} {Math.max(0, change).toFixed(2)}
                </span>
              </div>

              <button
                onClick={handleConfirm}
                disabled={cashAmount < total || loading}
                className="w-full bg-green-600 text-white font-bold py-3.5 rounded-xl hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    Confirm Cash Payment
                  </>
                )}
              </button>
            </div>
          )}

          {/* Card Mode — amount pushed to terminal */}
          {mode === 'card' && (
            <div className="space-y-4">
              {termPhase === 'idle' && (
                <>
                  <div className="text-center py-6">
                    <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4">
                      <CreditCard className="w-8 h-8 text-blue-600" />
                    </div>
                    <p className="text-gray-900 font-semibold text-sm">Charge to Card</p>
                    <p className="text-gray-500 text-xs mt-1">{currency} {total.toFixed(2)}</p>
                    <p className="text-gray-400 text-xs mt-3">The amount is sent to your terminal — no manual entry.</p>
                  </div>
                  <button
                    onClick={handleCardConfirm}
                    disabled={loading}
                    className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-xl hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-5 h-5" /> Send to Terminal
                  </button>
                </>
              )}

              {termPhase === 'sending' && (
                <div className="text-center py-8">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
                  <p className="text-gray-700 font-semibold text-sm">Contacting terminal…</p>
                </div>
              )}

              {termPhase === 'awaiting' && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4">
                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                  </div>
                  <p className="text-gray-900 font-semibold text-sm">Awaiting payment</p>
                  <p className="text-gray-500 text-xs mt-1">{currency} {total.toFixed(2)}</p>
                  <p className="text-gray-400 text-xs mt-3">Ask the customer to tap, insert, or swipe on the {provider} terminal.</p>
                  <div className="flex gap-2 mt-5">
                    <button
                      onClick={() => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } setTermPhase('idle'); setCheckoutId(null); }}
                      className="flex-1 py-3 rounded-xl border border-gray-300 text-gray-700 font-semibold text-sm hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button onClick={finalizeCard} className="flex-1 bg-green-600 text-white font-bold py-3 rounded-xl hover:bg-green-500 text-sm flex items-center justify-center gap-2">
                      <CheckCircle className="w-4 h-4" /> Payment Received
                    </button>
                  </div>
                </div>
              )}

              {termPhase === 'error' && (
                <div className="text-center py-6">
                  <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-3">
                    <AlertCircle className="w-7 h-7 text-amber-600" />
                  </div>
                  <p className="text-gray-900 font-semibold text-sm">Terminal unavailable</p>
                  <p className="text-gray-500 text-xs mt-1">{termMsg}</p>
                  {!isStandalone && (
                    <a href="/CardTerminalSettings" className="block text-blue-600 text-xs font-semibold mt-2 hover:underline">Configure your card terminal →</a>
                  )}
                  <div className="flex gap-2 mt-5">
                    <button onClick={() => setTermPhase('idle')} className="flex-1 py-3 rounded-xl border border-gray-300 text-gray-700 font-semibold text-sm hover:bg-gray-50">Back</button>
                    <button onClick={finalizeCard} className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-500 text-sm">Charge Manually</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Split Mode */}
          {mode === 'split' && (
            <div className="space-y-4">
              {/* Cash Portion */}
              <div className="bg-green-50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Banknote className="w-4 h-4 text-green-600" />
                  <span className="text-green-700 text-sm font-semibold">Cash</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSplitAdjust('cash', -1)}
                    className="w-8 h-8 rounded-lg bg-white border border-green-200 text-green-700 flex items-center justify-center hover:bg-green-100"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    value={cashAmount}
                    onChange={(e) => handleSplitInput('cash', e.target.value)}
                    className="flex-1 text-center text-lg font-bold text-gray-900 bg-white rounded-lg py-1.5 border border-green-200 focus:border-green-500 outline-none"
                  />
                  <button
                    onClick={() => handleSplitAdjust('cash', 1)}
                    className="w-8 h-8 rounded-lg bg-white border border-green-200 text-green-700 flex items-center justify-center hover:bg-green-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Card Portion */}
              <div className="bg-blue-50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span className="text-blue-700 text-sm font-semibold">Card</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSplitAdjust('card', -1)}
                    className="w-8 h-8 rounded-lg bg-white border border-blue-200 text-blue-700 flex items-center justify-center hover:bg-blue-100"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    value={cardAmount}
                    onChange={(e) => handleSplitInput('card', e.target.value)}
                    className="flex-1 text-center text-lg font-bold text-gray-900 bg-white rounded-lg py-1.5 border border-blue-200 focus:border-blue-500 outline-none"
                  />
                  <button
                    onClick={() => handleSplitAdjust('card', 1)}
                    className="w-8 h-8 rounded-lg bg-white border border-blue-200 text-blue-700 flex items-center justify-center hover:bg-blue-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Total Check */}
              <div className="flex items-center justify-between text-sm px-1">
                <span className="text-gray-500">Combined Total</span>
                <span className={`font-bold ${(cashAmount + cardAmount).toFixed(2) == total.toFixed(2) ? 'text-green-600' : 'text-red-500'}`}>
                  {currency} {(cashAmount + cardAmount).toFixed(2)} / {currency} {total.toFixed(2)}
                </span>
              </div>

              <button
                onClick={handleConfirm}
                disabled={Math.abs(cashAmount + cardAmount - total) > 0.01 || loading}
                className="w-full bg-purple-600 text-white font-bold py-3.5 rounded-xl hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    Confirm Split Payment
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Back button */}
        {mode && (
          <div className="p-4 border-t border-gray-200 shrink-0">
            <button
              onClick={() => setMode(null)}
              className="w-full py-2.5 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition"
            >
              ← Back to payment options
            </button>
          </div>
        )}
      </div>
    </div>
  );
}