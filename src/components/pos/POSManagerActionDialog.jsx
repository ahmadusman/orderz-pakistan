import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { X, ShieldCheck, AlertTriangle } from 'lucide-react';
import { CANCEL_REASONS, REASON_LABELS, ISSUE_TYPES } from '@/lib/orderIssues';

// MANAGER ACTIONS AT THE TILL.
//
// Refund, cancel, raise/resolve an issue and dispatch all move money or commit
// a courier, so each one is approved with a manager PIN. The PIN typed here is
// only a prompt: the terminal-token server action verifies it against the
// store's staff, rate-limits the attempt and refuses the action otherwise. This
// component never decides whether a PIN is right — it cannot.
//
// The forms are deliberately small: the server owns the money maths (refund
// caps, tip handling, Square vs cash destination), so the till only says what
// kind of action and why.
export default function POSManagerActionDialog({
  order, action, onClose, terminalToken, currency, riders = [], uberAvailable = false, onDone,
}) {
  const [op, setOp] = useState(action || 'refund');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [kind, setKind] = useState('full');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('customer_requested');
  const [issueType, setIssueType] = useState('missing_item');
  const [note, setNote] = useState('');
  const [issueId, setIssueId] = useState(order?.issues?.[0]?.id || '');
  const [riderId, setRiderId] = useState(riders[0]?.id || '');

  if (!order) return null;

  const OPS = [
    { id: 'refund', label: 'Refund' },
    { id: 'cancel', label: 'Cancel order' },
    { id: 'issue', label: 'Report issue' },
    ...((order.issues || []).length > 0 ? [{ id: 'resolve_issue', label: 'Resolve issue' }] : []),
    { id: 'dispatch', label: 'Dispatch rider' },
    { id: 'dispatch_uber', label: 'Uber Direct' },
  ];

  const submit = async () => {
    setError('');
    const payload = { action: 'order_console_action', terminal_token: terminalToken, order_id: order.id, op, manager_pin: pin };
    if (op === 'refund') {
      payload.kind = kind;
      if (kind === 'partial') {
        const value = Number(amount);
        if (!value || value <= 0) { setError('Enter the amount to refund.'); return; }
        payload.customAmount = value;
      }
      payload.reason = reason;
    } else if (op === 'cancel') {
      payload.reason = reason;
      payload.note = note;
    } else if (op === 'issue') {
      if (!note.trim()) { setError('Describe the issue.'); return; }
      payload.type = issueType;
      payload.note = note;
    } else if (op === 'resolve_issue') {
      payload.issue_id = issueId;
      payload.resolution_note = note;
    } else if (op === 'dispatch') {
      if (!riderId) { setError('Choose a rider.'); return; }
      payload.rider_id = riderId;
    }

    setBusy(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', payload);
      if (res.data?.error) throw new Error(res.data.error);
      toast.success(
        op === 'refund' ? 'Refund recorded'
          : op === 'cancel' ? 'Order cancelled'
            : op === 'issue' ? 'Issue recorded'
              : op === 'resolve_issue' ? 'Issue resolved'
                : 'Rider dispatched'
      );
      setPin('');
      onDone?.();
      onClose?.();
    } catch (e) {
      // The server's own wording — a wrong PIN, a rate limit, a refund cap.
      setError(e?.response?.data?.error || e?.message || 'Could not complete the action');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-xl bg-[#1e2735] border border-white/10 shadow-2xl max-h-full overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <div>
              <p className="text-white font-bold text-sm">Manager approval</p>
              <p className="text-[11px] text-gray-400">Order {order.order_number}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg text-gray-400 hover:text-white flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {OPS.map((o) => {
              const disabled = o.id === 'dispatch_uber';
              return (
                <button
                  key={o.id}
                  disabled={disabled}
                  onClick={() => { setOp(o.id); setError(''); }}
                  title={disabled ? 'Uber dispatch is started from the dashboard' : undefined}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                    op === o.id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : disabled
                        ? 'bg-white/5 border-white/5 text-gray-600 cursor-not-allowed'
                        : 'bg-white/5 border-white/10 text-gray-300 hover:text-white'
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>

          {op === 'dispatch_uber' && (
            <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
              {uberAvailable
                ? 'Uber dispatch re-quotes the trip and may refund the fare difference, so it is started from Delivery Management on the dashboard.'
                : 'Uber Direct is not connected for this store. Add credentials in Delivery Management on the dashboard.'}
            </p>
          )}

          {op === 'refund' && (
            <div className="space-y-2">
              <div className="flex gap-1.5">
                {['full', 'partial'].map((k) => (
                  <button
                    key={k}
                    onClick={() => setKind(k)}
                    className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border ${
                      kind === k ? 'bg-white/15 border-white/20 text-white' : 'bg-white/5 border-white/10 text-gray-400'
                    }`}
                  >
                    {k === 'full' ? 'Full refund' : 'Partial'}
                  </button>
                ))}
              </div>
              {kind === 'partial' && (
                <input
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Amount (${currency})`}
                  className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
                />
              )}
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r} className="bg-[#1e2735]">{REASON_LABELS[r] || r}</option>
                ))}
              </select>
            </div>
          )}

          {op === 'cancel' && (
            <div className="space-y-2">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r} className="bg-[#1e2735]">{REASON_LABELS[r] || r}</option>
                ))}
              </select>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note (optional)"
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              />
            </div>
          )}

          {op === 'issue' && (
            <div className="space-y-2">
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-[#1e2735]">{REASON_LABELS[t] || t.replace(/_/g, ' ')}</option>
                ))}
              </select>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="What happened?"
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm resize-none"
              />
            </div>
          )}

          {op === 'resolve_issue' && (
            <div className="space-y-2">
              <select
                value={issueId}
                onChange={(e) => setIssueId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              >
                {(order.issues || []).map((i) => (
                  <option key={i.id} value={i.id} className="bg-[#1e2735]">
                    {(REASON_LABELS[i.type] || i.type)} — {i.note}
                  </option>
                ))}
              </select>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Resolution note (optional)"
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              />
            </div>
          )}

          {op === 'dispatch' && (
            riders.length === 0 ? (
              <p className="text-[11px] text-gray-400">No free rider on the roster. Add or free a rider in Delivery Management.</p>
            ) : (
              <select
                value={riderId}
                onChange={(e) => setRiderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-sm"
              >
                {riders.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#1e2735]">{r.name}</option>
                ))}
              </select>
            )
          )}

          <div>
            <label className="text-[11px] text-gray-400">Manager PIN</label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full mt-1 px-3 py-2 rounded-lg bg-black/30 border border-white/10 text-white text-lg tracking-[0.4em] text-center"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-[11px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={submit}
            disabled={busy || pin.length < 4 || op === 'dispatch_uber'}
            className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-bold hover:bg-blue-500 disabled:opacity-40 flex items-center justify-center gap-2"
          >
            {busy ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Approve with PIN
          </button>
        </div>
      </div>
    </div>
  );
}