import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import moment from 'moment';
import { CheckCircle, KeyRound, Loader2, Lock, QrCode, X } from 'lucide-react';
import ManagerOverrideDialog from '@/components/pos/ManagerOverrideDialog';
import { POLL_MS, isRateLimited, startPoll } from '@/lib/pollLoop';

// UDHAAR PIN — status and on-demand enrollment, from the STAFF side.
//
// This control never renders a keypad: the PIN is only ever typed on the
// customer's own screen. Pressing the button asks the server to put the pad
// there (the till's display, or the customer's phone from the QR), then waits
// for the customer to finish.
//
// A customer who ALREADY has a PIN can only be re-enrolled through a reset,
// which is a security change: a manager PIN and a written reason are required,
// checked server-side, and the reset is logged. The PIN itself is never shown,
// returned or stored in the clear.

export default function UdhaarPinStatus({ customer, payload = {}, onChanged }) {
  const [pinSet, setPinSet] = useState(customer?.udhaar_pin_set === true);
  const [lockedUntil, setLockedUntil] = useState(customer?.udhaar_pin_locked_until || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [askManager, setAskManager] = useState(false);
  const [session, setSession] = useState(null);
  const [done, setDone] = useState(false);

  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;

  useEffect(() => {
    setPinSet(customer?.udhaar_pin_set === true);
    setLockedUntil(customer?.udhaar_pin_locked_until || '');
  }, [customer?.id, customer?.udhaar_pin_set, customer?.udhaar_pin_locked_until]);

  const start = async (extra = {}) => {
    if (!customer?.id) return;
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('requestUdhaarEnrollment', {
        action: 'request',
        ...payload,
        customer_id: customer.id,
        ...extra,
      });
      const d = res.data || {};
      if (d.error) {
        setError(d.error);
        return;
      }
      setDone(false);
      setAskManager(false);
      setSession({
        id: d.session_id || '',
        token: d.session_token,
        url: `${window.location.origin}${d.url_path}`,
        qrRequired: d.qr_required === true,
      });
    } catch (e) {
      setError(
        e?.response?.data?.error || 'Could not open the PIN pad on the customer’s screen.'
      );
    } finally {
      setBusy(false);
    }
  };

  // Wait for the customer to finish on their own screen — ONE poller, every
  // 2.5s, by session id (never a filtered list, which is the call the platform
  // rate-limits). It stops as soon as the PIN is set or the link is gone.
  useEffect(() => {
    if (!session) return undefined;
    let alive = true;

    const stop = startPoll(async () => {
      const res = await base44.functions.invoke('requestUdhaarEnrollment', {
        action: 'status',
        session_token: session.token,
        session_id: session.id || '',
      });
      const d = res.data || {};
      if (d.error && isRateLimited(d.error)) throw new Error(d.error);
      if (!alive) return true;
      if (d.status === 'ended') {
        setSession(null);
        setError('That link expired — ask again for a fresh code.');
        return true;
      }
      if (d.pin_set) {
        setPinSet(true);
        setLockedUntil('');
        setDone(true);
        setSession(null);
        changedRef.current?.();
        return true;
      }
      return false;
    }, POLL_MS);

    return () => {
      alive = false;
      stop();
    };
  }, [session]);

  const locked = lockedUntil && moment(lockedUntil).isAfter(moment());

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-600" />
            Udhaar PIN: {pinSet ? 'Set' : 'Not set'}
          </p>
          {locked && (
            <p className="text-[11px] text-red-700 mt-0.5 flex items-center gap-1">
              <Lock className="w-3 h-3 shrink-0" /> Locked until{' '}
              {moment(lockedUntil).format('D MMM, h:mm A')}
            </p>
          )}
        </div>

        {!done && !session && (
          <button
            onClick={() => {
              setError('');
              if (pinSet) setAskManager(true);
              else start();
            }}
            disabled={busy}
            className="shrink-0 text-xs font-semibold text-amber-700 hover:text-amber-800 border border-amber-300 rounded-lg px-2.5 py-1.5 hover:bg-amber-50 disabled:opacity-40 transition flex items-center gap-1.5"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            {pinSet ? 'Reset Udhaar PIN' : 'Set Udhaar PIN'}
          </button>
        )}
      </div>

      {done && (
        <p className="text-xs text-green-700 flex items-center gap-1.5">
          <CheckCircle className="w-3.5 h-3.5" /> PIN set ✓
        </p>
      )}

      {/* Waiting on the customer's own screen. The pad is THERE, never here. */}
      {session && (
        <div className="flex items-start gap-2.5 rounded-lg bg-gray-50 border border-gray-200 p-2.5">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
              session.url
            )}&qzone=1`}
            alt="Udhaar PIN QR code"
            className="w-[68px] h-[68px] rounded-md border border-gray-200 bg-white shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-gray-700 leading-snug">
              {session.qrRequired
                ? 'Ask the customer to scan this and choose their PIN on their phone.'
                : 'The customer sets the PIN on the customer screen, or scans this on their phone.'}
            </p>
            <p className="mt-1 text-[10px] text-gray-500 flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Waiting for the customer…
            </p>
            <div className="mt-1 flex items-center gap-2">
              <a
                href={session.url}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] font-semibold text-blue-700 hover:underline flex items-center gap-1"
              >
                <QrCode className="w-3 h-3" /> Open link
              </a>
              <button
                onClick={() => setSession(null)}
                className="text-[10px] font-medium text-gray-500 hover:text-gray-800 flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">
          {error}
        </p>
      )}

      {/* Reset = a security change: manager PIN + a reason, checked server-side. */}
      <ManagerOverrideDialog
        open={askManager}
        mode="reset"
        requireReason
        title="Reset the customer’s Udhaar PIN"
        busy={busy}
        error={error}
        onSubmit={({ pin, reason }) => start({ manager_pin: pin, reason })}
        onClose={() => {
          if (!busy) setAskManager(false);
        }}
      />
    </div>
  );
}