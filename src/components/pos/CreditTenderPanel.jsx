import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { formatMoney } from '@/lib/businessDay';
import { Search, UserPlus, Loader2, AlertTriangle, CheckCircle, X } from 'lucide-react';

// UDHAAR TENDER AT THE TILL.
//
// The till has no vendor session, so Customer records are read through the
// terminal-token action (credit_lookup / credit_create) — never straight from
// the browser. This panel only collects the choice; the SERVER decides whether
// the credit may be granted: it re-reads the balance from the ledger, applies
// the ceiling, and verifies the manager PIN. A limit warning shown here is a
// courtesy, not the control.
export default function CreditTenderPanel({ terminalToken, currency, total, onChange }) {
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

  // Publish the tender to the payment dialog (which owns the Pay button).
  useEffect(() => {
    onChange?.({
      customer,
      cash: cashPart,
      credit: creditPart,
      pin,
      overLimit,
      ready: !!customer && creditPart > 0 && (!overLimit || pin.trim().length >= 4),
    });
  }, [customer, cashPart, creditPart, pin, overLimit]);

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
    </div>
  );
}