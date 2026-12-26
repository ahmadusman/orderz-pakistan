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
  Star, Trophy, Gift, TrendingUp, Award,
  ShoppingBag, Calendar, Target, ArrowRight,
  Copy, Share2, CheckCircle
} from 'lucide-react';
import { toast } from 'sonner';
import GamifiedLoyalty from '../components/loyalty/GamifiedLoyalty';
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

  const availableRewards = rewards.filter(r => r.points_required <= points);
  const upcomingRewards = rewards.filter(r => r.points_required > points).slice(0, 3);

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
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white p-6">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              {vendor?.vendor_logo_url && (
                <img src={vendor.vendor_logo_url} alt={vendor.vendor_store_name} className="w-12 h-12 rounded-full bg-white p-1" />
              )}
              <div>
                <h1 className="text-2xl font-bold">{loyaltyProgram.program_name}</h1>
                <p className="text-purple-100 text-sm">{vendor?.vendor_store_name}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(createPageUrl('CustomerOrderHistory') + `?vendor=${vendorId}`)}
              >
                <ShoppingBag className="w-4 h-4 mr-1" />
                My Orders
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(createPageUrl('CustomerMenu') + `?vendor=${vendorId}`)}
              >
                View Menu
              </Button>
            </div>
          </div>

          {customerData && (
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm text-purple-100">Your Points</p>
                  <p className="text-5xl font-bold">{points.toLocaleString()}</p>
                </div>
                {loyaltyProgram.tier_system_enabled && (
                  <Badge className={`text-lg px-4 py-2 ${
                    currentTier === 'Gold' ? 'bg-yellow-500' :
                    currentTier === 'Silver' ? 'bg-gray-300 text-gray-800' :
                    'bg-orange-500'
                  }`}>
                    <Award className="w-5 h-5 mr-2" />
                    {currentTier}
                  </Badge>
                )}
              </div>

              {nextTier && pointsToNextTier > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>Progress to {nextTier.name}</span>
                    <span>{pointsToNextTier} points to go</span>
                  </div>
                  <Progress 
                    value={((customerData?.lifetime_points || 0) / nextTier.min_points) * 100} 
                    className="h-2 bg-white/20"
                  />
                </div>
              )}
            </div>
          )}

          {!customerData && (
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 text-center">
              <Star className="w-16 h-16 mx-auto mb-4 opacity-80" />
              <h2 className="text-2xl font-bold mb-2">Welcome to Our Loyalty Program!</h2>
              <p className="text-purple-100 mb-4">
                Start earning points with your first order. Earn {loyaltyProgram.points_per_currency} point per {currency} spent!
              </p>
              {loyaltyProgram.welcome_bonus_points > 0 && (
                <Badge className="bg-green-500 text-white text-lg px-4 py-2">
                  <Gift className="w-5 h-5 mr-2" />
                  Get {loyaltyProgram.welcome_bonus_points} Welcome Bonus Points!
                </Badge>
              )}
              <p className="text-purple-100 text-sm mt-4">
                {loyaltyView?.wallet_claimed_by_other
                  ? 'The phone saved on your account is already linked to a different loyalty account. Update it in '
                  : 'Add the phone number you order with in '}
                <button
                  type="button"
                  className="underline font-semibold"
                  onClick={() => navigate(createPageUrl('CustomerAccount'))}
                >
                  My Account
                </button>{' '}
                {loyaltyView?.wallet_claimed_by_other
                  ? 'to use a card of your own.'
                  : 'to join the program.'}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Digital loyalty card — logged-in customers only. Anonymous visitors
            never reach the card (and never get a barcode). */}
        {currentUser && customerData && (
          /* Show the signed-in ACCOUNT's name on the customer's own card. The
             loyalty record is matched by phone and keeps the name from whoever
             first ordered on that number (often a different/older name), so
             without this the customer sees a stale name instead of their own. */
          <LoyaltyCard
            vendor={vendor}
            customer={{ ...customerData, customer_name: currentUser.customer_display_name || currentUser.full_name || customerData.customer_name }}
          />
        )}

        {/* Gamified Loyalty Progress */}
        {customerData && (
          <GamifiedLoyalty
            customerData={customerData}
            loyaltyProgram={loyaltyProgram}
            currency={currency}
          />
        )}

        {/* Stats Cards */}
        {customerData && (
          <div className="grid md:grid-cols-4 gap-4">
            <Card className="border-2 border-purple-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Trophy className="w-8 h-8 text-yellow-500" />
                </div>
                <p className="text-2xl font-bold">{customerData.lifetime_points?.toLocaleString() || 0}</p>
                <p className="text-sm text-gray-600">Lifetime Points</p>
              </CardContent>
            </Card>

            <Card className="border-2 border-green-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <ShoppingBag className="w-8 h-8 text-green-500" />
                </div>
                <p className="text-2xl font-bold">{customerData.total_orders || 0}</p>
                <p className="text-sm text-gray-600">Total Orders</p>
              </CardContent>
            </Card>

            <Card className="border-2 border-blue-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Target className="w-8 h-8 text-blue-500" />
                </div>
                <p className="text-2xl font-bold">{currency} {customerData.total_spent?.toFixed(0) || 0}</p>
                <p className="text-sm text-gray-600">Total Spent</p>
              </CardContent>
            </Card>

            <Card className="border-2 border-pink-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Gift className="w-8 h-8 text-pink-500" />
                </div>
                <p className="text-2xl font-bold">{customerData.points_redeemed || 0}</p>
                <p className="text-sm text-gray-600">Points Redeemed</p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Available Rewards */}
        <Card className="border-2 border-purple-300 bg-gradient-to-br from-purple-50 to-pink-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gift className="w-6 h-6 text-purple-600" />
              Available Rewards
            </CardTitle>
            <CardDescription>Rewards you can redeem now</CardDescription>
          </CardHeader>
          <CardContent>
            {availableRewards.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Gift className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No rewards available yet</p>
                <p className="text-sm">Keep earning points to unlock rewards!</p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {availableRewards.map((reward) => (
                  <Card key={reward.id} className="border-2 border-purple-200 bg-white">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <CardTitle className="text-lg">{reward.reward_name}</CardTitle>
                          <CardDescription>{reward.reward_description}</CardDescription>
                        </div>
                        <CheckCircle className="w-6 h-6 text-green-500" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">Points Required:</span>
                          <Badge className="bg-purple-600">{reward.points_required}</Badge>
                        </div>
                        {reward.minimum_order_amount > 0 && (
                          <p className="text-xs text-gray-600">Min order: {currency} {reward.minimum_order_amount}</p>
                        )}
                        <Button 
                          className="w-full bg-purple-600 hover:bg-purple-700"
                          onClick={() => {
                            toast.success('Reward will be applied at checkout!');
                            navigate(createPageUrl('CustomerMenu') + `?vendor=${vendorId}&reward=${reward.id}`);
                          }}
                        >
                          Redeem Now
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Rewards */}
        {upcomingRewards.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="w-6 h-6 text-blue-600" />
                Upcoming Rewards
              </CardTitle>
              <CardDescription>Keep earning to unlock these rewards</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {upcomingRewards.map((reward) => (
                  <Card key={reward.id} className="border">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-semibold">{reward.reward_name}</p>
                          <p className="text-sm text-gray-600">{reward.reward_description}</p>
                        </div>
                        <div className="text-right">
                          <Badge variant="outline">{reward.points_required} pts</Badge>
                          <p className="text-xs text-gray-500 mt-1">
                            {reward.points_required - points} more needed
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Referral Section */}
        {loyaltyProgram.referral_bonus_points > 0 && customerData?.referral_code && (
          <Card className="border-2 border-blue-300 bg-gradient-to-br from-blue-50 to-cyan-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Share2 className="w-6 h-6 text-blue-600" />
                Refer Friends & Earn
              </CardTitle>
              <CardDescription>
                Share your code and both get {loyaltyProgram.referral_bonus_points} bonus points!
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Input
                  value={customerData.referral_code}
                  readOnly
                  className="font-mono text-lg text-center"
                />
                <Button onClick={copyReferralCode} variant="outline">
                  <Copy className="w-4 h-4" />
                </Button>
                <Button onClick={shareReferralCode} className="bg-green-600 hover:bg-green-700">
                  <Share2 className="w-4 h-4 mr-2" />
                  Share
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Referral acceptance — a friend's code, paid on the first order */}
        {!customerData?.referred_by && !customerData?.pending_referral_code && (
          <ReferralCodeEntry
            vendorId={vendorId}
            bonusPoints={loyaltyProgram.referral_bonus_points}
          />
        )}
        {customerData?.pending_referral_code && !customerData?.referred_by && (
          <ReferralLinkedCard bonusPoints={loyaltyProgram.referral_bonus_points} />
        )}

        {/* Birthday bonus — the date the yearly run reads */}
        {customerData && loyaltyProgram.birthday_bonus_points > 0 && (
          <BirthdayBonusCard
            vendorId={vendorId}
            birthday={customerData.birthday}
            bonusPoints={loyaltyProgram.birthday_bonus_points}
          />
        )}

        {/* Recent Activity */}
        {transactions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Your points history</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {transactions.slice(0, 10).map((txn) => (
                  <div key={txn.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        txn.transaction_type === 'earned' ? 'bg-green-100' :
                        txn.transaction_type === 'redeemed' ? 'bg-red-100' :
                        'bg-blue-100'
                      }`}>
                        {txn.transaction_type === 'earned' ? <TrendingUp className="w-5 h-5 text-green-600" /> :
                         txn.transaction_type === 'redeemed' ? <Gift className="w-5 h-5 text-red-600" /> :
                         <Star className="w-5 h-5 text-blue-600" />}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{txn.description}</p>
                        <p className="text-xs text-gray-500">{new Date(txn.created_date).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <p className={`font-bold ${txn.points_change > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {txn.points_change > 0 ? '+' : ''}{txn.points_change}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}