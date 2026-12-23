import React, { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { formatMoney } from '@/lib/businessDay';
import { Search, UserPlus, Loader2, AlertTriangle, CheckCircle, X } from 'lucide-react';
import UdhaarApprovalCard from './UdhaarApprovalCard';
import ManagerOverrideDialog from './ManagerOverrideDialog';
import UdhaarPinStatus from '@/components/credit/UdhaarPinStatus';
import { POLL_MS, isRateLimited, startPoll } from '@/lib/pollLoop';

// UDHAAR TENDER AT THE TILL.
//
// The till has no vendor session, so Customer records are read through the
// terminal-token action (credit_lookup / credit_create) — never straight from
// the browser. This panel only collects the choice; the SERVER decides whether
// the credit may be granted: it re-reads the balance from the ledger, applies
// the ceiling, and verifies the manager PIN. A limit warning shown here is a
// courtesy, not the control.
export default function CreditTenderPanel({ terminalToken, currency, total, transactionId, onChange }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [cash, setCash] = useState(0);
  const [pin, setPin] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const cashPart = Math.max(0, Math.min(round2(cash), round2(total)));
  const creditPart = round2(total - cashPart);

  const balance = Number(customer?.balance_cents || 0) / 100;
  const limit = Number(customer?.credit_limit || 0) / 100;
  const after = balance + creditPart;
  const overLimit = limit > 0 && after > limit;

  // ── CUSTOMER APPROVAL (required on EVERY udhaar charge) ──
  // The customer approves on their own display with their PIN. This panel only
  // ASKS for that approval and waits — it never renders a PIN pad and never
  // learns the PIN. `auth.id` is the server's approval handle the sale is
  // committed against.
  const [auth, setAuth] = useState({ phase: 'idle' });
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const requestSeq = useRef(0);

  const requestApproval = useCallback(
    async (customerId, amount) => {
      const seq = ++requestSeq.current;
      setAuth({ phase: 'requesting' });
      try {
        const res = await base44.functions.invoke('manageUdhaarAuth', {
          action: 'request',
          terminal_token: terminalToken,
          customer_id: customerId,
          amount,
          transaction_id: transactionId || '',
        });
        if (seq !== requestSeq.current) return;
        const d = res.data || {};
        if (d.error) {
          setAuth({ phase: 'error', message: d.error });
          return;
        }
        const phase =
          d.status === 'needs_enrollment'
            ? 'enrollment'
            : d.status === 'locked'
              ? 'locked'
              : d.status === 'approved'
                ? 'approved'
                : d.status === 'override'
                  ? 'override'
                  : 'awaiting';
        setAuth({
          phase,
          id: d.authorization_id || '',
          displayAttached: d.display_attached !== false,
          attemptsLeft: d.attempts_left,
          until: d.until,
          expiresAt: d.expires_at || '',
          message: d.error || '',
        });
      } catch (e) {
        if (seq !== requestSeq.current) return;
        setAuth({
          phase: 'error',
          message: e?.response?.data?.error || 'Could not ask the customer to approve.',
        });
      }
    },
    [terminalToken, transactionId]
  );

  // One request per customer/amount: the server reuses the open one, so a
  // re-render or a re-poll can never stack approvals or move the display.
  useEffect(() => {
    if (!customer || !(creditPart > 0)) {
      requestSeq.current++;
      setAuth({ phase: 'idle' });
      return;
    }
    const id = setTimeout(() => requestApproval(customer.id, creditPart), 400);
    return () => clearTimeout(id);
  }, [customer?.id, creditPart, requestApproval]);

  // Wait for the customer's decision — ONE poller, by id, every 2.5s.
  //
  // The approval is a human typing a PIN, so anything faster buys nothing; and
  // `status` reads the authorization BY ID on the server (never a filtered
  // list), because entity_list is the call the platform rate-limits. The loop
  // stops the instant the approval is final or its own window passes, so no
  // requests are left ticking behind an approved or abandoned charge.
  useEffect(() => {
    if (!auth.id || !['awaiting', 'enrollment'].includes(auth.phase)) return undefined;
    const authId = auth.id;
    const expiresAt = auth.expiresAt ? new Date(auth.expiresAt).getTime() : 0;

    const stop = startPoll(async () => {
      if (expiresAt && Date.now() > expiresAt) {
        setAuth((prev) => (prev.id === authId ? { ...prev, phase: 'expired' } : prev));
        return true;
      }
      const res = await base44.functions.invoke('manageUdhaarAuth', {
        action: 'status',
        terminal_token: terminalToken,
        authorization_id: authId,
      });
      const d = res.data || {};
      if (d.error) {
        // A rate-limit answer backs off (see pollLoop) instead of hammering.
        if (isRateLimited(d.error)) throw new Error(d.error);
        return false;
      }
      const phase =
        d.status === 'approved'
          ? 'approved'
          : d.status === 'override'
            ? 'override'
            : d.status === 'failed'
              ? 'failed'
              : d.status === 'expired'
                ? 'expired'
                : d.status === 'locked'
                  ? 'locked'
                  : d.status === 'consumed'
                    ? 'consumed'
                    : d.needs_enrollment
                      ? 'enrollment'
                      : 'awaiting';
      setAuth((prev) =>
        prev.id === authId
          ? {
              ...prev,
              phase,
              attemptsLeft: d.attempts_left,
              until: d.locked_until || prev.until,
              expiresAt: d.expires_at || prev.expiresAt,
            }
          : prev
      );
      return ['approved', 'override', 'failed', 'expired', 'locked', 'consumed'].includes(phase);
    }, POLL_MS);

    return stop;
  }, [auth.id, auth.phase, auth.expiresAt, terminalToken]);

  const submitOverride = async ({ pin: managerPin, reason }) => {
    setDialogBusy(true);
    setDialogError('');
    try {
      const res = await base44.functions.invoke('manageUdhaarAuth', {
        action: 'manager_override',
        terminal_token: terminalToken,
        authorization_id: auth.id,
        manager_pin: managerPin,
        reason,
      });
      if (res.data?.error) {
        setDialogError(res.data.error);
        return;
      }
      setAuth((prev) => ({ ...prev, phase: 'override', message: '' }));
      setOverrideOpen(false);
    } catch (e) {
      setDialogError(e?.response?.data?.error || 'That manager PIN was not accepted.');
    } finally {
      setDialogBusy(false);
    }
  };

  const submitReset = async ({ pin: managerPin }) => {
    setDialogBusy(true);
    setDialogError('');
    try {
      const res = await base44.functions.invoke('manageUdhaarAuth', {
        action: 'reset_pin',
        terminal_token: terminalToken,
        customer_id: customer?.id,
        manager_pin: managerPin,
      });
      if (res.data?.error) {
        setDialogError(res.data.error);
        return;
      }
      setResetOpen(false);
      setCustomer((prev) => (prev ? { ...prev, udhaar_pin_set: false, udhaar_pin_locked: false } : prev));
      await requestApproval(customer.id, creditPart);
    } catch (e) {
      setDialogError(e?.response?.data?.error || 'That manager PIN was not accepted.');
    } finally {
      setDialogBusy(false);
    }
  };

  // Publish the tender to the payment dialog (which owns the Pay button). A
  // credit tender is only "ready" once the server holds an approval for it.
  useEffect(() => {
    const approved = auth.phase === 'approved' || auth.phase === 'override';
    onChange?.({
      customer,
      cash: cashPart,
      credit: creditPart,
      pin,
      overLimit,
      authorization_id: approved ? auth.id : '',
      ready: !!customer && creditPart > 0 && approved && (!overLimit || pin.trim().length >= 4),
    });
  }, [customer, cashPart, creditPart, pin, overLimit, auth.phase, auth.id]);

  const lookup = async (text) => {
    setSearching(true);
    setError('');
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'credit_lookup',
        terminal_token: terminalToken,
        query: text,
      });
      if (res.data?.error) setError(res.data.error);
      setResults(res.data?.customers || []);
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not load customers.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const id = setTimeout(() => lookup(''), 0);
    return () => clearTimeout(id);
  }, []);

  // Re-read the selected customer after the PIN changes, so the status line
  // shows what the server now holds.
  const refreshCustomer = async () => {
    if (!customer?.customer_phone) return;
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'credit_lookup',
        terminal_token: terminalToken,
        query: customer.customer_phone,
      });
      const found = (res.data?.customers || []).find((c) => c.id === customer.id);
      if (found) setCustomer(found);
    } catch {
      // The status the customer record already shows stays as it is.
    }
  };

  const createCustomer = async () => {
    if (!newName.trim() || !newPhone.trim()) {
      setError('Enter the customer’s name and phone number.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'credit_create',
        terminal_token: terminalToken,
        customer_name: newName.trim(),
        customer_phone: newPhone.trim(),
      });
      if (res.data?.error) { setError(res.data.error); return; }
      setCustomer(res.data.customer);
      setAdding(false);
      setNewName('');
      setNewPhone('');
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not add the customer.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      {!customer ? (
        <>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); lookup(e.target.value); }}
              placeholder="Search customer by name or phone"
              className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg pl-9 pr-3 py-2.5 border border-gray-200 focus:border-amber-500 outline-none"
            />
            {searching && <Loader2 className="w-4 h-4 text-gray-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5">
            {results.map((c) => (
              <button
                key={c.id}
                onClick={() => { setCustomer(c); setError(''); }}
                className="w-full text-left px-3 py-2.5 rounded-lg border border-gray-200 hover:border-amber-500 hover:bg-amber-50 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{c.customer_name || 'Unnamed'}</p>
                    <p className="text-xs text-gray-500">{c.customer_phone}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-bold ${c.balance_cents > 0 ? 'text-amber-700' : 'text-gray-400'}`}>
                      {formatMoney(currency, c.balance_cents / 100)}
                    </p>
                    <p className="text-[10px] text-gray-400">{c.is_credit_customer ? 'Credit customer' : 'No credit yet'}</p>
                  </div>
                </div>
              </button>
            ))}
            {!searching && results.length === 0 && (
              <p className="text-xs text-gray-500 px-1 py-2">No customer found. Add them below.</p>
            )}
          </div>

          {!adding ? (
            <button
              onClick={() => { setAdding(true); setNewName(query); }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-dashed border-gray-300 text-sm font-semibold text-gray-700 hover:border-amber-500 hover:text-amber-700 transition"
            >
              <UserPlus className="w-4 h-4" /> New credit customer
            </button>
          ) : (
            <div className="rounded-lg border border-gray-200 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-700">New credit customer</p>
                <button onClick={() => setAdding(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name"
                className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2 border border-gray-200 focus:border-amber-500 outline-none"
              />
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone number"
                inputMode="tel"
                className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2 border border-gray-200 focus:border-amber-500 outline-none"
              />
              <button
                onClick={createCustomer}
                disabled={creating}
                className="w-full bg-amber-600 text-white text-sm font-bold py-2.5 rounded-lg hover:bg-amber-500 disabled:opacity-40 transition flex items-center justify-center gap-2"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add customer'}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900 truncate">{customer.customer_name}</p>
                <p className="text-xs text-gray-500">{customer.customer_phone}</p>
              </div>
              <button onClick={() => { setCustomer(null); setPin(''); }} className="text-xs font-semibold text-amber-700 hover:underline shrink-0">
                Change
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-gray-600">Owes now</span>
              <span className="font-bold text-amber-800">{formatMoney(currency, balance)}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-600">{limit > 0 ? 'Credit limit' : 'No credit limit set'}</span>
              <span className="font-semibold text-gray-800">{limit > 0 ? formatMoney(currency, limit) : '—'}</span>
            </div>
          </div>

          {/* PIN status + on-demand enrollment. The customer types the PIN on
              their own screen; this till only asks for it. */}
          <UdhaarPinStatus
            customer={customer}
            payload={{ terminal_token: terminalToken }}
            onChanged={refreshCustomer}
          />

          <div>
            <p className="text-gray-500 text-xs mb-1.5">Cash received now</p>
            <input
              type="number"
              value={cash}
              onChange={(e) => setCash(Number(e.target.value) || 0)}
              className="w-full text-center text-2xl font-bold text-gray-900 bg-gray-50 rounded-xl py-3 border border-gray-200 focus:border-amber-500 outline-none"
            />
            <div className="grid grid-cols-3 gap-2 mt-2">
              {[0, round2(total / 2), round2(total)].map((amount, i) => (
                <button
                  key={i}
                  onClick={() => setCash(amount)}
                  className="py-2 rounded-lg bg-gray-100 text-xs font-semibold text-gray-700 hover:bg-gray-200 transition"
                >
                  {i === 0 ? 'All on credit' : formatMoney(currency, amount)}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">Going on udhaar</span>
            <span className="text-xl font-bold text-amber-700">{formatMoney(currency, creditPart)}</span>
          </div>

          {/* The customer approves this on their own display — never here. */}
          <UdhaarApprovalCard
            auth={auth}
            amount={creditPart}
            currency={currency}
            customerName={customer.customer_name}
            onRetry={() => requestApproval(customer.id, creditPart)}
            onOverride={() => { setDialogError(''); setOverrideOpen(true); }}
            onResetPin={() => { setDialogError(''); setResetOpen(true); }}
          />

          {overLimit && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2">
              <div className="flex items-start gap-2 text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed">
                  This sale takes the balance to <strong>{formatMoney(currency, after)}</strong>, over the{' '}
                  {formatMoney(currency, limit)} limit by {formatMoney(currency, after - limit)}. A manager
                  PIN is required to approve it.
                </p>
              </div>
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                inputMode="numeric"
                placeholder="Manager PIN"
                className="w-full text-center tracking-[0.3em] font-bold text-gray-900 bg-white rounded-lg py-2.5 border border-red-200 focus:border-red-400 outline-none"
              />
            </div>
          )}

          {!overLimit && customer && creditPart > 0 && (
            <div className="flex items-center gap-2 text-xs text-green-700">
              <CheckCircle className="w-4 h-4" />
              Within the credit limit
            </div>
          )}
        </>
      )}

      {error && (
        <div className="flex items-center gap-2 p-2.5 bg-red-50 rounded-lg text-red-700 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Manager PIN + reason. Verified server-side; the PIN is never stored. */}
      <ManagerOverrideDialog
        open={overrideOpen}
        mode="override"
        busy={dialogBusy}
        error={dialogError}
        onSubmit={submitOverride}
        onClose={() => { if (!dialogBusy) setOverrideOpen(false); }}
      />
      <ManagerOverrideDialog
        open={resetOpen}
        mode="reset"
        busy={dialogBusy}
        error={dialogError}
        onSubmit={submitReset}
        onClose={() => { if (!dialogBusy) setResetOpen(false); }}
      />
    </div>
  );
}