import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, KeyRound, X } from 'lucide-react';

// A MANAGER'S APPROVAL AT THE TILL.
//
// Two uses, one control: the manager proves themselves with their own staff PIN
// (verified server-side — this dialog is only where it is typed):
//   • override  — approve an udhaar charge the customer could not approve,
//                 which REQUIRES a written reason
//   • reset     — clear a customer's locked/forgotten PIN so they can set a new
//                 one on the display (the PIN is never shown to anyone)

export default function ManagerOverrideDialog({
  open,
  mode = 'override',
  title,
  busy,
  error,
  onSubmit,
  onClose,
  requireReason = false,
}) {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setPin('');
      setReason('');
    }
  }, [open, mode]);

  if (!open) return null;

  const isReset = mode === 'reset';
  // A reset normally needs only the manager's PIN; an on-demand PIN reset from
  // the customer record also records WHY, so `requireReason` turns the field on.
  const needsReason = !isReset || requireReason;
  const canSubmit = pin.trim().length >= 4 && (!needsReason || reason.trim().length > 0) && !busy;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm border border-gray-200 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {isReset ? (
              <KeyRound className="w-5 h-5 text-amber-600" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-amber-600" />
            )}
            <p className="font-bold text-gray-900 text-sm">
              {title || (isReset ? 'Reset the customer’s PIN' : 'Manager override')}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" disabled={busy}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-2 text-xs text-gray-500 leading-relaxed">
          {isReset
            ? 'The PIN is cleared, not shown. The customer sets a new one on the display — their screen, never yours.'
            : 'This approves the udhaar without the customer’s PIN. Your PIN and the reason are recorded on the udhaar entry.'}
        </p>

        <div className="mt-3 space-y-2">
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            autoFocus
            placeholder="Manager PIN"
            className="w-full text-center tracking-[0.3em] font-bold text-gray-900 bg-gray-50 rounded-lg py-2.5 border border-gray-200 focus:border-amber-500 outline-none"
          />
          {needsReason && (
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 200))}
              rows={2}
              placeholder="Reason (required) — e.g. customer forgot their PIN"
              className="w-full text-gray-900 text-sm bg-gray-50 rounded-lg px-3 py-2 border border-gray-200 focus:border-amber-500 outline-none resize-none"
            />
          )}
        </div>

        {error && (
          <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
            {error}
          </p>
        )}

        <button
          onClick={() => onSubmit({ pin: pin.trim(), reason: reason.trim() })}
          disabled={!canSubmit}
          className="mt-3 w-full bg-amber-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-amber-500 disabled:opacity-40 transition flex items-center justify-center gap-2"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isReset ? (
            'Reset PIN'
          ) : (
            'Approve udhaar'
          )}
        </button>
      </div>
    </div>
  );
}