import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { 
  CreditCard, Check, Crown, ArrowLeft, Loader2, CheckCircle, 
  Calendar, Package, Zap, Shield, Star, Rocket, ChevronRight
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

const PACKAGES = [
  {
    key: 'standard',
    name: 'Standard',
    tagline: 'Accept online orders & grow',
    monthly_cad: 59.99,   // CA$59.99/month (billed monthly)
    yearly_cad: 479.88,   // CA$39.99/month × 12 = CA$479.88/year (billed annually, save 33%)
    color: 'from-indigo-500 to-blue-600',
    badge: null,
    features: [
      'Everything in Starter',
      'Customer CRM',
      'Design Studio',
      'Branded Ordering Website',
      'PWA Mobile App',
      'Order Management System',
      'Online Payments',
      'QR tableside ordering',
      'Table booking / reservations',
      'Delivery zone management',
      'Pause Ordering with countdown timer',
      'Coupons & Promo Codes',
      'Basic order analytics',
    ]
  },
  {
    key: 'all_in_one',
    name: 'All in One Package',
    tagline: 'Everything you need to run your restaurant',
    monthly_cad: 99.99,   // CA$99.99/month (billed monthly)
    yearly_cad: 959.88,   // CA$79.99/month × 12 = CA$959.88/year (billed annually, save 20%)
    color: 'from-green-500 to-emerald-600',
    badge: 'POPULAR',
    features: [
      'Everything in Starter & Standard',
      'POS System',
      'Kitchen Display System',
      'Floor & Table Management',
      'Staff Management & Roles',
      'Loyalty Program',
      'Sales Analytics & Insights',
      'Delivery Management',
      'Rider Cash Reconciliation',
    ]
  }
];

export default function VendorPayment() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState('all_in_one');
  const [billingCycle, setBillingCycle] = useState('yearly');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Pull advertised prices from PlatformSettings so the upgrade page always
  // matches the public Pricing page. Falls back to the hard-coded PACKAGES.
  const { data: platformSettings } = useQuery({
    queryKey: ['vendor-payment-platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 1000
  });

  // Build a name -> { monthly, yearly } map from the advertised packages.
  const advertisedPrices = React.useMemo(() => {
    const map = {};
    (platformSettings?.packages || []).forEach(p => {
      const key = (p.key || p.name || '').toLowerCase().replace(/\s+/g, '_');
      map[p.name?.toLowerCase?.()] = { monthly: p.price_monthly, yearly: p.price_yearly };
      map[key] = { monthly: p.price_monthly, yearly: p.price_yearly };
    });
    return map;
  }, [platformSettings]);

  const getPackage = (key) => {
    const base = PACKAGES.find(p => p.key === key);
    if (!base) return null;
    const adv = advertisedPrices[base.name.toLowerCase()];
    return {
      ...base,
      monthly_cad: adv?.monthly ?? base.monthly_cad,
      yearly_cad: adv?.yearly ?? base.yearly_cad
    };
  };

  const formatCAD = (n) => (n % 1 === 0 ? n.toString() : n.toFixed(2));

  useEffect(() => {
    // Pre-select package from URL param if provided
    const pkg = searchParams.get('package');
    if (pkg && PACKAGES.find(p => p.key === pkg)) {
      setSelectedPackage(pkg);
    }
  }, [searchParams]);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      }
      setLoading(false);
    };
    loadUser();
  }, []);

  const currentPkg = getPackage(selectedPackage) || PACKAGES.find(p => p.key === selectedPackage);
  const price = billingCycle === 'yearly' ? currentPkg.yearly_cad : currentPkg.monthly_cad;
  const monthlyEquivalent = billingCycle === 'yearly' ? currentPkg.yearly_cad / 12 : currentPkg.monthly_cad;

  // Remaining free-trial days counted from the vendor's original subscription
  // start. A vendor who signed up 3 days ago gets 27 free days on the new plan.
  const remainingTrialDays = React.useMemo(() => {
    if (!user) return 0;
    const start = user.trial_start_date || user.created_date;
    if (!start) return 0;
    const daysUsed = Math.floor((Date.now() - new Date(start).getTime()) / 86400000);
    return Math.max(0, 30 - daysUsed);
  }, [user]);
  const hasTrial = remainingTrialDays > 0;
  const yearlySavings = (currentPkg.monthly_cad * 12) - currentPkg.yearly_cad;

  const handleStripePayment = async () => {
    setProcessing(true);
    try {
      // During the 30-day trial window, activate the plan with NO card —
      // the vendor pays only after the trial ends.
      if (hasTrial) {
        try {
          const trialRes = await base44.functions.invoke('startFreeTrial', {
            package_type: selectedPackage,
            billing_cycle: billingCycle
          });
          if (trialRes.data?.success) {
            navigate(createPageUrl('VendorDashboard'));
            return;
          }
        } catch (trialErr) {
          // Trial expired server-side (402) → fall through to Stripe checkout.
          if (!trialErr?.response?.data?.requires_payment) {
            toast.error('Could not activate trial: ' + (trialErr?.message || 'Unknown error'));
            setProcessing(false);
            return;
          }
        }
      }

      const response = await base44.functions.invoke('createStripeCheckout', {
        package_type: selectedPackage,
        billing_cycle: billingCycle
      });

      if (response.data?.url) {
        window.location.href = response.data.url;
      } else {
        toast.error('Failed to initiate payment. Please try again.');
        setProcessing(false);
      }
    } catch (error) {
      toast.error('Payment error: ' + error.message);
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900/50 sticky top-0 z-10 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Button 
            variant="ghost" 
            onClick={() => navigate(createPageUrl('VendorDashboard'))}
            className="text-gray-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <Shield className="w-4 h-4 text-green-400" />
            Secured by Stripe
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-12">
        {/* Title */}
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold mb-3">Choose Your Plan</h1>
          <p className="text-gray-400 text-lg">Start growing your restaurant business today</p>

          {/* Billing Toggle */}
          <div className="inline-flex items-center gap-1 bg-gray-800 rounded-xl p-1 mt-6">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                billingCycle === 'monthly' 
                  ? 'bg-white text-gray-900' 
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingCycle('yearly')}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                billingCycle === 'yearly' 
                  ? 'bg-white text-gray-900' 
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Yearly
              <span className="bg-green-500 text-white text-xs px-2 py-0.5 rounded-full font-semibold">Save 20%</span>
            </button>
          </div>
        </div>

        <div className="max-w-lg mx-auto mb-10 space-y-4">
          {PACKAGES.map((base) => {
            const pkg = getPackage(base.key);
            const isSelected = selectedPackage === pkg.key;
            const pkgMonthlyEq = billingCycle === 'yearly' ? pkg.yearly_cad / 12 : pkg.monthly_cad;
            const pkgTotal = billingCycle === 'yearly' ? pkg.yearly_cad : pkg.monthly_cad;
            const yearlySave = (pkg.monthly_cad * 12) - pkg.yearly_cad;

            return (
              <div
                key={pkg.key}
                onClick={() => setSelectedPackage(pkg.key)}
                className={`relative rounded-2xl border-2 p-8 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-green-500 bg-gray-800 ring-2 ring-green-500/40'
                    : 'border-gray-700 bg-gray-900 hover:border-gray-500'
                }`}
              >
                <div className="flex items-start justify-between mb-6">
                  <div className="flex items-center gap-4">
                    <div className={`w-14 h-14 rounded-xl bg-gradient-to-r ${pkg.color} flex items-center justify-center`}>
                      <Crown className="w-7 h-7 text-white" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold">{pkg.name}</h3>
                      <p className="text-gray-400 text-sm">{pkg.tagline}</p>
                    </div>
                  </div>
                  {isSelected ? (
                    <CheckCircle className="w-7 h-7 text-green-400" />
                  ) : (
                    <div className="w-7 h-7 rounded-full border-2 border-gray-600" />
                  )}
                </div>

                {/* Pricing highlight */}
                <div className="bg-gray-900 rounded-xl p-5 mb-6 border border-gray-700">
                  <div className="flex items-end gap-2 mb-1">
                    <span className="text-5xl font-bold text-white">CA${formatCAD(pkgMonthlyEq)}</span>
                    <span className="text-gray-400 text-lg mb-2">/month</span>
                  </div>
                  {billingCycle === 'yearly' ? (
                    <p className="text-green-400 text-sm">CA${formatCAD(pkgTotal)} billed annually — save CA${formatCAD(yearlySave)}/year</p>
                  ) : (
                    <p className="text-gray-500 text-sm">Billed monthly · cancel anytime</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {pkg.features.map((feature, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm text-gray-300">
                      <Check className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                      {feature}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Checkout Box */}
        <div className="max-w-lg mx-auto">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-5 flex items-center gap-2">
              <Package className="w-5 h-5 text-purple-400" />
              Order Summary
            </h2>

            {hasTrial && (
              <div className="mb-5 -mt-3 flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-xl p-3">
                <Zap className="w-4 h-4 text-green-400 flex-shrink-0" />
                <p className="text-sm text-green-300">
                  You're on a free trial — upgrade now and pay <strong>CA$0</strong> for the next {remainingTrialDays} day{remainingTrialDays === 1 ? '' : 's'}, then <strong>CA{formatCAD(monthlyEquivalent)}/{billingCycle === 'yearly' ? 'year' : 'month'}</strong>.
                </p>
              </div>
            )}

            <div className="space-y-3 mb-6">
              <div className="flex justify-between text-gray-400">
                <span>{currentPkg.name} ({billingCycle === 'yearly' ? 'Annual' : 'Monthly'})</span>
                <span className="text-white">CA${formatCAD(price)}</span>
              </div>
              {billingCycle === 'yearly' && (
                <div className="flex justify-between text-green-400 text-sm">
                  <span>Annual savings</span>
                  <span>-CA${formatCAD(yearlySavings)}</span>
                </div>
              )}
              <div className="border-t border-gray-700 pt-3 flex justify-between font-bold text-lg">
                <span>Total due today</span>
                <span>{hasTrial ? 'CA$0.00' : `CA${formatCAD(price)}`}</span>
              </div>
              <p className="text-gray-500 text-xs">
                {billingCycle === 'yearly'
                  ? `CA${formatCAD(monthlyEquivalent)}/month × 12 — billed annually`
                  : `CA${formatCAD(monthlyEquivalent)}/month — billed monthly`}
              </p>
            </div>

            {/* Payment via Stripe — only shown when payment is actually due (trial expired) */}
            {!hasTrial && (
              <div className="bg-gray-800 rounded-xl p-4 mb-5 flex items-center gap-3 border border-gray-700">
                <CreditCard className="w-5 h-5 text-purple-400 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium">Credit / Debit Card</p>
                  <p className="text-xs text-gray-400">Visa, Mastercard, Amex accepted</p>
                </div>
                <div className="flex gap-1">
                  {['VISA', 'MC', 'AMEX'].map(card => (
                    <span key={card} className="text-xs bg-gray-700 px-2 py-0.5 rounded text-gray-300">{card}</span>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={handleStripePayment}
              disabled={processing}
              className={`w-full py-6 text-lg font-semibold bg-gradient-to-r ${currentPkg.color} hover:opacity-90 border-0 rounded-xl`}
            >
              {processing ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Redirecting to Stripe...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5 mr-2" />
                  {hasTrial
                    ? `Upgrade — ${remainingTrialDays} Days Free`
                    : `Pay CA${formatCAD(price)} ${billingCycle === 'yearly' ? '(Annual)' : '(Monthly)'} Securely`}
                  <ChevronRight className="w-5 h-5 ml-2" />
                </>
              )}
            </Button>

            <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> 256-bit SSL</span>
              <span className="flex items-center gap-1"><Check className="w-3 h-3" /> Cancel anytime</span>
              <span className="flex items-center gap-1"><Zap className="w-3 h-3" /> Instant activation</span>
            </div>
          </div>

          {/* Trust */}
          <div className="mt-6 text-center text-sm text-gray-500">
            <p>🔒 Your payment is processed securely by <strong className="text-gray-300">Stripe</strong>. We never store your card details.</p>
          </div>
        </div>
      </div>
    </div>
  );
}