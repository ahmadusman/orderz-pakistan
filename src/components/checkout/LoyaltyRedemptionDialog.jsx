import React, { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, Gift, Loader2, CheckCircle, Sparkles, Lock, ArrowLeft, ShieldCheck } from 'lucide-react';

/**
 * Popup shown during checkout that lets a logged-in customer redeem their
 * loyalty points for a discount on the current order. Fetches the customer's
 * points balance + available rewards via getCustomerLoyaltyView, then calls
 * redeemLoyaltyPoints to put the reward ON HOLD (no points are deducted here —
 * they are spent by createOrder when the order is actually placed).
 *
 * Redemption is PIN-protected: after a reward is held, the customer must approve
 * it with their PIN (the same PIN used for udhaar) before the hold can be
 * committed at Place Order. The hold is created pin_confirm_status:'awaiting';
 * redeemLoyaltyPoints (pin_verify / pin_set) flips it to 'approved' once the
 * correct PIN is entered.
 * If the customer has no PIN yet, they set one here first. Backing out of the
 * PIN step releases the hold so no points stay stuck.
 *
 * On confirm, calls onRedeem(discountInfo) so the parent checkout can apply the
 * discount and keep the returned reservation_id to commit or release.
 */

// One key per redemption attempt. A retry of the SAME reward reuses the key,
// so a timeout or double click deducts points exactly once (server-side
// idempotency), while choosing a different reward starts a new redemption.
function newIdempotencyKey() {
  try {
    return crypto.randomUUID();
  } catch {
    return `lk-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}
export default function LoyaltyRedemptionDialog({
  open,
  onOpenChange,
  vendorId,
  currency,
  subtotal,
  items,
  deliveryType,
  deliveryLocation,
  currentUser,
  onRedeem,
}) {
  const [redeeming, setRedeeming] = useState(null); // reward id being redeemed
  const [error, setError] = useState(null);
  const attempt = useRef({ rewardId: null, key: null });

  // PIN approval step. When set, the dialog shows the PIN UI for a held reward
  // instead of the reward list.
  const [pinStep, setPinStep] = useState(null); // { reserveData, reward }
  const [pinMode, setPinMode] = useState('enter'); // 'enter' existing PIN | 'set' a new one
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState(null);
  const [pinNote, setPinNote] = useState(null); // e.g. attempts remaining

  const { data: loyaltyView, isLoading } = useQuery({
    queryKey: ['customer-loyalty-view', vendorId, currentUser?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerLoyaltyView', {
        vendor_id: vendorId,
      });
      return res.data;
    },
    enabled: !!vendorId && !!currentUser && open,
    staleTime: 30 * 1000,
  });

  const customer = loyaltyView?.customer;
  // Spendable points: the balance minus anything already held for another
  // checkout. A reward can only be applied against what is actually free.
  const points = loyaltyView?.available_points ?? (customer?.total_points || 0);
  const balance = customer?.total_points ?? points;
  // Every reward type the server can grant: money off, a free item, free
  // delivery. Each is priced and applied server-side.
  const rewards = loyaltyView?.rewards || [];

  // What a reward gives, in the customer's words.
  const rewardValueLabel = (reward) => {
    if (reward.reward_type === 'free_item') return 'Free item';
    if (reward.reward_type === 'free_delivery') return 'Free delivery';
    if (reward.reward_type === 'discount_percentage') return `${reward.reward_value}% off`;
    return `${currency} ${Number(reward.reward_value).toFixed(2)} off`;
  };
  // Free delivery needs a delivery order to waive the fee on — the server
  // refuses it otherwise, so it is not offered on pickup.
  const isDeliveryOnly = (reward) =>
    reward.reward_type === 'free_delivery' && deliveryType !== 'delivery';

  const resetPin = () => {
    setPin('');
    setPin2('');
    setPinError(null);
    setPinNote(null);
    setPinBusy(false);
  };

  // Free the hold the customer backed out of, so the points return immediately.
  const releaseHold = async (reservationId) => {
    if (!reservationId) return;
    try {
      await base44.functions.invoke('redeemLoyaltyPoints', {
        vendor_id: vendorId,
        action: 'release',
        reservation_id: reservationId,
      });
    } catch {
      // Best-effort — the hold also lapses on its own TTL.
    }
  };

  const handleRedeem = async (reward) => {
    setError(null);
    setRedeeming(reward.id);
    // Reuse the key when retrying the same reward so the retry can't deduct twice.
    if (attempt.current.rewardId !== reward.id || !attempt.current.key) {
      attempt.current = { rewardId: reward.id, key: newIdempotencyKey() };
    }
    try {
      // The CART, not an amount: the server prices it from the stored menu and
      // works out the reward's value itself. `subtotal` above is only used to
      // grey out rewards the cart obviously misses.
      const res = await base44.functions.invoke('redeemLoyaltyPoints', {
        vendor_id: vendorId,
        reward_id: reward.id,
        items,
        // The fulfilment the cart is using, so a free_delivery reward is priced
        // against the fee this order really carries (server-side).
        delivery_type: deliveryType || 'pickup',
        delivery_location: deliveryLocation || null,
        idempotency_key: attempt.current.key,
      });
      if (res.data?.ok) {
        attempt.current = { rewardId: null, key: null };
        // The hold exists but is awaiting PIN approval — go to the PIN step
        // instead of applying the discount straight away.
        resetPin();
        setPinMode('enter');
        setPinStep({ reserveData: res.data, reward });
      } else {
        setError(res.data?.error || 'Could not redeem reward. Please try again.');
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || 'Could not redeem reward. Please try again.');
    } finally {
      setRedeeming(null);
    }
  };

  // Customer entered their existing PIN to approve the held reward.
  const submitPin = async () => {
    if (!pinStep) return;
    setPinBusy(true);
    setPinError(null);
    setPinNote(null);
    try {
      const res = await base44.functions.invoke('redeemLoyaltyPoints', {
        vendor_id: vendorId,
        action: 'pin_verify',
        reservation_id: pinStep.reserveData.reservation_id,
        pin,
      });
      const data = res.data || {};
      if (data.ok && data.status === 'approved') {
        const approved = pinStep.reserveData;
        setPinStep(null);
        resetPin();
        onRedeem(approved);
        onOpenChange(false);
        return;
      }
      if (data.status === 'needs_enrollment') {
        setPinMode('set');
        setPin('');
        setPin2('');
        setPinError(null);
        setPinNote('Create a PIN to secure your rewards. You will use it to approve redemptions.');
        return;
      }
      if (data.status === 'locked') {
        setPinError(data.error || 'Your PIN is locked after too many attempts. Please try again later.');
        return;
      }
      // wrong_pin or awaiting_pin
      setPin('');
      setPinError(data.error || 'Incorrect PIN.');
      if (typeof data.fails_left === 'number') {
        setPinNote(`${data.fails_left} attempt${data.fails_left === 1 ? '' : 's'} left before lock.`);
      }
    } catch (e) {
      setPinError(e?.response?.data?.error || e?.message || 'Could not verify PIN. Please try again.');
    } finally {
      setPinBusy(false);
    }
  };

  // First-time customer sets a PIN; doing so on their own logged-in account
  // also approves this held reward.
  const submitSetPin = async () => {
    if (!pinStep) return;
    if (pin !== pin2) {
      setPinError('The two PINs do not match.');
      return;
    }
    setPinBusy(true);
    setPinError(null);
    try {
      const res = await base44.functions.invoke('redeemLoyaltyPoints', {
        vendor_id: vendorId,
        action: 'pin_set',
        reservation_id: pinStep.reserveData.reservation_id,
        pin,
      });
      const data = res.data || {};
      if (data.ok && data.status === 'approved') {
        const approved = pinStep.reserveData;
        setPinStep(null);
        resetPin();
        onRedeem(approved);
        onOpenChange(false);
        return;
      }
      if (data.status === 'already_set') {
        setPinMode('enter');
        setPin('');
        setPin2('');
        setPinError(null);
        setPinNote('A PIN already exists for this account — enter it to approve.');
        return;
      }
      setPinError(data.error || 'Could not set your PIN. Please try again.');
    } catch (e) {
      setPinError(e?.response?.data?.error || e?.message || 'Could not set your PIN. Please try again.');
    } finally {
      setPinBusy(false);
    }
  };

  // Backing out of the PIN step frees the hold and returns to the reward list.
  const cancelPin = async () => {
    const reservationId = pinStep?.reserveData?.reservation_id;
    setPinStep(null);
    resetPin();
    await releaseHold(reservationId);
  };

  // Closing the whole dialog mid-approval must also free the hold.
  const handleOpenChange = (next) => {
    if (!next && pinStep) {
      releaseHold(pinStep.reserveData?.reservation_id);
      setPinStep(null);
      resetPin();
    }
    onOpenChange(next);
  };

  const pinValid = /^\d{4,6}$/.test(pin);
  const setValid = pinValid && pin === pin2;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* The checkout dialog is pinned at z-index 60 as a full-screen opaque
          surface, so this popup must sit ABOVE it or it renders hidden behind
          the checkout. z-[70] on the content (and the backdrop below) lifts it. */}
      <DialogContent
        className="max-w-md max-h-[85vh] overflow-y-auto z-[70]"
        style={{ zIndex: 70 }}
      >
        {pinStep ? (
          /* ── PIN APPROVAL STEP ───────────────────────────────────────────── */
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                {pinMode === 'set' ? 'Set your PIN' : 'Confirm with your PIN'}
              </DialogTitle>
              <DialogDescription>
                {pinMode === 'set'
                  ? 'Create a 4–6 digit PIN to secure your rewards.'
                  : `Enter your PIN to redeem "${pinStep.reward?.reward_name}".`}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
              <p className="text-xs text-emerald-800">
                Redemptions are PIN‑protected so only you can spend your points.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label className="text-xs font-medium text-gray-600">
                  {pinMode === 'set' ? 'New PIN' : 'Your PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="mt-1 w-full tracking-[0.5em] text-center text-lg rounded-lg border border-gray-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
              </div>

              {pinMode === 'set' && (
                <div>
                  <label className="text-xs font-medium text-gray-600">Confirm PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    value={pin2}
                    onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="mt-1 w-full tracking-[0.5em] text-center text-lg rounded-lg border border-gray-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              {pinNote && <p className="text-xs text-gray-500">{pinNote}</p>}
              {pinError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">
                  {pinError}
                </p>
              )}

              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700"
                disabled={pinBusy || (pinMode === 'set' ? !setValid : !pinValid)}
                onClick={pinMode === 'set' ? submitSetPin : submitPin}
              >
                {pinBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : pinMode === 'set' ? (
                  'Set PIN & redeem'
                ) : (
                  'Confirm redemption'
                )}
              </Button>

              <button
                type="button"
                onClick={cancelPin}
                disabled={pinBusy}
                className="w-full flex items-center justify-center gap-1 text-xs text-gray-500 hover:text-gray-700 py-1"
              >
                <ArrowLeft className="w-3 h-3" />
                Back — don't redeem
              </button>
            </div>
          </>
        ) : (
          /* ── REWARD LIST ─────────────────────────────────────────────────── */
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-600" />
                Redeem Your Points
              </DialogTitle>
              <DialogDescription>
                Use your loyalty points for a discount, a free item or free delivery on this order
              </DialogDescription>
            </DialogHeader>

            {/* Points balance */}
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-purple-100">Your Points Balance</p>
                <p className="text-3xl font-bold flex items-center gap-2">
                  <Star className="w-6 h-6 fill-yellow-300 text-yellow-300" />
                  {balance.toLocaleString()}
                </p>
                {points < balance && (
                  <p className="text-xs text-purple-100 mt-0.5">
                    {points.toLocaleString()} available — {balance - points} pts held by another checkout
                  </p>
                )}
              </div>
              {customer?.current_tier && (
                <Badge className="bg-white/20 text-white border-0 text-sm px-3 py-1">
                  {customer.current_tier}
                </Badge>
              )}
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : !loyaltyView?.program ? (
              <div className="text-center py-8 text-gray-500">
                <Gift className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No loyalty program available for this store.</p>
              </div>
            ) : rewards.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Gift className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No rewards available to redeem yet.</p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {rewards.map((reward) => {
                    const canRedeem = points >= (reward.points_required || 0);
                    const meetsMinOrder = !reward.minimum_order_amount || subtotal >= reward.minimum_order_amount;
                    const deliveryOnly = isDeliveryOnly(reward);
                    const disabled = !canRedeem || !meetsMinOrder || deliveryOnly || redeeming === reward.id;
                    const available = canRedeem && meetsMinOrder && !deliveryOnly;
                    return (
                      <div
                        key={reward.id}
                        className={`border rounded-lg p-3 transition-colors ${
                          available
                            ? 'border-purple-200 bg-purple-50/50'
                            : 'border-gray-200 bg-gray-50 opacity-60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm">{reward.reward_name}</p>
                            {reward.reward_description && (
                              <p className="text-xs text-gray-500 mt-0.5">{reward.reward_description}</p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                              <Badge variant="secondary" className="text-xs">
                                <Star className="w-3 h-3 mr-1" />
                                {reward.points_required} pts
                              </Badge>
                              <span className="text-xs text-gray-500">
                                {rewardValueLabel(reward)}
                              </span>
                              {deliveryOnly && (
                                <span className="text-xs text-gray-500">delivery orders only</span>
                              )}
                              {reward.minimum_order_amount > 0 && (
                                <span className="text-xs text-gray-500">
                                  min {currency} {reward.minimum_order_amount}
                                </span>
                              )}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            disabled={disabled}
                            onClick={() => handleRedeem(reward)}
                            className={
                              available
                                ? 'bg-purple-600 hover:bg-purple-700'
                                : ''
                            }
                            variant={available ? 'default' : 'outline'}
                          >
                            {redeeming === reward.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : available ? (
                              <>
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Redeem
                              </>
                            ) : deliveryOnly ? (
                              'Delivery only'
                            ) : !canRedeem ? (
                              'Not enough'
                            ) : (
                              'Min not met'
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {error && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">
                    {error}
                  </p>
                )}

                <p className="text-xs text-gray-500 text-center">
                  Points are held while you check out and only deducted when you place the order.
                  You'll approve the redemption with your PIN. Removing the reward returns the points.
                </p>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}