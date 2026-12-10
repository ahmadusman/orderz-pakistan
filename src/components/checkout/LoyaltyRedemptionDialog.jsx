import React, { useState, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, Gift, Loader2, CheckCircle, Sparkles } from 'lucide-react';

/**
 * Popup shown during checkout that lets a logged-in customer redeem their
 * loyalty points for a discount on the current order. Fetches the customer's
 * points balance + available rewards via getCustomerLoyaltyView, then calls
 * redeemLoyaltyPoints to put the reward ON HOLD (no points are deducted here —
 * they are spent by createOrder when the order is actually placed).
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
        onRedeem(res.data);
        onOpenChange(false);
      } else {
        setError(res.data?.error || 'Could not redeem reward. Please try again.');
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || 'Could not redeem reward. Please try again.');
    } finally {
      setRedeeming(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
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
              Removing the reward before you order returns them, so nothing is lost.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}