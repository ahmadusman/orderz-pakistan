import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Star, Trophy, Gift, TrendingUp, Zap,
  ShoppingBag, Copy, Share2
} from 'lucide-react';
import { toast } from 'sonner';
import LoyaltyCard from '@/components/loyalty/LoyaltyCard';
import BirthdayBonusCard from '@/components/loyalty/BirthdayBonusCard';
import ReferralCodeEntry, { ReferralLinkedCard } from '@/components/loyalty/ReferralCodeEntry';
export default function CustomerLoyalty() {
  const [searchParams, setSearchParams] = useSearchParams();
  const vendorId = searchParams.get('vendor');

  const navigate = useNavigate();

  // The card and the balance are LOGIN-GATED. A signed-in customer is bound to
  // their loyalty record server-side (customer_user_id, plus a merge with any
  // guest wallet carrying their account phone), so no phone entry is needed —
  // and a typed phone number is never accepted as identity.
  const { data: currentUser, isLoading: authLoading } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  // All loyalty reads are routed through the getCustomerLoyaltyView backend
  // function (service role) so the underlying entities stay vendor+admin
  // restricted. It returns the vendor's public program/rewards to everyone and
  // the customer's own record ONLY to the signed-in owner.
  // A phone typed on the join form arrives as ?phone=. The server only ever
  // uses it to CREATE this customer's own wallet — never to look one up.
  const phoneParam = (searchParams.get('phone') || '').trim();

  const { data: loyaltyView } = useQuery({
    queryKey: ['customer-loyalty-view', vendorId, currentUser?.id || 'anonymous', phoneParam],
    // Unwrap the invoke envelope — `invoke` returns { data, ... } and this page
    // used to read the envelope itself, so `program` was always undefined and
    // every visitor saw "Loyalty Program Not Available".
    queryFn: async () => {
      const res = await base44.functions.invoke('getCustomerLoyaltyView', {
        vendor_id: vendorId,
        ...(phoneParam ? { customer_phone: phoneParam } : {}),
      });
      return res.data;
    },
    enabled: !!vendorId,
    staleTime: 30 * 1000,
    // Keep the program on screen while the join re-runs the view, so a customer
    // never flashes "Loyalty Program Not Available" between the two requests.
    placeholderData: keepPreviousData,
  });
  const vendor = loyaltyView?.vendor;
  const loyaltyProgram = loyaltyView?.program;
  const customerData = loyaltyView?.customer;
  const rewards = loyaltyView?.rewards || [];
  const transactions = loyaltyView?.transactions || [];
  // No number on the account means there is nothing to key a card to yet — the
  // customer is asked for one instead of being left with an empty page.
  const accountPhone = String(currentUser?.customer_phone || currentUser?.customer_whatsapp || '').trim();

  // Join: the view creates the wallet for a signed-in customer with no number on
  // file, then ?phone= re-runs it so the card renders.
  const joinProgram = async (phone) => {
    await base44.functions.invoke('getCustomerLoyaltyView', { vendor_id: vendorId, customer_phone: phone });
    setSearchParams({ vendor: vendorId, phone }, { replace: true });
  };

  const [phoneInput, setPhoneInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const submitPhone = async (e) => {
    e.preventDefault();
    if (joining || !phoneInput.trim()) return;
    setJoinError('');
    setJoining(true);
    try {
      await joinProgram(phoneInput.trim());
    } catch (err) {
      setJoinError(err?.message || 'Could not join right now. Please try again.');
    } finally {
      setJoining(false);
    }
  };

  if (!vendorId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-pink-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Loyalty Dashboard</CardTitle>
            <CardDescription>Please access this page through your restaurant's loyalty program link.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  // Wait for the auth check before deciding which screen to show, so a
  // signed-in customer never flashes the sign-in prompt on load.
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-pink-50 p-4">
        <div className="w-8 h-8 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin" />
      </div>
    );
  }

  // Login gate: the card and balance require a customer session (email/Google
  // via the platform's auth). There is no phone-lookup path — a typed number
  // is not proof of identity.
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-pink-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="w-5 h-5 text-purple-600" />
              {loyaltyProgram?.program_name || 'Loyalty Rewards'}
            </CardTitle>
            <CardDescription>
              Sign in to see your points balance, your digital loyalty card and the rewards you can redeem.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              className="w-full bg-purple-600 hover:bg-purple-700"
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
            >
              Sign in to view my card
            </Button>
            {loyaltyProgram?.welcome_bonus_points > 0 && (
              <Badge className="bg-green-500 text-white w-full justify-center py-2">
                <Gift className="w-4 h-4 mr-2" />
                New members get {loyaltyProgram.welcome_bonus_points} bonus points
              </Badge>
            )}
            <p className="text-xs text-gray-500 text-center">
              Sign in with email or Google. Add the phone you order with in My Account to bring any guest points across.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!loyaltyProgram) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-pink-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Loyalty Program Not Available</CardTitle>
            <CardDescription>This restaurant hasn't set up a loyalty program yet.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  // Joining: a signed-in customer with an active program, no card yet and no
  // phone on their account is asked for one — that number is what the server
  // creates THEIR wallet with. Only shown once the view has loaded (the program
  // is what makes it truthy), and it disappears the moment a wallet exists.
  if (currentUser && loyaltyProgram && !customerData && !accountPhone) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-pink-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="w-5 h-5 text-purple-600" /> Join the rewards program
            </CardTitle>
            <CardDescription>
              Add your phone to join the rewards program and get your member card.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitPhone} className="space-y-3">
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="Phone number (e.g. +1 555 123 4567)"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                autoFocus
              />
              <Button
                type="submit"
                className="w-full bg-purple-600 hover:bg-purple-700"
                disabled={!phoneInput.trim() || joining}
              >
                {joining ? 'Joining…' : 'Join & show my card'}
              </Button>
            </form>
            {(joinError || loyaltyView?.wallet_claimed_by_other) && (
              <p className="text-xs text-amber-600 mt-3">
                {joinError ||
                  'That number is already linked to a different loyalty account. Please use another number.'}
              </p>
            )}
            {loyaltyProgram.welcome_bonus_points > 0 && (
              <Badge className="bg-green-500 text-white w-full justify-center py-2 mt-3">
                <Gift className="w-4 h-4 mr-2" />
                New members get {loyaltyProgram.welcome_bonus_points} bonus points
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const currency = vendor?.vendor_currency || 'PKR';
  const points = customerData?.total_points || 0;
  const currentTier = customerData?.current_tier || 'Bronze';
  
  // Calculate next tier
  let nextTier = null;
  let pointsToNextTier = 0;
  if (loyaltyProgram?.tier_system_enabled && loyaltyProgram?.tiers) {
    const currentTierIndex = loyaltyProgram.tiers.findIndex(t => t.name === currentTier);
    if (currentTierIndex < loyaltyProgram.tiers.length - 1) {
      nextTier = loyaltyProgram.tiers[currentTierIndex + 1];
      pointsToNextTier = nextTier.min_points - (customerData?.lifetime_points || 0);
    }
  }

  // Earned achievements, shown as small badges ON the card (not a section).
  const earnedAchievements = [
    { id: 'first_order', name: 'First Order', Icon: Star, unlocked: (customerData?.total_orders || 0) >= 1 },
    { id: 'regular', name: 'Regular', Icon: TrendingUp, unlocked: (customerData?.total_orders || 0) >= 5 },
    { id: 'vip', name: 'VIP', Icon: Trophy, unlocked: (customerData?.total_orders || 0) >= 20 },
    { id: 'big_spender', name: 'Big Spender', Icon: Zap, unlocked: (customerData?.total_spent || 0) >= 10000 },
  ].filter((a) => a.unlocked);

  const sortedRewards = [...rewards].sort((a, b) => (a.points_required || 0) - (b.points_required || 0));

  const copyReferralCode = () => {
    if (customerData?.referral_code) {
      navigator.clipboard.writeText(customerData.referral_code);
      toast.success('Referral code copied!');
    }
  };

  const shareReferralCode = () => {
    if (customerData?.referral_code) {
      const message = `Join ${vendor?.vendor_store_name || 'our restaurant'}'s loyalty program using my code: ${customerData.referral_code} and get ${loyaltyProgram.referral_bonus_points} bonus points!`;
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(whatsappUrl, '_blank');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Slim top bar — the card is the focus, so the header is minimal. */}
      <div className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {vendor?.vendor_logo_url && (
              <img src={vendor.vendor_logo_url} alt={vendor.vendor_store_name} className="w-8 h-8 rounded-full object-contain bg-white border border-slate-100 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-bold text-sm text-slate-900 truncate leading-tight">{loyaltyProgram.program_name}</p>
              <p className="text-[11px] text-slate-500 truncate">{vendor?.vendor_store_name}</p>
            </div>
          </div>
          <div className="flex gap-1.5 shrink-0">
            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs"
              onClick={() => navigate(createPageUrl('CustomerOrderHistory') + `?vendor=${vendorId}`)}>
              <ShoppingBag className="w-3.5 h-3.5 mr-1" /> Orders
            </Button>
            <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs"
              onClick={() => navigate(createPageUrl('CustomerMenu') + `?vendor=${vendorId}`)}>
              Menu
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 py-5 space-y-5">
        {/* THE CARD — hero. Small tier chip + earned badges render on it.
            Show the signed-in account's own name (the wallet keeps whatever name
            first ordered on the number, often stale). */}
        {currentUser && customerData && (
          <>
            <LoyaltyCard
              vendor={vendor}
              tier={loyaltyProgram.tier_system_enabled ? currentTier : null}
              achievements={earnedAchievements}
              customer={{ ...customerData, customer_name: currentUser.customer_display_name || currentUser.full_name || customerData.customer_name }}
            />

            {/* A single thin progress line to the next tier — no big section. */}
            {nextTier && pointsToNextTier > 0 && (
              <div className="bg-white rounded-xl border border-slate-100 p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700">Progress to {nextTier.name}</span>
                  <span className="text-slate-500">{pointsToNextTier} pts to go</span>
                </div>
                <Progress value={((customerData?.lifetime_points || 0) / nextTier.min_points) * 100} className="h-2" />
              </div>
            )}
          </>
        )}

        {/* No wallet yet — a short prompt, not a full-screen welcome. */}
        {!customerData && (
          <div className="bg-white rounded-2xl border border-slate-100 p-6 text-center">
            <Star className="w-12 h-12 mx-auto mb-3 text-purple-500" />
            <h2 className="text-lg font-bold text-slate-900 mb-1">Join the rewards program</h2>
            <p className="text-sm text-slate-500 mb-3">
              Earn {loyaltyProgram.points_per_currency} point per {currency} spent.
              {loyaltyProgram.welcome_bonus_points > 0 ? ` New members get ${loyaltyProgram.welcome_bonus_points} bonus points.` : ''}
            </p>
            <p className="text-xs text-slate-500">
              {loyaltyView?.wallet_claimed_by_other
                ? 'The phone on your account is linked to another loyalty account. Update it in '
                : 'Add the phone you order with in '}
              <button type="button" className="underline font-semibold text-purple-600" onClick={() => navigate(createPageUrl('CustomerProfile'))}>
                My Account
              </button>{' '}
              {loyaltyView?.wallet_claimed_by_other ? 'to use your own card.' : 'to join.'}
            </p>
          </div>
        )}

        {/* Rewards — one clean list: redeemable first, then locked with progress. */}
        {customerData && (
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900 px-1 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-purple-600" /> Rewards
            </h2>
            {sortedRewards.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-100 p-6 text-center text-sm text-slate-500">
                No rewards yet — keep earning points.
              </div>
            ) : (
              sortedRewards.map((reward) => {
                const canRedeem = (reward.points_required || 0) <= points;
                return (
                  <div key={reward.id} className="bg-white rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-slate-900 truncate">{reward.reward_name}</p>
                      {reward.reward_description && (
                        <p className="text-xs text-slate-500 truncate">{reward.reward_description}</p>
                      )}
                      {!canRedeem && (
                        <p className="text-[11px] text-slate-400 mt-0.5">{reward.points_required - points} more pts</p>
                      )}
                    </div>
                    {canRedeem ? (
                      <Button
                        size="sm"
                        className="bg-purple-600 hover:bg-purple-700 shrink-0"
                        onClick={() => {
                          toast.success('Reward will be applied at checkout!');
                          navigate(createPageUrl('CustomerMenu') + `?vendor=${vendorId}&reward=${reward.id}`);
                        }}
                      >
                        Redeem
                      </Button>
                    ) : (
                      <Badge variant="outline" className="shrink-0">{reward.points_required} pts</Badge>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Refer a friend — compact. */}
        {loyaltyProgram.referral_bonus_points > 0 && customerData?.referral_code && (
          <div className="bg-white rounded-xl border border-slate-100 p-3">
            <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-1">
              <Share2 className="w-4 h-4 text-blue-600" /> Refer friends & earn
            </p>
            <p className="text-xs text-slate-500 mb-2">Share your code — you both get {loyaltyProgram.referral_bonus_points} points.</p>
            <div className="flex gap-2">
              <Input value={customerData.referral_code} readOnly className="font-mono text-center" />
              <Button onClick={copyReferralCode} variant="outline" size="icon" className="shrink-0"><Copy className="w-4 h-4" /></Button>
              <Button onClick={shareReferralCode} className="bg-green-600 hover:bg-green-700 shrink-0"><Share2 className="w-4 h-4" /></Button>
            </div>
          </div>
        )}

        {/* A friend's code, paid on the first order. */}
        {!customerData?.referred_by && !customerData?.pending_referral_code && (
          <ReferralCodeEntry vendorId={vendorId} bonusPoints={loyaltyProgram.referral_bonus_points} />
        )}
        {customerData?.pending_referral_code && !customerData?.referred_by && (
          <ReferralLinkedCard bonusPoints={loyaltyProgram.referral_bonus_points} />
        )}

        {/* Birthday bonus. */}
        {customerData && loyaltyProgram.birthday_bonus_points > 0 && (
          <BirthdayBonusCard vendorId={vendorId} birthday={customerData.birthday} bonusPoints={loyaltyProgram.birthday_bonus_points} />
        )}

        {/* Recent activity — compact, last 5. */}
        {transactions.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900 px-1">Recent activity</h2>
            <div className="bg-white rounded-xl border border-slate-100 divide-y divide-slate-100">
              {transactions.slice(0, 5).map((txn) => (
                <div key={txn.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-900 truncate">{txn.description}</p>
                    <p className="text-[11px] text-slate-400">{new Date(txn.created_date).toLocaleDateString()}</p>
                  </div>
                  <p className={`text-sm font-bold shrink-0 ${txn.points_change > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {txn.points_change > 0 ? '+' : ''}{txn.points_change}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}