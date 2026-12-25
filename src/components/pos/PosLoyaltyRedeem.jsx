import React, { useEffect, useRef, useState } from 'react';
import { ScanLine, Loader2, X, Gift, Check } from 'lucide-react';
import { base44 } from '@/api/base44Client';

/**
 * Loyalty redemption at the till / kiosk — by MEMBER CARD BARCODE only.
 *
 * The barcode is the credential: there is no customer login at a counter, and
 * a typed phone number deliberately cannot resolve a wallet (possession of the
 * card is the proof). Everything is decided server-side — this panel only shows
 * what posLoyalty returned and passes the reservation id back to the till.
 */
export default function PosLoyaltyRedeem({
  terminalToken = '',
  kioskVendorId = '',
  items = [],
  currency = 'CAD',
  applied = null,
  onApplied,
  onCleared,
}) {
  const [code, setCode] = useState('');
  const [resolving, setResolving] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [error, setError] = useState(null);
  const [member, setMember] = useState(null);
  const [rewards, setRewards] = useState([]);
  // Stage C: after a reward is held, the customer must approve it with their PIN
  // on their display before the sale can commit. While that's pending we poll.
  const [pendingPin, setPendingPin] = useState(null);
  const scanRef = useRef(null);

  // A barcode scanner types the code and presses Enter.
  useEffect(() => {
    if (!applied) scanRef.current?.focus();
  }, [applied]);

  const device = terminalToken
    ? { terminal_token: terminalToken }
    : { surface: 'kiosk', vendor_id: kioskVendorId };

  const invoke = async (payload) => {
    const res = await base44.functions.invoke('posLoyalty', { ...device, ...payload });
    const data = res?.data || {};
    if (data.error) throw new Error(data.error);
    return data;
  };

  const handleScan = async () => {
    const raw = code.trim();
    if (!raw) return;
    setResolving(true);
    setError(null);
    setMember(null);
    setRewards([]);
    try {
      const data = await invoke({
        action: 'resolve',
        member_code: raw,
        items,
      });
      setMember(data.member);
      setRewards(data.rewards || []);
    } catch (e) {
      setError(e?.response?.data?.error || e.message || 'That card could not be read.');
    } finally {
      setResolving(false);
    }
  };

  const handleApply = async (reward) => {
    setApplyingId(reward.id);
    setError(null);
    try {
      const data = await invoke({
        action: 'apply',
        member_code: member?.member_code || code.trim(),
        reward_id: reward.id,
        items,
        idempotency_key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      });
      const result = {
        member_code: data.member_code,
        reservation_id: data.reservation_id,
        reward_id: data.reward_id,
        reward_name: data.reward_name,
        points_held: data.points_held,
        discount_amount: data.discount_amount,
        grant: data.grant,
        available_points: data.available_points,
      };
      // Stage C: at the till the hold is PIN-gated — don't apply the discount
      // until the customer approves on their display. Kiosks/older flows that
      // don't gate just apply straight away.
      if (data.needs_pin) {
        setPendingPin({ reservation_id: data.reservation_id, reward_name: data.reward_name, result });
      } else {
        onApplied?.(result);
      }
    } catch (e) {
      setError(e?.response?.data?.error || e.message || 'The reward could not be applied.');
    } finally {
      setApplyingId(null);
    }
  };

  // Poll until the customer approves (or the hold is released/expired) on their
  // display. On approval, apply the discount to the sale.
  useEffect(() => {
    if (!pendingPin) return;
    let alive = true;
    const tick = async () => {
      try {
        const data = await invoke({ action: 'loyalty_status', reservation_id: pendingPin.reservation_id });
        if (!alive) return;
        if (data.status === 'approved') {
          onApplied?.(pendingPin.result);
          setPendingPin(null);
          return;
        }
        if (data.reservation_status && data.reservation_status !== 'reserved') {
          setPendingPin(null);
          setError('The redemption was not completed. Please try again.');
        }
      } catch {
        /* keep waiting; the next tick retries */
      }
    };
    tick();
    const id = setInterval(tick, 2500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [pendingPin]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelPending = async () => {
    const rid = pendingPin?.reservation_id;
    setPendingPin(null);
    if (rid) {
      try {
        await invoke({ action: 'release', reservation_id: rid });
      } catch {
        /* the hold expires on its own */
      }
    }
  };

  const handleRemove = async () => {
    setError(null);
    try {
      await invoke({ action: 'release', reservation_id: applied.reservation_id });
    } catch {
      /* the hold expires on its own — never block the cashier */
    }
    onCleared?.();
  };

  // ── Waiting for the customer to approve on their display ──
  if (pendingPin) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto" />
        <div>
          <p className="text-sm font-semibold text-slate-900">Waiting for customer approval</p>
          <p className="text-xs text-slate-600 mt-1">
            Ask the customer to approve <b>{pendingPin.reward_name || 'the reward'}</b> with their PIN on their screen.
          </p>
        </div>
        <button
          type="button"
          onClick={cancelPending}
          className="text-xs text-slate-500 hover:text-slate-700 underline"
        >
          Cancel redemption
        </button>
      </div>
    );
  }

  // ── An applied reward: show what it is worth and how to drop it ──
  if (applied) {
    const worth =
      applied.grant?.type === 'free_item'
        ? `Free ${applied.grant.name || 'item'}`
        : `${currency} ${Number(applied.discount_amount || 0).toFixed(2)} off`;
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <Gift className="w-4 h-4 text-green-600 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-green-900">{applied.reward_name || 'Reward applied'}</p>
              <p className="text-xs text-green-700">
                {worth} · {applied.points_held} points on hold
              </p>
              <p className="text-[10px] text-green-700/80 mt-0.5">
                Card {applied.member_code}
                {typeof applied.available_points === 'number'
                  ? ` · ${applied.available_points} points left`
                  : ''}
              </p>
            </div>
          </div>
          <button
            onClick={handleRemove}
            className="p-1 rounded-md text-green-700 hover:bg-green-100"
            title="Remove reward"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[10px] text-gray-500 leading-relaxed">
          Points are deducted only when the order is completed. Removing the reward, or voiding the
          sale, releases the hold and the customer keeps every point.
        </p>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-gray-700 mb-1.5 block">
          Scan the loyalty card
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={scanRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleScan();
              }}
              placeholder="Scan barcode or type member code"
              inputMode="numeric"
              autoComplete="off"
              className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg pl-9 pr-3 py-2.5 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none font-mono tracking-wide"
            />
          </div>
          <button
            onClick={handleScan}
            disabled={!code.trim() || resolving}
            className="px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {resolving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Look up'}
          </button>
        </div>
        <p className="text-[10px] text-gray-500 mt-1">
          The card must be present — a phone number alone cannot redeem at the till.
        </p>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {member && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-gray-900">{member.name || 'Loyalty member'}</p>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {member.tier || 'Member'}
            </span>
          </div>
          <p className="text-xs text-gray-600 mt-0.5">
            {member.available_points} points available
            {member.reserved_points > 0 ? ` · ${member.reserved_points} held at checkout` : ''}
          </p>
        </div>
      )}

      {member && rewards.length === 0 && (
        <p className="text-xs text-gray-500">This program has no rewards available right now.</p>
      )}

      {member && rewards.length > 0 && (
        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {rewards.map((r) => (
            <div
              key={r.id}
              className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                r.eligible ? 'border-gray-200 bg-white' : 'border-gray-100 bg-gray-50'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-900 truncate">
                  {r.reward_name || 'Reward'}
                </p>
                <p className={`text-[10px] ${r.eligible ? 'text-gray-500' : 'text-amber-600'}`}>
                  {r.points_required} pts · {r.eligible ? 'Ready to apply' : r.error}
                </p>
              </div>
              <button
                onClick={() => handleApply(r)}
                disabled={!r.eligible || !!applyingId}
                className="shrink-0 px-2.5 py-1.5 rounded-md bg-gray-900 text-white text-[11px] font-semibold hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1"
              >
                {applyingId === r.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Check className="w-3 h-3" />
                )}
                Apply
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}