import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { ScanLine, Loader2, X, UserPlus, Star } from 'lucide-react';
import { pendingPointsFor, belowEarnMinimum } from '@/lib/posLoyaltyPending';

/**
 * Attach a loyalty customer to the order being rung at the till — by scanning
 * their member card, or by typing their phone number. Both resolve against the
 * restaurant's EXISTING loyalty program and customer records (posLoyalty
 * customer_lookup), so the cashier sees the real name and balance.
 *
 * An unknown number offers a one-step enrollment (phone + optional name, no
 * OTP/SMS) that creates the same CustomerLoyalty record the online card uses.
 *
 * Once attached, the till shows the points this order WILL earn — calculated
 * from the program's own rate and the member's tier multiplier. Nothing is
 * credited here: the order path awards the points when the sale is paid.
 */
export default function PosLoyaltyCustomer({
  terminalToken,
  customer,
  subtotal = 0,
  currency = 'CAD',
  onAttach,
  onClear,
  disabled = false,
}) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // The number to enroll once the lookup found no card for it.
  const [enrollPhone, setEnrollPhone] = useState(null);
  const [enrollName, setEnrollName] = useState('');

  const invoke = async (payload) => {
    const res = await base44.functions.invoke('posLoyalty', {
      terminal_token: terminalToken,
      ...payload,
    });
    const data = res?.data || {};
    if (data.error) throw new Error(data.error);
    return data;
  };

  const resetForm = () => {
    setQuery('');
    setEnrollPhone(null);
    setEnrollName('');
    setError(null);
  };

  const handleLookup = async () => {
    const raw = query.trim();
    if (!raw || busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      const data = await invoke({ action: 'customer_lookup', query: raw });
      if (data.member) {
        onAttach?.(data.member);
        resetForm();
      } else {
        setEnrollPhone(data.phone || raw);
      }
    } catch (e) {
      setError(e?.response?.data?.error || e.message || 'That customer could not be looked up.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    if (!enrollPhone || busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await invoke({
        action: 'register_customer',
        phone: enrollPhone,
        name: enrollName,
      });
      if (data.member) {
        onAttach?.(data.member);
        resetForm();
      }
    } catch (e) {
      setError(e?.response?.data?.error || e.message || 'The customer could not be enrolled.');
    } finally {
      setBusy(false);
    }
  };

  // ── Attached: who they are, what they have, what this order earns ──
  if (customer) {
    const pending = pendingPointsFor(customer, subtotal);
    const minimum = Number(customer.minimum_order_amount) || 0;
    const belowMinimum = belowEarnMinimum(customer, subtotal);

    let earnLine;
    if (Number(subtotal) <= 0) {
      earnLine = 'Ring items to see the points this order will earn.';
    } else if (pending > 0) {
      earnLine = `Will earn: ${pending} points when paid`;
    } else if (belowMinimum) {
      earnLine = `Earns points from ${currency} ${minimum.toFixed(2)} — this order is below it.`;
    } else {
      earnLine = 'This order earns no points.';
    }

    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-900 truncate">
                {customer.name || 'Loyalty member'}
              </p>
              <p className="text-[11px] text-emerald-700">{customer.phone}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {customer.tier && (
                <span className="text-[9px] font-bold uppercase tracking-wide bg-white/80 text-emerald-800 rounded px-1.5 py-0.5">
                  {customer.tier}
                </span>
              )}
              <button
                onClick={onClear}
                title="Remove this customer"
                className="p-1 rounded text-emerald-700 hover:bg-emerald-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-lg font-bold text-emerald-900">
              {customer.available_points}
            </span>
            <span className="text-[11px] text-emerald-700">points available</span>
          </div>
          {customer.member_code && (
            <p className="text-[10px] text-emerald-700/80 mt-0.5">
              Card {customer.member_code}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-500" />
            {earnLine}
          </p>
          <p className="text-[10px] text-gray-500 mt-1">
            Pending only — points are added to the customer’s balance when this order is paid.
          </p>
        </div>

        <button
          onClick={onClear}
          className="w-full py-2 rounded-lg border border-gray-200 text-gray-600 text-xs font-medium hover:bg-gray-50"
        >
          Use a different customer
        </button>
      </div>
    );
  }

  // ── Not enrolled: create the loyalty record right here ──
  if (enrollPhone) {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-bold text-amber-900">Not enrolled yet</p>
          <p className="text-[11px] text-amber-800 mt-0.5">
            No loyalty card for {enrollPhone}. Register them now — no code or SMS needed.
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-gray-700 mb-1.5">Phone</p>
          <input
            value={enrollPhone}
            onChange={(e) => setEnrollPhone(e.target.value)}
            inputMode="tel"
            placeholder="e.g. 416 555 0134"
            className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none"
          />
        </div>
        <div>
          <p className="text-xs font-semibold text-gray-700 mb-1.5">
            Name <span className="font-normal text-gray-400">— optional</span>
          </p>
          <input
            value={enrollName}
            onChange={(e) => setEnrollName(e.target.value)}
            placeholder="Customer name"
            className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none"
          />
        </div>

        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="flex gap-2">
          <button
            onClick={() => {
              setEnrollPhone(null);
              setError(null);
            }}
            className="flex-1 py-2.5 rounded-lg border border-gray-200 text-gray-600 text-xs font-semibold hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleRegister}
            disabled={busy || !enrollPhone.trim()}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserPlus className="w-3.5 h-3.5" />
            )}
            Register for loyalty
          </button>
        </div>
      </div>
    );
  }

  // ── The control itself ──
  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-semibold text-gray-700 mb-1.5">
          Loyalty card or phone
        </p>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleLookup();
              }}
              placeholder="Scan card or enter phone"
              inputMode="numeric"
              autoComplete="off"
              disabled={disabled}
              className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg pl-9 pr-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none disabled:opacity-50"
            />
          </div>
          <button
            onClick={handleLookup}
            disabled={!query.trim() || busy || disabled}
            className="px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Look up'}
          </button>
        </div>
      </div>

      {disabled && (
        <p className="text-[10px] text-amber-600">
          Loyalty needs a connection — this till is offline.
        </p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}

      <p className="text-[10px] text-gray-500 leading-relaxed">
        Attach the customer to show their points and the points this order will earn. Points are
        credited when the order is paid.
      </p>
    </div>
  );
}