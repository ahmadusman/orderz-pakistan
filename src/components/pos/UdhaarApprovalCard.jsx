import React from 'react';
import { Loader2, CheckCircle, AlertTriangle, ShieldCheck, RefreshCw, KeyRound } from 'lucide-react';

// THE CASHIER'S VIEW OF A CUSTOMER APPROVAL.
//
// The till NEVER renders a PIN pad and never sees the customer's PIN: it asks
// the server for an authorization, then shows this card while the customer
// types their PIN on their own screen. "Approved" here means the SERVER holds
// an approved authorization for this exact amount — the charge is committed
// against it when the sale is saved.

const MESSAGES = {
  failed: 'Too many wrong PINs — this request was closed.',
  expired: 'The approval window closed.',
  locked: 'This customer’s PIN is locked after too many wrong tries.',
};

export default function UdhaarApprovalCard({
  auth,
  amount,
  currency,
  onRetry,
  onOverride,
  onResetPin,
  customerName,
}) {
  const { phase, displayAttached, attemptsLeft, until, message } = auth || {};

  if (!phase || phase === 'idle') return null;

  const wrap = 'rounded-xl border p-3 text-xs leading-relaxed';

  if (phase === 'requesting') {
    return (
      <div className={`${wrap} border-gray-200 bg-gray-50 flex items-center gap-2 text-gray-600`}>
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        Asking the customer to approve…
      </div>
    );
  }

  if (phase === 'awaiting' || phase === 'enrollment') {
    const noDisplay = phase === 'awaiting' && displayAttached === false;
    return (
      <div className={`${wrap} border-amber-300 bg-amber-50`}>
        <div className="flex items-start gap-2 text-amber-900">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">
              {phase === 'enrollment'
                ? 'Waiting for the customer to set their Udhaar PIN'
                : `Waiting for customer approval on the display…`}
            </p>
            <p className="mt-0.5">
              {phase === 'enrollment'
                ? `${customerName || 'The customer'} has no Udhaar PIN yet. Ask them to set one on the display — that also approves this charge.`
                : `Ask ${customerName || 'the customer'} to approve ${currency} ${Number(amount || 0).toFixed(2)} on the display. Never enter their PIN here.`}
            </p>
            {noDisplay && (
              <p className="mt-1.5 text-red-700 font-semibold">
                No customer display is open for this sale — show the QR on this screen so they can
                approve, or use a manager override.
              </p>
            )}
          </div>
        </div>
        <div className="mt-2 flex gap-2">
          <button
            onClick={onOverride}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 font-semibold text-amber-800 hover:bg-amber-100 transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Manager override
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'approved') {
    return (
      <div className={`${wrap} border-green-300 bg-green-50 flex items-center gap-2 text-green-800`}>
        <CheckCircle className="w-4 h-4 shrink-0" />
        Approved by the customer on the display — you can charge it.
      </div>
    );
  }

  if (phase === 'override') {
    return (
      <div className={`${wrap} border-blue-300 bg-blue-50 flex items-center gap-2 text-blue-800`}>
        <ShieldCheck className="w-4 h-4 shrink-0" />
        Approved by a manager — the reason is recorded on the udhaar entry.
      </div>
    );
  }

  if (phase === 'locked') {
    return (
      <div className={`${wrap} border-red-300 bg-red-50 space-y-2`}>
        <div className="flex items-start gap-2 text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            {message || MESSAGES.locked}
            {until ? ` Locked until ${new Date(until).toLocaleTimeString()}.` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onResetPin}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-red-300 font-semibold text-red-700 hover:bg-red-100 transition"
          >
            <KeyRound className="w-3.5 h-3.5" /> Reset customer PIN
          </button>
          <button
            onClick={onOverride}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-red-300 font-semibold text-red-700 hover:bg-red-100 transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Manager override
          </button>
        </div>
      </div>
    );
  }

  // failed | expired | error
  return (
    <div className={`${wrap} border-red-300 bg-red-50 space-y-2`}>
      <div className="flex items-start gap-2 text-red-700">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          {message || MESSAGES[phase] || 'The customer could not approve this charge.'}
          {typeof attemptsLeft === 'number' && phase !== 'expired'
            ? ` ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`
            : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={onRetry}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-red-300 font-semibold text-red-700 hover:bg-red-100 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
        <button
          onClick={onOverride}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-red-300 font-semibold text-red-700 hover:bg-red-100 transition"
        >
          <ShieldCheck className="w-3.5 h-3.5" /> Manager override
        </button>
      </div>
    </div>
  );
}