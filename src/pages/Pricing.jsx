import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle, Star, ArrowRight } from 'lucide-react';
import LandingLayout from '@/components/landing/LandingLayout';

const FALLBACK_PACKAGES = [
  {
    name: "Starter",
    key: "starter",
    price_monthly: 29.99,
    price_yearly: 251.88,
    description: "Perfect for getting started",
    badge: "",
    is_popular: false,
    features: [
      { text: "30 Days Free Trial", included: true },
      { text: "Digital Menu with QR Code", included: true },
      { text: "Unlimited Menu Items", included: true },
      { text: "Unlimited Orders", included: true },
      { text: "WhatsApp Integration", included: true },
      { text: "Online Payments (Square)", included: true },
      { text: "Guest Checkout", included: true },
      { text: "Scheduled Ordering", included: true },
      { text: "Free Menu Migration from GloriaFood to OrderFlow", included: true }
    ]
  },
  {
    name: "Standard",
    key: "standard",
    price_monthly: 59.99,
    price_yearly: 479.88,
    description: "For restaurants ready to accept online orders",
    badge: "",
    is_popular: false,
    features: [
      { text: "Everything in Starter", included: true },
      { text: "Customer CRM", included: true },
      { text: "Design Studio", included: true },
      { text: "Branded Ordering Website", included: true },
      { text: "* PWA Mobile App", included: true },
      { text: "Order Management System", included: true },
      { text: "Online Payments", included: true },
      { text: "QR tableside ordering", included: true },
      { text: "Table booking / reservations", included: true },
      { text: "Delivery zone management", included: true },
      { text: "Pause Ordering with countdown timer", included: true },
      { text: "Coupons & Promo Codes", included: true },
      { text: "Basic order analytics (daily orders, revenue, top items)", included: true },
      { text: "Loyalty Program", included: true },
      { text: "Digital Gift Cards", included: true }
    ]
  },
  {
    name: "All in One Package",
    key: "all_in_one",
    price_monthly: 99.99,
    price_yearly: 959.88,
    description: "For growing businesses",
    badge: "",
    is_popular: false,
    features: [
      { text: "Everything in Starter and Standard", included: true },
      { text: "** Android/iOS App", included: true },
      { text: "Square POS Integration", included: true },
      { text: "Kitchen Display System", included: true },
      { text: "Floor & Table Management", included: true },
      { text: "Staff Management & Roles", included: true },
      { text: "Sales Analytics & Insights", included: true },
      { text: "Delivery Management", included: true },
      { text: "Rider Cash Reconciliation", included: true }
    ]
  }
];

