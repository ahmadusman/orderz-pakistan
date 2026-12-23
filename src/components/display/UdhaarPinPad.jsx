import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Lock, ShieldCheck, CheckCircle, XCircle, Loader2, Delete } from 'lucide-react';

// THE CUSTOMER'S APPROVAL PAD — the ONLY place a udhaar PIN is ever typed.
//
// It renders on the customer's own screen (the display session they scanned),
// and it posts the PIN straight to the server, which hashes it. Nothing here is
// ever shown on, or reachable from, the cashier's till: the till only learns
// that an approval exists, never the PIN.
//
// The first time a customer pays on udhaar they have no PIN, so the pad asks
// them to set one (twice). Setting it while the charge is on screen is the
// approval itself.

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

function money(currency, value) {
  return `${currency || ''} ${(Number(value) || 0).toFixed(2)}`;
}

function Dots({ length }) {
  return (
    <div className="flex items-center justify-center gap-2.5 h-10">
      {Array.from({ length: Math.max(4, length) }).map((_, i) => (
        <span
          key={i}
          className={`w-3 h-3 rounded-full transition ${
            i < length ? 'bg-slate-900' : 'bg-slate-200'
          }`}
        />
      ))}
    </div>
  );
}

export default function UdhaarPinPad({ token, udhaar, currency, storeName }) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [stage, setStage] = useState('enter'); // enter | confirm
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [localStatus, setLocalStatus] = useState('');

  if (!udhaar) return null;
  // A standalone enrollment sets a PIN with NO charge on screen (the customer
  // record asked for it). A charge approval may also ask for enrollment first.
  const enrollmentOnly = udhaar.mode === 'enrollment';
  const status =
    localStatus || udhaar.status || (enrollmentOnly ? 'awaiting_enrollment' : 'awaiting_pin');
  if (
    ![
      'awaiting_pin',
      'awaiting_enrollment',
      'enrolled',
      'approved',
      'override',
      'failed',
      'expired',
      'locked',
    ].includes(status)
  ) {
    return null;
  }

  // `approving` = the customer already has a PIN and is approving a charge.
  // Anything else is a setup pad (choose the PIN twice).
  const approving = !enrollmentOnly && udhaar.needs_enrollment !== true;
  const amount = money(currency, udhaar.amount);

  const reset = () => {
    setPin('');
    setConfirmPin('');
    setStage('enter');
  };

  const press = (key) => {
    if (busy) return;
    setError('');
    const setter = stage === 'confirm' ? setConfirmPin : setPin;
    const value = stage === 'confirm' ? confirmPin : pin;
    if (key === 'back') setter(value.slice(0, -1));
    else if (key === 'clear') setter('');
    else if (value.length < 6) setter(value + key);
  };

  const submitVerify = async () => {
    if (pin.length < 4) {
      setError('Enter your 4-digit PIN.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('manageUdhaarAuth', {
        action: 'verify',
        session_token: token,
        authorization_id: udhaar.id,
        pin,
      });
      const d = res.data || {};
      if (d.ok) {
        setLocalStatus('approved');
        setPin('');
        return;
      }
      setPin('');
      setError(d.error || 'That PIN was not accepted.');
      if (['failed', 'expired', 'locked', 'ended', 'throttled'].includes(d.status)) {
        setLocalStatus(d.status === 'ended' || d.status === 'throttled' ? 'failed' : d.status);
      }
    } catch (e) {
      setPin('');
      setError(e?.response?.data?.error || 'That PIN was not accepted.');
    } finally {
      setBusy(false);
    }
  };

  const submitEnrollment = async () => {
    if (pin.length < 4) {
      setError('Choose a PIN of 4 to 6 digits.');
      return;
    }
    if (stage === 'enter') {
      setStage('confirm');
      setConfirmPin('');
      setError('');
      return;
    }
    if (pin !== confirmPin) {
      setError('The two PINs do not match. Try again.');
      reset();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('manageUdhaarAuth', {
        action: 'set_pin',
        session_token: token,
        pin,
      });
      const d = res.data || {};
      if (d.error || !d.ok) {
        setError(d.error || 'Your PIN could not be saved.');
        reset();
        return;
      }
      setLocalStatus(enrollmentOnly ? 'enrolled' : 'approved');
      reset();
    } catch (e) {
      setError(e?.response?.data?.error || 'Your PIN could not be saved.');
      reset();
    } finally {
      setBusy(false);
    }
  };

  // ── PIN saved (standalone enrollment) ──
  if (status === 'enrolled') {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 text-center">
        <CheckCircle className="w-12 h-12 text-green-500 mx-auto" />
        <p className="mt-2 text-base font-bold text-slate-900">PIN set ✓</p>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          You will use this PIN to approve udhaar at {storeName || 'this store'}.
          Nobody else can see it.
        </p>
      </div>
    );
  }

  // ── Already decided ──
  if (status === 'approved' || status === 'override') {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-5 text-center">
        <CheckCircle className="w-10 h-10 text-green-500 mx-auto" />
        <p className="mt-2 text-sm font-bold text-slate-900">Approved</p>
        <p className="mt-1 text-xs text-slate-500">
          The cashier can finish your sale. {amount} will be added to your tab.
        </p>
      </div>
    );
  }

  if (status === 'failed' || status === 'expired' || status === 'locked') {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-5 text-center">
        <XCircle className="w-10 h-10 text-slate-400 mx-auto" />
        <p className="mt-2 text-sm font-bold text-slate-900">
          {status === 'expired'
            ? 'This approval timed out'
            : status === 'locked'
              ? 'Your PIN is locked'
              : 'Approval closed'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {status === 'locked'
            ? 'Too many wrong PINs. Ask a manager to reset your PIN, then try again.'
            : 'Ask the cashier to start the udhaar approval again.'}
        </p>
      </div>
    );
  }

  // ── The pad ──
  const showing = stage === 'confirm' ? confirmPin : pin;
  const canSubmit = pin.length >= 4 && !busy;

  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className="bg-amber-50 border-b border-amber-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-600" />
          <p className="text-xs font-bold text-amber-900 uppercase tracking-wide">
            {approving ? 'Approve udhaar' : 'Set your Udhaar PIN'}
          </p>
        </div>
        <p className="mt-1.5 text-sm text-slate-900 font-semibold">
          {approving
            ? `${amount} at ${storeName || 'this store'}`
            : enrollmentOnly
              ? `Choose a PIN for your udhaar tab at ${storeName || 'this store'}`
              : `Choose a PIN to pay ${amount} on udhaar`}
        </p>
        <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
          {approving
            ? 'Enter your Udhaar PIN. The cashier never sees it.'
            : 'Your PIN stays on this screen — only you know it. You will use it for every udhaar payment.'}
        </p>
      </div>

      <div className="p-4">
        {stage === 'confirm' && (
          <p className="text-center text-[11px] font-semibold text-slate-500 mb-1">
            Enter the same PIN again
          </p>
        )}
        <Dots length={showing.length} />

        <div className="grid grid-cols-3 gap-2 mt-3">
          {KEYS.map((key) => (
            <button
              key={key}
              onClick={() => press(key)}
              disabled={busy}
              className={`h-14 rounded-xl text-lg font-bold transition flex items-center justify-center ${
                key === 'clear' || key === 'back'
                  ? 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  : 'bg-slate-50 text-slate-900 hover:bg-slate-100'
              } disabled:opacity-40`}
            >
              {key === 'back' ? (
                <Delete className="w-5 h-5" />
              ) : key === 'clear' ? (
                'C'
              ) : (
                key
              )}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <button
          onClick={approving ? submitVerify : submitEnrollment}
          disabled={!canSubmit}
          className="mt-3 w-full bg-slate-900 text-white text-sm font-bold py-3.5 rounded-xl hover:bg-slate-800 disabled:opacity-40 transition flex items-center justify-center gap-2"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <Lock className="w-4 h-4" />
              {approving
                ? 'Approve'
                : stage === 'enter'
                  ? 'Continue'
                  : enrollmentOnly
                    ? 'Set PIN'
                    : 'Set PIN & approve'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}