export default function Pricing() {
  const [user, setUser] = useState(null);
  const [billingCycle, setBillingCycle] = useState('yearly');
  const navigate = useNavigate();

  const { data: platformSettings } = useQuery({
    queryKey: ['pricing-platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 1000
  });

  useEffect(() => {
    base44.auth.isAuthenticated().then(auth => {
      if (auth) base44.auth.me().then(setUser).catch(() => {});
    }).catch(() => {});
  }, []);

  const handlePackageSelect = (packageKey) => {
    localStorage.setItem('selected_package', packageKey);
    if (!user) {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    } else {
      navigate(createPageUrl('VendorOnboarding'));
    }
  };

  const handleGetStarted = () => {
    if (user) {
      navigate(createPageUrl(user.onboarding_completed ? 'VendorDashboard' : 'VendorOnboarding'));
    } else {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    }
  };

  const packages = (platformSettings?.packages || FALLBACK_PACKAGES)
    .filter(p => !(p.is_enterprise || p.name === 'Enterprise'))
    .map(p => ({
      ...p,
      is_popular: p.is_popular ?? false,
      badge: p.badge || ''
    }));

  return (
    <LandingLayout>
      {/* Pricing */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">Pricing</Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">Simple Pricing</span>
            </h2>
            <p className="text-xl text-gray-500 mb-6">Start free, upgrade as you grow</p>

            {/* Billing Toggle */}
            <div className="flex items-center justify-center gap-3 mb-8">
              <button
                onClick={() => setBillingCycle('monthly')}
                className={`px-6 py-2 rounded-full font-semibold transition-all ${
                  billingCycle === 'monthly'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-200'
                    : 'bg-gray-100 text-gray-500 hover:text-gray-700'
                }`}>
                Monthly
              </button>
              <button
                onClick={() => setBillingCycle('yearly')}
                className={`px-6 py-2 rounded-full font-semibold transition-all flex items-center gap-2 ${
                  billingCycle === 'yearly'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-200'
                    : 'bg-gray-100 text-gray-500 hover:text-gray-700'
                }`}>
                Yearly
                <Badge className="bg-green-500 text-white text-xs px-2 py-0.5">Save 20%</Badge>
              </button>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 bg-gradient-to-r from-emerald-100 to-teal-100 border border-emerald-200 rounded-full px-5 py-2.5">
              <span className="text-xl">💸</span>
              <span className="text-base md:text-lg font-bold text-emerald-700">
                0% Commission — You Keep 100% of Every Order, Paid Directly to Your Own Square Account
              </span>
            </div>
          </div>

          <div className="grid gap-8 max-w-6xl mx-auto md:grid-cols-3">
            {packages.map((pkg, index) => (
              <Card
                key={pkg.key || index}
                className={`border-2 border-gray-200 bg-white hover:border-blue-500 transition-all shadow-sm hover:shadow-md`}>
                <CardContent className="p-8">
                  <div className={`w-14 h-14 rounded-xl bg-gradient-to-r ${
                    pkg.key === 'standard' ? 'from-indigo-500 to-blue-500' : (pkg.key === 'all_in_one' ? 'from-blue-600 to-blue-500' : 'from-gray-400 to-gray-500')
                  } flex items-center justify-center mb-6`}>
                    <Star className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2 text-gray-800">{pkg.name}</h3>
                  <p className="mb-6 text-gray-500">{pkg.description}</p>
                  <div className="mb-6">
                    {billingCycle === 'monthly' ? (
                      <>
                        <span className="text-5xl font-bold text-gray-800">
                          {pkg.price_monthly === 0 ? 'Free' : `CAD$ ${pkg.price_monthly.toLocaleString()}`}
                        </span>
                        <span className="text-gray-500">{pkg.price_monthly > 0 ? '/month' : ' forever'}</span>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="text-5xl font-bold text-gray-800">
                            {pkg.price_yearly === 0 ? 'Free' : `CAD$ ${(pkg.price_yearly / 12) % 1 === 0 ? (pkg.price_yearly / 12) : (pkg.price_yearly / 12).toFixed(2)}`}
                          </span>
                          <span className="text-gray-700 font-bold block mt-2">
                            {pkg.price_yearly > 0 ? 'per month when subscribe annually' : ' forever'}
                          </span>
                          {pkg.price_yearly > 0 && (
                            <p className="text-gray-500 text-sm mt-1">CAD$ {pkg.price_yearly.toLocaleString()}/year</p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="mb-5 p-3 bg-green-50 border-2 border-green-500 rounded-lg flex items-center justify-center gap-2">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-sm font-bold text-green-700">No Order Cap · No Per Order Charges</span>
                  </div>
                  <div className="space-y-3 mb-8">
                    {pkg.features.filter(f => f.included).map((feature, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0 text-green-500" />
                        <div>
                          <span className="text-gray-600">{feature.text}</span>
                          {feature.description && <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{feature.description}</p>}
                        </div>
                      </div>
                    ))}
                    {billingCycle === 'yearly' && pkg.price_yearly > 0 && pkg.key !== 'starter' && (
                      <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                        <CheckCircle className="w-5 h-5 text-green-500" />
                        <span className="font-semibold text-gray-700">Free Custom Domain Name Included</span>
                      </div>
                    )}
                  </div>
                  <Button
                    onClick={() => handlePackageSelect(pkg.key || pkg.name.toLowerCase().replace(/\s+/g, '_'))}
                    className={`w-full ${
                      pkg.key === 'all_in_one'
                        ? 'bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-600 hover:to-blue-600 text-white shadow-md shadow-blue-200'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}>
                    {pkg.price_monthly === 0 ? 'Get Started Free' : 'Start 30-Day Free Trial'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pricing footnotes */}
          <div className="max-w-6xl mx-auto mt-10 space-y-2 text-sm text-gray-500">
            <p className="flex items-start gap-2">
              <span className="font-bold text-gray-700">*</span>
              <span>Launch your restaurant PWA APP in under an hour, from sign-up to menu upload.</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="font-bold text-gray-700">**</span>
              <span>Vendors must hold both an Apple Developer Program account and a Google Play Console account. The initial app review and approval process typically takes 3 to 6 weeks.</span>
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 bg-gradient-to-r from-blue-500 via-blue-400 to-blue-400 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
        </div>
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-4xl md:text-5xl font-bold mb-6 text-white">Ready to Launch Your App?</h2>
          <p className="text-xl mb-10 text-white/90">Join hundreds of restaurants already using OrderFlow</p>
          <Button size="lg" onClick={handleGetStarted} className="bg-white text-blue-600 hover:bg-blue-50 text-lg px-8 py-6 rounded-full shadow-xl font-bold">
            Start Free Trial
            <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </div>
      </section>
    </LandingLayout>
  );
}